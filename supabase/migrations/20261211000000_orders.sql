create table if not exists public.app_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references public.app_users(id) on delete restrict,
  customer_name text not null,
  email text not null,
  phone text not null,
  city text not null,
  shipping_address jsonb not null,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  subtotal integer not null check (subtotal >= 0),
  shipping integer not null check (shipping >= 0),
  total integer not null check (total >= 0),
  status text not null default 'Pending' check (status in ('Pending', 'Paid', 'Shipped', 'Delivered', 'Cancelled')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  payment_provider text not null default 'bachs',
  checkout_id text unique,
  payment_reference text not null unique,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists app_orders_user_created_idx on public.app_orders(user_id, created_at desc);
create index if not exists app_orders_status_created_idx on public.app_orders(status, created_at desc);
alter table public.app_orders enable row level security;
revoke all on public.app_orders from anon, authenticated;
grant all on public.app_orders to service_role;

create table if not exists public.app_bachs_webhook_events (
  event_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);
alter table public.app_bachs_webhook_events enable row level security;
revoke all on public.app_bachs_webhook_events from anon, authenticated;
grant all on public.app_bachs_webhook_events to service_role;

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
  v_item jsonb;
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

  update public.app_orders
    set status = 'Paid', payment_status = 'paid', paid_at = now(), updated_at = now()
    where id = v_order.id;

  for v_item in select value from jsonb_array_elements(v_order.items)
  loop
    update public.app_products
      set stock = greatest(stock - (v_item->>'qty')::integer, 0), updated_at = now()
      where id = (v_item->>'productId')::uuid;
  end loop;
  return true;
end;
$$;
revoke all on function public.app_confirm_bachs_order(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.app_confirm_bachs_order(text, text, integer, text) to service_role;
