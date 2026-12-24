-- Karatku initial schema (Option B: Cloudflare Workers + Supabase)
-- Follows Supabase RLS and Postgres indexing best practices.

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  preferred_currency text not null default 'IDR',
  default_jewelry_cut_pct numeric(5,2) not null default 10.00 check (default_jewelry_cut_pct >= 0 and default_jewelry_cut_pct <= 100),
  default_no_receipt_cut_pct numeric(5,2) not null default 20.00 check (default_no_receipt_cut_pct >= 0 and default_no_receipt_cut_pct <= 100),
  privacy_mode_default boolean not null default false,
  zakat_exclude_daily_wear boolean not null default true,
  manual_24k_buyback_idr numeric(16,2) check (manual_24k_buyback_idr is null or manual_24k_buyback_idr > 0),
  created_at timestamptz not null default now()
);

create table public.storage_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null,
  note text,
  created_at timestamptz not null default now()
);

create index storage_locations_user_id_idx on public.storage_locations (user_id);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  category text not null check (category in ('logam_mulia', 'perhiasan')),
  name text not null,
  status text not null default 'owned' check (status in ('owned', 'pawned', 'sold', 'gifted')),
  storage_location_id uuid references public.storage_locations (id) on delete set null,
  acquired_at date not null,
  purchase_price_idr numeric(16,2) not null default 0 check (purchase_price_idr >= 0),
  making_fee_idr numeric(16,2) not null default 0 check (making_fee_idr >= 0),
  seller_name text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assets_user_id_idx on public.assets (user_id);
create index assets_storage_location_id_idx on public.assets (storage_location_id);

create table public.gold_details (
  asset_id uuid primary key references public.assets (id) on delete cascade,
  brand text check (brand in ('antam', 'ubs', 'galeri24', 'lotus_archi', 'minigold', 'other')),
  series text,
  serial_number text,
  production_year integer,
  packaging_intact boolean not null default true,
  jewelry_type text check (jewelry_type in ('cincin', 'kalung', 'gelang', 'anting', 'liontin', 'lainnya')),
  karat_label text,
  purity_pct numeric(5,2) not null check (purity_pct > 0 and purity_pct <= 100),
  gross_weight_g numeric(10,3) not null check (gross_weight_g > 0),
  net_gold_weight_g numeric(10,3) not null check (net_gold_weight_g > 0 and net_gold_weight_g <= gross_weight_g),
  has_receipt boolean not null default true,
  shop_buyback_cut_pct numeric(5,2) check (shop_buyback_cut_pct >= 0 and shop_buyback_cut_pct <= 100),
  is_daily_wear boolean not null default false
);

create table public.asset_documents (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets (id) on delete cascade,
  doc_type text not null check (doc_type in ('item_photo', 'receipt', 'certificate')),
  storage_path text not null,
  uploaded_at timestamptz not null default now()
);

create index asset_documents_asset_id_idx on public.asset_documents (asset_id);

create table public.asset_disposals (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets (id) on delete cascade,
  disposed_at date not null,
  disposal_type text not null check (disposal_type in ('sold', 'gifted', 'lost')),
  sale_price_idr numeric(16,2) not null default 0 check (sale_price_idr >= 0),
  buyer_name text,
  notes text
);

create index asset_disposals_asset_id_idx on public.asset_disposals (asset_id);

create table public.gold_price_snapshots (
  id bigint generated always as identity primary key,
  price_date date not null,
  source text not null check (source in ('antam', 'ubs', 'galeri24', 'lotus_archi', 'minigold', 'spot_xau_idr', 'manual')),
  denomination_g numeric(10,3),
  sell_price_idr numeric(16,2) check (sell_price_idr >= 0),
  buyback_price_idr numeric(16,2) not null check (buyback_price_idr >= 0),
  fetched_at timestamptz not null default now()
);

create unique index gold_price_snapshots_date_source_denom_idx
  on public.gold_price_snapshots (price_date, source, coalesce(denomination_g, 0));

-- Row Level Security
alter table public.users enable row level security;
alter table public.storage_locations enable row level security;
alter table public.assets enable row level security;
alter table public.gold_details enable row level security;
alter table public.asset_documents enable row level security;
alter table public.asset_disposals enable row level security;
alter table public.gold_price_snapshots enable row level security;

-- public.users
create policy users_select_own on public.users
  for select to authenticated
  using ((select auth.uid()) = id);

