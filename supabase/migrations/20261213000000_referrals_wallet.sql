alter table public.app_users
  add column if not exists is_referral_partner boolean not null default false,
  add column if not exists referral_code text,
  add column if not exists referral_commission_percent numeric(5,2) not null default 0,
  add column if not exists referral_signup_cashback integer not null default 0,
  add column if not exists referred_signup_cashback integer not null default 0,
  add column if not exists referred_by uuid references public.app_users(id) on delete set null;

create unique index if not exists app_users_referral_code_unique
  on public.app_users(referral_code) where referral_code is not null;
create index if not exists app_users_referred_by_idx on public.app_users(referred_by);
alter table public.app_users drop constraint if exists app_users_referral_commission_percent_check;
alter table public.app_users add constraint app_users_referral_commission_percent_check
  check (referral_commission_percent between 0 and 100);
alter table public.app_users drop constraint if exists app_users_referral_signup_cashback_check;
alter table public.app_users add constraint app_users_referral_signup_cashback_check
  check (referral_signup_cashback >= 0);
alter table public.app_users drop constraint if exists app_users_referred_signup_cashback_check;
alter table public.app_users add constraint app_users_referred_signup_cashback_check
  check (referred_signup_cashback >= 0);

alter table public.app_orders
  add column if not exists cashback_redeemed integer not null default 0,
  add column if not exists referral_partner_id uuid references public.app_users(id) on delete set null,
  add column if not exists referral_commission_percent numeric(5,2) not null default 0;
alter table public.app_orders drop constraint if exists app_orders_cashback_redeemed_check;
alter table public.app_orders add constraint app_orders_cashback_redeemed_check
  check (cashback_redeemed >= 0 and cashback_redeemed <= subtotal + shipping);
alter table public.app_orders drop constraint if exists app_orders_referral_commission_percent_check;
alter table public.app_orders add constraint app_orders_referral_commission_percent_check
  check (referral_commission_percent between 0 and 100);

create table if not exists public.app_wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  order_id uuid references public.app_orders(id) on delete set null,
  transaction_type text not null check (transaction_type in ('signup_reward', 'order_redemption', 'order_redemption_refund', 'late_payment_adjustment')),
  amount integer not null check (amount <> 0),
  description text not null,
  created_at timestamptz not null default now()
);
create index if not exists app_wallet_transactions_user_created_idx
  on public.app_wallet_transactions(user_id, created_at desc);
create unique index if not exists app_wallet_signup_reward_once
  on public.app_wallet_transactions(user_id) where transaction_type = 'signup_reward';
create unique index if not exists app_wallet_order_redemption_once
  on public.app_wallet_transactions(order_id) where transaction_type = 'order_redemption';
create unique index if not exists app_wallet_order_refund_once
  on public.app_wallet_transactions(order_id) where transaction_type = 'order_redemption_refund';
create unique index if not exists app_wallet_late_payment_adjustment_once
  on public.app_wallet_transactions(order_id) where transaction_type = 'late_payment_adjustment';
alter table public.app_wallet_transactions enable row level security;
revoke all on public.app_wallet_transactions from anon, authenticated;
grant all on public.app_wallet_transactions to service_role;

create table if not exists public.app_referral_commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.app_orders(id) on delete restrict,
  referral_partner_id uuid not null references public.app_users(id) on delete restrict,
  referred_user_id uuid not null references public.app_users(id) on delete restrict,
  commission_percent numeric(5,2) not null check (commission_percent between 0 and 100),
  commission_base integer not null check (commission_base >= 0),
  commission_amount integer not null check (commission_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'settled', 'void')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index if not exists app_referral_commissions_partner_idx
  on public.app_referral_commissions(referral_partner_id, created_at desc);
create index if not exists app_referral_commissions_status_idx
  on public.app_referral_commissions(status, created_at desc);
alter table public.app_referral_commissions enable row level security;
revoke all on public.app_referral_commissions from anon, authenticated;
grant all on public.app_referral_commissions to service_role;

