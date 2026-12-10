-- Only trusted database operators may assign roles.
revoke update, insert, delete, truncate, trigger, references on public.profiles from public, anon, authenticated;
revoke update(role), insert(role) on public.profiles from public, anon, authenticated;
grant update(full_name,phone,updated_at) on public.profiles to authenticated;

do $$
declare t text;
begin
  foreach t in array array['orders','order_items','order_item_ingredients','payments','order_status_history'] loop
    execute format('create policy admin_reads_all on public.%I for select to authenticated
      using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = ''admin''))', t);
  end loop;
end $$;
grant select on public.payments to authenticated;

create function checkout_private.manage_order(order_key uuid, expected_time timestamptz, action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ticket public.orders%rowtype;
  steps constant text[] := array['pending','confirmed','preparing','ready','out_for_delivery','delivered'];
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required.';
  end if;
  select * into ticket from public.orders where id=order_key for update;
  if not found or ticket.updated_at is distinct from expected_time then
    raise exception 'Order changed. Refresh and review it again.';
  end if;
  if ticket.order_status = 'cancelled' or action is null then
    raise exception 'This action is unavailable.';
  end if;
  if action = 'paid' then
    if ticket.payment_status not in ('pending','awaiting_verification') then
      raise exception 'Payment is no longer pending.';
    end if;
    update public.payments set status='paid'
      where order_id=order_key and status=ticket.payment_status
        and method=ticket.payment_method and amount=ticket.total;
    if not found or (select count(*) from public.payments where order_id=order_key) <> 1 then
      raise exception 'Review the payment records before confirming.';
    end if;
    update public.orders set payment_status='paid' where id=order_key;
  elsif ticket.order_status <> 'delivered' and
    (action='cancelled' or action=steps[array_position(steps,ticket.order_status)+1]) then
    update public.orders set order_status=action where id=order_key;
  else
    raise exception 'Invalid order status change.';
  end if;
end;
$$;
create function public.manage_order(order_key uuid, expected_time timestamptz, action text)
returns void language sql security invoker set search_path = '' as $$
  select checkout_private.manage_order($1,$2,$3);
$$;
revoke all on function checkout_private.manage_order(uuid,timestamptz,text), public.manage_order(uuid,timestamptz,text) from public, anon;
grant execute on function checkout_private.manage_order(uuid,timestamptz,text), public.manage_order(uuid,timestamptz,text) to authenticated;
