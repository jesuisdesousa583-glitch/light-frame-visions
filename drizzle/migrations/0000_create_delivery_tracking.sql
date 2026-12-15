create table public.delivery_orders (
  id uuid primary key default gen_random_uuid(),
  loja text not null,
  endereco text not null,
  status text not null default 'recebido',
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.courier_positions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.delivery_orders(id) on delete cascade,
  courier_id uuid not null,
  lat double precision not null,
  lng double precision not null,
  created_at timestamp with time zone not null default now()
);

create index courier_positions_order_id_created_at_idx on public.courier_positions (order_id, created_at desc);

create trigger set_delivery_orders_updated_at before update on public.delivery_orders
  for each row execute function public.update_updated_at_column();

grant select, insert on public.delivery_orders to anon;
grant select, insert, update on public.delivery_orders to authenticated;
grant all on public.delivery_orders to service_role;

grant select on public.courier_positions to anon, authenticated;
grant insert on public.courier_positions to authenticated;
grant all on public.courier_positions to service_role;

alter table public.delivery_orders enable row level security;
alter table public.courier_positions enable row level security;

create policy "Anyone can view delivery orders" on public.delivery_orders
  for select to anon, authenticated using (true);

create policy "Anyone can create delivery orders" on public.delivery_orders
  for insert to anon, authenticated with check (true);

create policy "Signed-in couriers can update delivery orders" on public.delivery_orders
  for update to authenticated using (true) with check (true);

create policy "Anyone can view courier positions" on public.courier_positions
  for select to anon, authenticated using (true);

create policy "Signed-in couriers can post their position" on public.courier_positions
  for insert to authenticated with check (courier_id = (select auth.uid()));

alter publication supabase_realtime add table public.courier_positions;
alter publication supabase_realtime add table public.delivery_orders;