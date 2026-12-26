-- Karatku Pro (Obsidian model): unlimited local free core; server-enforced Pro entitlements for Cloud, PDF Dossier, Zakat, & Price Alerts

create table public.subscriptions (
  user_id uuid primary key references public.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro_trial', 'pro_yearly', 'pro_lifetime')),
  status text not null default 'inactive' check (status in ('inactive', 'active', 'expired', 'canceled')),
  current_period_end timestamptz,
  provider text check (provider in ('trial', 'mayar', 'midtrans', 'manual')),
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null unique,
  user_id uuid references public.users (id) on delete set null,
  plan text,
  amount_idr integer check (amount_idr is null or amount_idr >= 0),
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now()
);

create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  source text not null check (source in ('antam', 'ubs', 'galeri24', 'spot_xau_idr')),
  denomination_g numeric(10,3),
  target_buyback_idr numeric(16,2) not null check (target_buyback_idr > 0),
  direction text not null default 'above' check (direction in ('above', 'below')),
  is_active boolean not null default true,
  last_triggered_at timestamptz,
  created_at timestamptz not null default now()
);

create index price_alerts_user_id_idx on public.price_alerts (user_id);
create index price_alerts_active_idx on public.price_alerts (is_active) where is_active = true;

-- Helper to verify active Pro entitlement inside RLS policies
create or replace function private.is_user_pro(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.user_id = uid
      and s.status = 'active'
      and (
        s.plan = 'pro_lifetime'
        or (s.plan in ('pro_trial', 'pro_yearly') and s.current_period_end is not null and s.current_period_end > now())
      )
  );
$$;

revoke execute on function private.is_user_pro(uuid) from public, anon;
grant execute on function private.is_user_pro(uuid) to authenticated, service_role;

-- RLS
alter table public.subscriptions enable row level security;
alter table public.payment_events enable row level security;
alter table public.price_alerts enable row level security;

-- Subscriptions: user can ONLY read their own row; writes strictly via service_role (Worker webhook / signup trigger)
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Price alerts: user owns rows; creating/activating alerts requires active Pro entitlement
create policy price_alerts_select_own on public.price_alerts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy price_alerts_insert_pro on public.price_alerts
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and private.is_user_pro((select auth.uid()))
  );

create policy price_alerts_update_own on public.price_alerts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy price_alerts_delete_own on public.price_alerts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Grants
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;
grant select, insert, update, delete on public.payment_events to service_role;
grant select, insert, update, delete on public.price_alerts to authenticated, service_role;
grant select on public.users to service_role;

-- Keep subscriptions.updated_at fresh
drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

-- Auto-provision 14-day Pro Cloud Trial on signup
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

  insert into public.subscriptions (user_id, plan, status, current_period_end, provider)
  values (new.id, 'pro_trial', 'active', now() + interval '14 days', 'trial')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

-- Backfill existing early-beta users with Pro Lifetime access
insert into public.subscriptions (user_id, plan, status, current_period_end, provider, provider_ref)
select id, 'pro_lifetime', 'active', null, 'manual', 'early-beta-founder'
from public.users
on conflict (user_id) do nothing;
