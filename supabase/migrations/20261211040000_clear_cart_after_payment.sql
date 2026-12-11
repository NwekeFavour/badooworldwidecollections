create or replace function public.app_clear_cart_after_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.payment_status is distinct from 'paid' and new.payment_status = 'paid' then
    delete from public.app_carts where user_id = new.user_id;
  end if;
  return new;
end;
$$;

revoke all on function public.app_clear_cart_after_payment() from public, anon, authenticated;
drop trigger if exists app_orders_clear_cart_after_payment on public.app_orders;
create trigger app_orders_clear_cart_after_payment
  after update of payment_status on public.app_orders
  for each row execute function public.app_clear_cart_after_payment();
