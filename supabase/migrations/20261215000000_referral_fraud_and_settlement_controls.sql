alter table public.app_users add column if not exists referral_phone text;
create unique index if not exists app_users_referral_phone_unique
  on public.app_users(referral_phone) where referral_phone is not null;

alter table public.app_orders add column if not exists refund_reference text;
drop index if exists public.app_wallet_order_refund_once;
drop index if exists public.app_wallet_late_payment_adjustment_once;

alter table public.app_referral_commissions
  add column if not exists settlement_cash_amount integer not null default 0,
  add column if not exists settlement_offset_amount integer not null default 0;
alter table public.app_referral_commissions
  drop constraint if exists app_referral_commissions_status_check;
alter table public.app_referral_commissions
  add constraint app_referral_commissions_status_check
  check (status in ('pending', 'settled', 'void', 'reversed'));
alter table public.app_referral_commissions
  drop constraint if exists app_referral_commissions_settlement_amount_check;
alter table public.app_referral_commissions
  add constraint app_referral_commissions_settlement_amount_check
  check (settlement_cash_amount >= 0 and settlement_offset_amount >= 0);
update public.app_referral_commissions
  set settlement_cash_amount = commission_amount
  where status = 'settled' and settlement_cash_amount = 0 and settlement_offset_amount = 0;

create table if not exists public.app_referral_adjustments (
  id uuid primary key default gen_random_uuid(),
  referral_partner_id uuid not null references public.app_users(id) on delete restrict,
  refunded_order_id uuid not null unique references public.app_orders(id) on delete restrict,
  amount integer not null check (amount >= 0),
  applied_amount integer not null default 0 check (applied_amount >= 0 and applied_amount <= amount),
  status text not null default 'pending' check (status in ('pending', 'applied')),
  created_at timestamptz not null default now(),
  check ((status = 'pending' and applied_amount < amount) or (status = 'applied' and applied_amount = amount))
);
create index if not exists app_referral_adjustments_partner_status_idx
  on public.app_referral_adjustments(referral_partner_id, status, created_at);
alter table public.app_referral_adjustments enable row level security;
revoke all on public.app_referral_adjustments from anon, authenticated;
grant all on public.app_referral_adjustments to service_role;

create table if not exists public.app_referral_settlements (
  id uuid primary key default gen_random_uuid(),
  referral_partner_id uuid not null references public.app_users(id) on delete restrict,
  settled_by uuid not null references public.app_users(id) on delete restrict,
  commission_ids uuid[] not null,
  gross_amount integer not null check (gross_amount >= 0),
  offset_amount integer not null check (offset_amount >= 0),
  amount_paid integer not null check (amount_paid >= 0),
  payout_reference text,
  created_at timestamptz not null default now(),
  check (gross_amount = offset_amount + amount_paid)
);
create index if not exists app_referral_settlements_partner_created_idx
  on public.app_referral_settlements(referral_partner_id, created_at desc);
alter table public.app_referral_settlements enable row level security;
revoke all on public.app_referral_settlements from anon, authenticated;
grant all on public.app_referral_settlements to service_role;

create or replace function public.app_refund_order_cashback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_redemption integer;
  v_commission public.app_referral_commissions%rowtype;
begin
  if ((new.status = 'Cancelled' and old.status is distinct from 'Cancelled' and new.payment_status <> 'paid')
     or (new.payment_status in ('failed', 'refunded') and old.payment_status is distinct from new.payment_status)) then
    select greatest(-coalesce(sum(amount), 0), 0)::integer into v_redemption
      from public.app_wallet_transactions where order_id = new.id;
    if coalesce(v_redemption, 0) > 0 then
      insert into public.app_wallet_transactions (user_id, order_id, transaction_type, amount, description)
        values (new.user_id, new.id, 'order_redemption_refund', v_redemption, 'Cashback returned from order ' || new.order_number)
        ;
    end if;

    update public.app_referral_commissions
      set status = 'void'
      where order_id = new.id and status = 'pending';

    for v_commission in
      select * from public.app_referral_commissions
      where order_id = new.id and status = 'settled'
      for update
    loop
      if v_commission.settlement_cash_amount > 0 then
        insert into public.app_referral_adjustments (referral_partner_id, refunded_order_id, amount)
          values (v_commission.referral_partner_id, new.id, v_commission.settlement_cash_amount)
          on conflict (refunded_order_id) do nothing;
      end if;
      update public.app_referral_commissions set status = 'reversed' where id = v_commission.id;
    end loop;
  end if;
  return new;
end;
$$;

