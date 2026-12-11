create table if not exists public.app_order_email_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.app_orders(id) on delete cascade,
  notification_type text not null check (notification_type in ('payment_customer', 'payment_admin', 'shipped_customer')),
  recipient text not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (order_id, notification_type)
);
create index if not exists app_order_email_outbox_ready_idx
  on public.app_order_email_outbox(status, next_attempt_at, created_at);
alter table public.app_order_email_outbox enable row level security;
revoke all on public.app_order_email_outbox from anon, authenticated;
grant all on public.app_order_email_outbox to service_role;

create or replace function public.app_claim_order_email_notifications(p_limit integer default 10)
returns setof public.app_order_email_outbox
language sql
security definer
set search_path = public
as $$
  with ready as (
    select id
    from public.app_order_email_outbox
    where (status = 'pending' and next_attempt_at <= now())
       or (status = 'processing' and locked_at < now() - interval '10 minutes')
    order by created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 10), 25))
  )
  update public.app_order_email_outbox as queued
  set status = 'processing', attempts = queued.attempts + 1, locked_at = now()
  from ready
  where queued.id = ready.id
  returning queued.*;
$$;

create or replace function public.app_confirm_bachs_order(
  p_order_number text,
  p_checkout_id text,
  p_amount integer,
  p_currency text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.app_orders%rowtype;
  v_reserved boolean;
  v_admin_email text;
begin
  select * into v_order from public.app_orders where order_number = p_order_number for update;
  if not found then return false; end if;
  if v_order.checkout_id is distinct from p_checkout_id
    or v_order.total <> p_amount
    or upper(p_currency) <> 'NGN' then
    return false;
  end if;
  if v_order.payment_status = 'paid' then return true; end if;
  if v_order.payment_status not in ('pending', 'failed') then return false; end if;

  v_reserved := v_order.stock_reserved;
  if not v_reserved then
    v_reserved := public.app_reserve_order_stock(p_order_number);
  end if;

  update public.app_orders
    set status = 'Paid', payment_status = 'paid', paid_at = now(),
      inventory_issue = not v_reserved, updated_at = now()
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

create or replace function public.app_queue_shipped_order_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'Shipped' and old.status is distinct from 'Shipped' then
    insert into public.app_order_email_outbox (order_id, notification_type, recipient)
      values (new.id, 'shipped_customer', new.email)
      on conflict (order_id, notification_type) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists app_orders_queue_shipped_email on public.app_orders;
create trigger app_orders_queue_shipped_email
  after update of status on public.app_orders
  for each row execute function public.app_queue_shipped_order_email();

revoke all on function public.app_claim_order_email_notifications(integer) from public, anon, authenticated;
revoke all on function public.app_confirm_bachs_order(text, text, integer, text) from public, anon, authenticated;
revoke all on function public.app_queue_shipped_order_email() from public, anon, authenticated;
grant execute on function public.app_claim_order_email_notifications(integer) to service_role;
grant execute on function public.app_confirm_bachs_order(text, text, integer, text) to service_role;