create policy users_insert_own on public.users
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy users_update_own on public.users
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- public.storage_locations
create policy storage_locations_select_own on public.storage_locations
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy storage_locations_insert_own on public.storage_locations
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy storage_locations_update_own on public.storage_locations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy storage_locations_delete_own on public.storage_locations
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- public.assets
create policy assets_select_own on public.assets
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy assets_insert_own on public.assets
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy assets_update_own on public.assets
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy assets_delete_own on public.assets
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- public.gold_details (scoped via parent assets.user_id)
create policy gold_details_select_own on public.gold_details
  for select to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = gold_details.asset_id and a.user_id = (select auth.uid())
  ));

create policy gold_details_insert_own on public.gold_details
  for insert to authenticated
  with check (exists (
    select 1 from public.assets a
    where a.id = gold_details.asset_id and a.user_id = (select auth.uid())
  ));

create policy gold_details_update_own on public.gold_details
  for update to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = gold_details.asset_id and a.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.assets a
    where a.id = gold_details.asset_id and a.user_id = (select auth.uid())
  ));

create policy gold_details_delete_own on public.gold_details
  for delete to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = gold_details.asset_id and a.user_id = (select auth.uid())
  ));

-- public.asset_documents (scoped via parent assets.user_id)
create policy asset_documents_select_own on public.asset_documents
  for select to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = asset_documents.asset_id and a.user_id = (select auth.uid())
  ));

create policy asset_documents_insert_own on public.asset_documents
  for insert to authenticated
  with check (exists (
    select 1 from public.assets a
    where a.id = asset_documents.asset_id and a.user_id = (select auth.uid())
  ));

create policy asset_documents_update_own on public.asset_documents
  for update to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = asset_documents.asset_id and a.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.assets a
    where a.id = asset_documents.asset_id and a.user_id = (select auth.uid())
  ));

create policy asset_documents_delete_own on public.asset_documents
  for delete to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = asset_documents.asset_id and a.user_id = (select auth.uid())
  ));

-- public.asset_disposals (scoped via parent assets.user_id)
create policy asset_disposals_select_own on public.asset_disposals
  for select to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = asset_disposals.asset_id and a.user_id = (select auth.uid())
  ));

create policy asset_disposals_insert_own on public.asset_disposals
  for insert to authenticated
  with check (exists (
    select 1 from public.assets a
    where a.id = asset_disposals.asset_id and a.user_id = (select auth.uid())
  ));

create policy asset_disposals_update_own on public.asset_disposals
  for update to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = asset_disposals.asset_id and a.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.assets a
    where a.id = asset_disposals.asset_id and a.user_id = (select auth.uid())
  ));

create policy asset_disposals_delete_own on public.asset_disposals
  for delete to authenticated
  using (exists (
    select 1 from public.assets a
    where a.id = asset_disposals.asset_id and a.user_id = (select auth.uid())
  ));

-- public.gold_price_snapshots (read-only for authenticated users; writes via service role)
create policy gold_price_snapshots_select_authenticated on public.gold_price_snapshots
  for select to authenticated
  using (true);

-- Explicit Data API grants (RLS still enforces row ownership)
grant select, insert, update on public.users to authenticated;
grant select, insert, update, delete on public.storage_locations to authenticated;
grant select, insert, update, delete on public.assets to authenticated;
grant select, insert, update, delete on public.gold_details to authenticated;
grant select, insert, update, delete on public.asset_documents to authenticated;
grant select, insert, update, delete on public.asset_disposals to authenticated;
grant select on public.gold_price_snapshots to authenticated;

-- Private storage bucket for item photos, receipts, and certificates
insert into storage.buckets (id, name, public)
values ('asset-documents', 'asset-documents', false)
on conflict (id) do nothing;

create policy asset_documents_storage_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'asset-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy asset_documents_storage_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'asset-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy asset_documents_storage_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'asset-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'asset-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy asset_documents_storage_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'asset-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Auto-provision public.users row on signup (function lives in private schema)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

insert into public.users (id, email)
select id, coalesce(email, '') from auth.users
on conflict (id) do nothing;

-- Keep public.assets.updated_at fresh on updates
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke execute on function private.set_updated_at() from public, anon, authenticated;

drop trigger if exists assets_set_updated_at on public.assets;
create trigger assets_set_updated_at
  before update on public.assets
  for each row execute function private.set_updated_at();

