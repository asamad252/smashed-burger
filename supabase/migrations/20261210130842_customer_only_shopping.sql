-- Enforce customer-only shopping even inside security-definer checkout functions.
create function checkout_private.require_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
begin
  if tg_table_name = 'orders' then
    owner_id := new.customer_id;
  else
    owner_id := new.user_id;
  end if;
  if not exists (select from public.profiles where id = owner_id and role = 'customer') then
    raise exception 'A customer account is required to shop.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function checkout_private.require_customer() from public, anon, authenticated;

create trigger customer_cart_only before insert or update on public.cart_items
  for each row execute function checkout_private.require_customer();
create trigger customer_burger_only before insert on public.custom_burgers
  for each row execute function checkout_private.require_customer();
create trigger customer_checkout_only before insert on public.orders
  for each row execute function checkout_private.require_customer();

create policy customer_cart_access on public.cart_items as restrictive for all to authenticated
  using (exists (select from public.profiles where id = (select auth.uid()) and role = 'customer'));
create policy customer_burger_access on public.custom_burgers as restrictive for all to authenticated
  using (exists (select from public.profiles where id = (select auth.uid()) and role = 'customer'));
