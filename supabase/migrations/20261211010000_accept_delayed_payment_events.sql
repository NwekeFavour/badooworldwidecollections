-- Bachs may deliver checkout.expired before an earlier collection.succeeded event.
-- A signed, matching success must still be accepted after that state update.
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
