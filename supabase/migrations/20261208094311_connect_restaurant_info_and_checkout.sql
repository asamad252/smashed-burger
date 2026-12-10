create table public.restaurant_info (
  id boolean primary key default true check (id),
  founded_year integer not null check (founded_year > 0),
  branch_count integer not null check (branch_count > 0)
);
alter table public.restaurant_info enable row level security;
revoke all on public.restaurant_info from public, anon, authenticated;
grant select on public.restaurant_info to anon, authenticated;
create policy restaurant_info_read on public.restaurant_info for select to anon, authenticated using (true);
insert into public.restaurant_info (founded_year, branch_count) values (2012,7);

create schema if not exists checkout_private;
grant usage on schema checkout_private to authenticated;

create function checkout_private.place_order(
  request_id uuid, method text, transfer_reference text,
  contact_name text, contact_phone text, delivery_address text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := auth.uid();
  row_item record;
  item_id uuid;
  amount numeric := 0;
  item_count integer := 0;
  status_value text := case when method = 'bank_transfer' then 'awaiting_verification' else 'pending' end;
begin
  if customer is null then raise exception 'Sign in to check out.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(customer::text, 0));
  if exists (select from public.orders o where o.id = request_id and o.customer_id = customer) then return request_id; end if;
  if method is null or method not in ('cod','bank_transfer','card') then raise exception 'Choose a payment method.'; end if;
  if nullif(trim(contact_name),'') is null or nullif(trim(contact_phone),'') is null or nullif(trim(delivery_address),'') is null then
    raise exception 'Enter your name, phone number and delivery address.';
  end if;
  if method = 'bank_transfer' and nullif(trim(transfer_reference),'') is null then raise exception 'Enter the transfer transaction ID.'; end if;

  insert into public.orders (id,customer_id,customer_name,customer_phone,address_line_1,subtotal,total,payment_method,payment_status,notes)
  values (request_id,customer,trim(contact_name),trim(contact_phone),trim(delivery_address),0,0,method,status_value,
          case when method = 'card' then 'Simulated card checkout. No funds collected.' end);

  for row_item in
    with checked_out as (
      delete from public.cart_items where user_id = customer returning *
    )
    select c.*, case when c.item_type = 'custom' then b.name else m.name end as item_name,
           case when c.item_type = 'custom' then b.total_price else m.price end as unit_price,
           case when c.item_type = 'custom' then 'custom' when m.category = 'burger' then 'signature'
                when m.category = 'drink' then 'drink' when m.category = 'dessert' then 'dessert' else 'side' end as order_type
    from checked_out c
    left join public.menu_items m on m.id = c.menu_item_id and m.available
    left join public.custom_burgers b on b.id = c.custom_burger_id and b.user_id = customer
  loop
    if row_item.unit_price is null or row_item.quantity is null or row_item.quantity < 1 then raise exception 'An item is unavailable. Review your cart.'; end if;
    insert into public.order_items(order_id,item_type,item_name,quantity,unit_price)
    values (request_id,row_item.order_type,coalesce(row_item.item_name,'Custom Burger'),row_item.quantity,row_item.unit_price)
    returning id into item_id;
    if row_item.item_type = 'custom' then
      insert into public.order_item_ingredients(order_item_id,ingredient_id,ingredient_name,unit_price)
      select item_id, ingredient_id, ingredient_name, unit_price from public.custom_burger_ingredients
      where burger_id = row_item.custom_burger_id order by position;
    end if;
    amount := amount + row_item.quantity * row_item.unit_price;
    item_count := item_count + 1;
  end loop;
  if item_count = 0 then raise exception 'Your cart is empty.'; end if;
  update public.orders set subtotal = amount, total = amount where id = request_id;
  insert into public.payments(order_id,method,amount,status,transaction_reference)
  values (request_id,method,amount,status_value,case when method = 'bank_transfer' then trim(transfer_reference) end);
  return request_id;
end;
$$;
revoke all on function checkout_private.place_order(uuid,text,text,text,text,text) from public, anon;
grant execute on function checkout_private.place_order(uuid,text,text,text,text,text) to authenticated;
create function public.place_checkout_order(request_id uuid, method text, transfer_reference text,
  contact_name text, contact_phone text, delivery_address text) returns uuid
language sql security invoker set search_path = '' as $$
  select checkout_private.place_order($1,$2,$3,$4,$5,$6);
$$;
revoke all on function public.place_checkout_order(uuid,text,text,text,text,text) from public, anon;
grant execute on function public.place_checkout_order(uuid,text,text,text,text,text) to authenticated;
