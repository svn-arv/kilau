-- Add optional Indonesian jewelry & receipt tracking fields to gold_details
alter table public.gold_details
  add column if not exists gold_color text check (gold_color in ('kuning', 'putih', 'rose', 'kombinasi')),
  add column if not exists invoice_number text;
