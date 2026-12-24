-- Add buyback calculation basis (market vs store invoice) and flat IDR cut support
alter table public.gold_details
  add column if not exists buyback_basis text not null default 'market'
    check (buyback_basis in ('market', 'invoice')),
  add column if not exists shop_buyback_cut_idr numeric(16,2)
    check (shop_buyback_cut_idr is null or shop_buyback_cut_idr >= 0);
