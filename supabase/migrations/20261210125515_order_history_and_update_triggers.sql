create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  order_status text not null,
  payment_status text not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create index order_status_history_order_idx on public.order_status_history(order_id, id);
alter table public.order_status_history enable row level security;
revoke all on public.order_status_history from public, anon, authenticated;
grant select on public.order_status_history to authenticated;
create policy customer_reads_status_history on public.order_status_history
  for select to authenticated using (
    exists (select 1 from public.orders o
            where o.id = order_id and o.customer_id = (select auth.uid()))
  );

-- Capture the initial state and each subsequent change to either status.
create function public.record_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (old.order_status, old.payment_status) is not distinct from
       (new.order_status, new.payment_status) then
      return new;
    end if;
  end if;
  insert into public.order_status_history(order_id, order_status, payment_status)
  values (new.id, new.order_status, new.payment_status);
  return new;
end;
$$;
revoke execute on function public.record_order_status() from public, anon, authenticated;

create trigger log_order_status
after insert or update of order_status, payment_status on public.orders
for each row execute function public.record_order_status();

-- Existing orders have only a current snapshot. Earlier transitions are unknown.
insert into public.order_status_history(order_id, order_status, payment_status)
select id, order_status, payment_status from public.orders;

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger orders_updated_at before update on public.orders
for each row execute function public.touch_updated_at();

create trigger payments_updated_at before update on public.payments
for each row execute function public.touch_updated_at();

create trigger cart_items_updated_at before update on public.cart_items
for each row execute function public.touch_updated_at();
