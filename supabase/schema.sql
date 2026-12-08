-- Ruma asset table and per-user access rules.
-- Run this in Supabase SQL Editor before using the connected app.

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  brand text,
  category text not null default 'Peralatan'
    check (category in ('Elektronik', 'Peralatan', 'Furnitur')),
  purchase_date date,
  purchase_price bigint check (purchase_price is null or purchase_price >= 0),
  used_date date,
  location text,
  status text not null default 'Terawat',
  icon text not null default '🏠',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists assets_owner_created_idx
  on public.assets (owner_id, created_at desc);

alter table public.assets enable row level security;

drop policy if exists "Users can read their own assets" on public.assets;
create policy "Users can read their own assets"
  on public.assets for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can add their own assets" on public.assets;
create policy "Users can add their own assets"
  on public.assets for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Users can update their own assets" on public.assets;
create policy "Users can update their own assets"
  on public.assets for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Users can delete their own assets" on public.assets;
create policy "Users can delete their own assets"
  on public.assets for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on table public.assets from anon;
grant select, insert, update, delete on table public.assets to authenticated;
