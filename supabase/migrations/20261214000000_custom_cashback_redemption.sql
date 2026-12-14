drop function if exists public.app_redeem_order_cashback(text, uuid);

create function public.app_redeem_order_cashback(
  p_order_number text,
  p_user_id uuid,
  p_requested_amount integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.app_orders%rowtype;
  v_balance integer;  
  v_max_amount integer;
  v_amount integer;
begin
  select * into v_order from public.app_orders where order_number = p_order_number for update;
  if not found or v_order.user_id <> p_user_id or v_order.payment_status <> 'pending' then return -1; end if;
  if p_requested_amount is null or p_requested_amount < 0 then return -1; end if;

  if exists (select 1 from public.app_wallet_transactions where order_id = v_order.id and transaction_type = 'order_redemption') then
    select -amount into v_amount from public.app_wallet_transactions
      where order_id = v_order.id and transaction_type = 'order_redemption';
    if v_amount <> p_requested_amount then return -1; end if;
    return v_amount;
  end if;

  perform id from public.app_users where id = p_user_id for update;
  select coalesce(sum(amount), 0)::integer into v_balance
    from public.app_wallet_transactions where user_id = p_user_id;
  v_max_amount := least(greatest(v_balance, 0), v_order.total);
  if p_requested_amount > v_max_amount then return -1; end if;
  v_amount := p_requested_amount;
  if v_amount = 0 then return 0; end if;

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

revoke all on function public.app_redeem_order_cashback(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.app_redeem_order_cashback(text, uuid, integer) to service_role;

notify pgrst, 'reload schema';
