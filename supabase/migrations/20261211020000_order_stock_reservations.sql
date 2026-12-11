alter table public.app_orders
  add column if not exists stock_reserved boolean not null default false,
  add column if not exists inventory_issue boolean not null default false;

create or replace function public.app_reserve_order_stock(p_order_number text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.app_orders%rowtype;
  v_product record;
  v_stock integer;
begin
  select * into v_order from public.app_orders where order_number = p_order_number for update;
  if not found or v_order.payment_status not in ('pending', 'failed') then return false; end if;
  if v_order.stock_reserved then return true; end if;

  perform product.id
    from public.app_products as product
    where product.id in (
      select distinct (line.value->>'productId')::uuid
      from jsonb_array_elements(v_order.items) as line(value)
    )
    order by product.id
    for update;

  for v_product in
    select (line.value->>'productId')::uuid as product_id,
      sum((line.value->>'qty')::integer)::integer as quantity
    from jsonb_array_elements(v_order.items) as line(value)
    group by 1
    order by 1
  loop
    select product.stock into v_stock from public.app_products as product where product.id = v_product.product_id;
    if v_stock is null or v_stock < v_product.quantity then return false; end if;
  end loop;

  for v_product in
    select (line.value->>'productId')::uuid as product_id,
      sum((line.value->>'qty')::integer)::integer as quantity
    from jsonb_array_elements(v_order.items) as line(value)
    group by 1
    order by 1
  loop
    update public.app_products
      set stock = stock - v_product.quantity, updated_at = now()
      where id = v_product.product_id;
  end loop;

  update public.app_orders set stock_reserved = true, updated_at = now() where id = v_order.id;
  return true;
end;
$$;

create or replace function public.app_release_order_stock(p_order_number text, p_checkout_id text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.app_orders%rowtype;
  v_product record;
begin
  select * into v_order from public.app_orders where order_number = p_order_number for update;
  if not found then return false; end if;
  if p_checkout_id is not null and v_order.checkout_id is distinct from p_checkout_id then return false; end if;
  if v_order.payment_status = 'paid' then return false; end if;

  if v_order.stock_reserved then
    for v_product in
      select (line.value->>'productId')::uuid as product_id,
        sum((line.value->>'qty')::integer)::integer as quantity
      from jsonb_array_elements(v_order.items) as line(value)
      group by 1
      order by 1
    loop
      update public.app_products
        set stock = stock + v_product.quantity, updated_at = now()
        where id = v_product.product_id;
    end loop;
  end if;

  update public.app_orders
    set stock_reserved = false, status = 'Cancelled', payment_status = 'failed', updated_at = now()
    where id = v_order.id;
  return true;
end;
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
  return true;
end;
$$;

revoke all on function public.app_reserve_order_stock(text) from public, anon, authenticated;
revoke all on function public.app_release_order_stock(text, text) from public, anon, authenticated;
revoke all on function public.app_confirm_bachs_order(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.app_reserve_order_stock(text) to service_role;
grant execute on function public.app_release_order_stock(text, text) to service_role;
grant execute on function public.app_confirm_bachs_order(text, text, integer, text) to service_role;