create or replace function public.app_wallet_balance(p_user_id uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  select greatest(coalesce(sum(amount), 0)::integer, 0)
  from public.app_wallet_transactions
  where user_id = p_user_id;
$$;

create or replace function public.app_grant_referral_signup_cashback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_verified is not true or new.referred_by is null then return new; end if;
  if new.referred_signup_cashback > 0 then
    insert into public.app_wallet_transactions (user_id, transaction_type, amount, description)
      values (new.id, 'signup_reward', new.referred_signup_cashback, 'Referral signup cashback')
      on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists app_users_referral_signup_cashback on public.app_users;
create trigger app_users_referral_signup_cashback
  after insert or update of email_verified on public.app_users
  for each row execute function public.app_grant_referral_signup_cashback();

create or replace function public.app_redeem_order_cashback(p_order_number text, p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.app_orders%rowtype;
  v_balance integer;
  v_amount integer;
begin
  select * into v_order from public.app_orders where order_number = p_order_number for update;
  if not found or v_order.user_id <> p_user_id or v_order.payment_status <> 'pending' then return -1; end if;

  if exists (select 1 from public.app_wallet_transactions where order_id = v_order.id and transaction_type = 'order_redemption') then
    select -amount into v_amount from public.app_wallet_transactions
      where order_id = v_order.id and transaction_type = 'order_redemption';
    return v_amount;
  end if;

  perform id from public.app_users where id = p_user_id for update;
  select coalesce(sum(amount), 0)::integer into v_balance
    from public.app_wallet_transactions where user_id = p_user_id;
  v_amount := least(greatest(v_balance, 0), v_order.total);
  if v_amount <= 0 then return 0; end if;

  insert into public.app_wallet_transactions (user_id, order_id, transaction_type, amount, description)
    values (p_user_id, v_order.id, 'order_redemption', -v_amount, 'Cashback used on order ' || p_order_number);
  update public.app_orders
    set cashback_redeemed = cashback_redeemed + v_amount,
      total = total - v_amount,
      updated_at = now()
    where id = v_order.id;
  return v_amount;
end;
$$;

create or replace function public.app_refund_order_cashback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_redemption integer;
begin
  if ((new.status = 'Cancelled' and old.status is distinct from 'Cancelled' and new.payment_status <> 'paid')
     or (new.payment_status in ('failed', 'refunded') and old.payment_status is distinct from new.payment_status)) then
    select -amount into v_redemption from public.app_wallet_transactions
      where order_id = new.id and transaction_type = 'order_redemption';
    if coalesce(v_redemption, 0) > 0 then
      insert into public.app_wallet_transactions (user_id, order_id, transaction_type, amount, description)
        values (new.user_id, new.id, 'order_redemption_refund', v_redemption, 'Cashback returned from order ' || new.order_number)
        on conflict do nothing;
    end if;
    update public.app_referral_commissions
      set status = 'void'
      where order_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;
drop trigger if exists app_orders_refund_cashback on public.app_orders;
create trigger app_orders_refund_cashback
  after update of status, payment_status on public.app_orders
  for each row execute function public.app_refund_order_cashback();

create or replace function public.app_record_referral_commission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base integer;
  v_amount integer;
begin
  if old.payment_status is distinct from 'paid' and new.payment_status = 'paid'
     and new.referral_partner_id is not null then
    v_base := greatest(new.subtotal - new.cashback_redeemed, 0);
    v_amount := round(v_base * new.referral_commission_percent / 100.0)::integer;
    insert into public.app_referral_commissions (
      order_id, referral_partner_id, referred_user_id, commission_percent, commission_base, commission_amount
    ) values (
      new.id, new.referral_partner_id, new.user_id, new.referral_commission_percent, v_base, v_amount
    ) on conflict (order_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists app_orders_record_referral_commission on public.app_orders;
create trigger app_orders_record_referral_commission
  after update of payment_status on public.app_orders
  for each row execute function public.app_record_referral_commission();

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
    select amount into v_refunded from public.app_wallet_transactions
      where order_id = new.id and transaction_type = 'order_redemption_refund';
    if coalesce(v_refunded, 0) > 0 then
      insert into public.app_wallet_transactions (user_id, order_id, transaction_type, amount, description)
        values (new.user_id, new.id, 'late_payment_adjustment', -v_refunded, 'Cashback reconciled after a late payment for order ' || new.order_number)
        on conflict do nothing;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists app_orders_reconcile_late_cashback on public.app_orders;
create trigger app_orders_reconcile_late_cashback
  after update of payment_status on public.app_orders
  for each row execute function public.app_reconcile_late_order_cashback();

create or replace function public.app_confirm_wallet_order(p_order_number text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.app_orders%rowtype;
  v_admin_email text;
begin
  select * into v_order from public.app_orders where order_number = p_order_number for update;
  if not found or v_order.total <> 0 or v_order.cashback_redeemed <= 0 then return false; end if;
  if v_order.payment_status = 'paid' then return true; end if;
  if v_order.payment_status <> 'pending' then return false; end if;
  if not exists (
    select 1 from public.app_wallet_transactions
    where order_id = v_order.id and transaction_type = 'order_redemption' and amount = -v_order.cashback_redeemed
  ) then return false; end if;
  if not v_order.stock_reserved and not public.app_reserve_order_stock(p_order_number) then return false; end if;

  update public.app_orders
    set status = 'Paid', payment_status = 'paid', paid_at = now(), updated_at = now()
    where id = v_order.id;

  insert into public.app_order_email_outbox (order_id, notification_type, recipient)
    values (v_order.id, 'payment_customer', v_order.email)
    on conflict (order_id, notification_type) do nothing;
  select email into v_admin_email from public.app_users
    where role = 'admin' order by created_at asc limit 1;
  if v_admin_email is not null and v_admin_email <> '' then
    insert into public.app_order_email_outbox (order_id, notification_type, recipient)
      values (v_order.id, 'payment_admin', v_admin_email)
      on conflict (order_id, notification_type) do nothing;
  end if;
  return true;
end;
$$;

revoke all on function public.app_grant_referral_signup_cashback() from public, anon, authenticated;
revoke all on function public.app_redeem_order_cashback(text, uuid) from public, anon, authenticated;
revoke all on function public.app_wallet_balance(uuid) from public, anon, authenticated;
revoke all on function public.app_refund_order_cashback() from public, anon, authenticated;
revoke all on function public.app_record_referral_commission() from public, anon, authenticated;
revoke all on function public.app_reconcile_late_order_cashback() from public, anon, authenticated;
revoke all on function public.app_confirm_wallet_order(text) from public, anon, authenticated;
grant execute on function public.app_redeem_order_cashback(text, uuid) to service_role;
grant execute on function public.app_wallet_balance(uuid) to service_role;
grant execute on function public.app_confirm_wallet_order(text) to service_role;
