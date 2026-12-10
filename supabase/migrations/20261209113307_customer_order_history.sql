alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_ingredients enable row level security;

grant select on public.orders, public.order_items, public.order_item_ingredients to authenticated;

create policy customer_reads_orders on public.orders for select to authenticated
using (customer_id = (select auth.uid()));

create policy customer_reads_order_items on public.order_items for select to authenticated
using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid())));

create policy customer_reads_order_ingredients on public.order_item_ingredients for select to authenticated
using (exists (select 1 from public.order_items i where i.id = order_item_id));