create or replace function public.app_reconcile_late_order_cashback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refunded integer;
begin
  if old.payment_status is distinct from 'paid' and new.payment_status = 'paid' then
    select greatest(
      coalesce(sum(amount) filter (where transaction_type = 'order_redemption_refund'), 0)
      + coalesce(sum(amount) filter (where transaction_type = 'late_payment_adjustment'), 0),
      0
    )::integer into v_refunded
    from public.app_wallet_transactions where order_id = new.id;
    if v_refunded > 0 then
      insert into public.app_wallet_transactions (user_id, order_id, transaction_type, amount, description)
        values (new.user_id, new.id, 'late_payment_adjustment', -v_refunded, 'Cashback reconciled after a late payment for order ' || new.order_number);
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.app_settle_referral_commissions(
  p_commission_ids uuid[],
  p_admin_id uuid,
  p_amount_paid integer,
  p_payout_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_partner_id uuid;
  v_commission_count integer;
  v_gross integer;
  v_outstanding integer;
  v_offset integer;
  v_cash integer;
  v_remaining_offset integer;
  v_row public.app_referral_commissions%rowtype;
  v_adjustment public.app_referral_adjustments%rowtype;
  v_apply integer;
begin
  if p_commission_ids is null or cardinality(p_commission_ids) = 0
     or cardinality(p_commission_ids) > 200 or p_amount_paid is null or p_amount_paid < 0 then
    return jsonb_build_object('ok', false, 'message', 'Select up to 200 paid, unsettled orders and enter a valid amount.');
  end if;

  perform 1 from public.app_referral_commissions
    where id = any(p_commission_ids) order by id for update;
  select count(*), coalesce(sum(commission_amount), 0)::integer
    into v_commission_count, v_gross
    from public.app_referral_commissions
    where id = any(p_commission_ids) and status = 'pending';
  if v_commission_count <> cardinality(p_commission_ids) then
    return jsonb_build_object('ok', false, 'message', 'Some selected commissions are no longer available to settle. Refresh and try again.');
  end if;
  select referral_partner_id into v_partner_id from public.app_referral_commissions
    where id = any(p_commission_ids) and status = 'pending' order by id limit 1;
  if exists (select 1 from public.app_referral_commissions where id = any(p_commission_ids) and referral_partner_id <> v_partner_id) then
    return jsonb_build_object('ok', false, 'message', 'Settle orders for one referral partner at a time.');
  end if;
  if not exists (select 1 from public.app_users where id = p_admin_id and role = 'admin') then
    return jsonb_build_object('ok', false, 'message', 'An administrator must record this settlement.');
  end if;

  perform 1 from public.app_referral_adjustments
    where referral_partner_id = v_partner_id and status = 'pending'
    order by created_at, id for update;
  select coalesce(sum(amount - applied_amount), 0)::integer into v_outstanding
    from public.app_referral_adjustments
    where referral_partner_id = v_partner_id and status = 'pending';
  v_offset := least(v_gross, v_outstanding);
  v_cash := v_gross - v_offset;
  if p_amount_paid <> v_cash or (v_cash > 0 and coalesce(trim(p_payout_reference), '') = '') then
    return jsonb_build_object('ok', false, 'message', 'The amount must match the net settlement after refund offsets.', 'amountDue', v_cash, 'offsetAmount', v_offset);
  end if;

  v_remaining_offset := v_offset;
  for v_adjustment in
    select * from public.app_referral_adjustments
    where referral_partner_id = v_partner_id and status = 'pending'
    order by created_at, id for update
  loop
    exit when v_remaining_offset <= 0;
    v_apply := least(v_remaining_offset, v_adjustment.amount - v_adjustment.applied_amount);
    update public.app_referral_adjustments
      set applied_amount = applied_amount + v_apply,
          status = case when applied_amount + v_apply = amount then 'applied' else 'pending' end
      where id = v_adjustment.id;
    v_remaining_offset := v_remaining_offset - v_apply;
  end loop;

  v_remaining_offset := v_offset;
  for v_row in
    select * from public.app_referral_commissions
    where id = any(p_commission_ids) and status = 'pending'
    order by created_at, id for update
  loop
    v_apply := least(v_remaining_offset, v_row.commission_amount);
    update public.app_referral_commissions
      set status = 'settled', settled_at = now(),
          settlement_offset_amount = v_apply,
          settlement_cash_amount = commission_amount - v_apply
      where id = v_row.id;
    v_remaining_offset := v_remaining_offset - v_apply;
  end loop;

  insert into public.app_referral_settlements (
    referral_partner_id, settled_by, commission_ids, gross_amount, offset_amount, amount_paid, payout_reference
  ) values (
    v_partner_id, p_admin_id, p_commission_ids, v_gross, v_offset, v_cash, nullif(trim(p_payout_reference), '')
  );
  return jsonb_build_object('ok', true, 'settledCount', v_commission_count, 'grossAmount', v_gross, 'offsetAmount', v_offset, 'amountPaid', v_cash);
end;
$$;

revoke all on function public.app_settle_referral_commissions(uuid[], uuid, integer, text) from public, anon, authenticated;
grant execute on function public.app_settle_referral_commissions(uuid[], uuid, integer, text) to service_role;
notify pgrst, 'reload schema';
