-- Allow anonymous (guest) visitors to read public daily gold reference prices
create policy gold_price_snapshots_select_anon on public.gold_price_snapshots
  for select to anon
  using (true);

grant select on public.gold_price_snapshots to anon;
