-- Dermatologist-owned products for their private recommendation catalog.
create table if not exists public.doctor_products (
  id uuid primary key default gen_random_uuid(),
  dermatologist_id uuid not null references public.doctor_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  brand text not null default '' check (char_length(brand) <= 120),
  category text not null default 'piel' check (category in ('piel', 'cabello', 'mixta')),
  description text not null default '' check (char_length(description) <= 1200),
  usage_instructions text not null default '' check (char_length(usage_instructions) <= 800),
  warnings text not null default '' check (char_length(warnings) <= 800),
  image_url text check (image_url is null or char_length(image_url) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists doctor_products_owner_created
  on public.doctor_products (dermatologist_id, created_at desc);

alter table public.doctor_products enable row level security;

drop policy if exists "Dermatologists read own products" on public.doctor_products;
create policy "Dermatologists read own products" on public.doctor_products
  for select to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

drop policy if exists "Dermatologists add own products" on public.doctor_products;
create policy "Dermatologists add own products" on public.doctor_products
  for insert to authenticated with check (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

drop policy if exists "Dermatologists update own products" on public.doctor_products;
create policy "Dermatologists update own products" on public.doctor_products
  for update to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  ) with check (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

drop policy if exists "Dermatologists delete own products" on public.doctor_products;
create policy "Dermatologists delete own products" on public.doctor_products
  for delete to authenticated using (
    dermatologist_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'dermatologo')
  );

revoke all on public.doctor_products from anon, authenticated;
grant select, insert, update, delete on public.doctor_products to authenticated;

notify pgrst, 'reload schema';

