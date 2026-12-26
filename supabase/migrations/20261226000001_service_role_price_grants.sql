-- Allow Worker service_role key to sync daily gold_price_snapshots via PostgREST
grant select, insert, update, delete on public.gold_price_snapshots to service_role;
grant usage, select on all sequences in schema public to service_role;
