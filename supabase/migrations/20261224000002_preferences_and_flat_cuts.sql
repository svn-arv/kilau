-- Add server-synced zakat visibility toggle and default flat IDR jewelry buyback cuts
alter table public.users
  add column if not exists zakat_enabled boolean not null default true,
  add column if not exists default_jewelry_cut_idr numeric(16,2)
    check (default_jewelry_cut_idr is null or default_jewelry_cut_idr >= 0),
  add column if not exists default_no_receipt_cut_idr numeric(16,2)
    check (default_no_receipt_cut_idr is null or default_no_receipt_cut_idr >= 0);
