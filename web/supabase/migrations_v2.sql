-- FoxDesk AI — v2 Migration: Pricing, Fox-only Image, First-100 Promo Claims
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

-- Allow null preview_image_url until real animal artwork is uploaded
alter table public.pet_catalog alter column preview_image_url drop not null;
alter table public.pet_catalog alter column preview_image_url drop default;

-- Update existing catalog: only Fox keeps /assets/fox.png; update rarity pricing
update public.pet_catalog set preview_image_url = '/assets/fox.png' where id = 'fox';
update public.pet_catalog set preview_image_url = null where id <> 'fox';

update public.pet_catalog set price_inr = 69, price_usd_cents = 149 where id = 'panda';
update public.pet_catalog set price_inr = 79, price_usd_cents = 179 where id = 'penguin';
update public.pet_catalog set price_inr = 89, price_usd_cents = 199 where id = 'shiba';
update public.pet_catalog set price_inr = 99, price_usd_cents = 229 where id = 'bunny';

update public.pet_catalog set price_inr = 349, price_usd_cents = 599 where id = 'baby-dragon';
update public.pet_catalog set price_inr = 379, price_usd_cents = 649 where id = 'cyber-wolf';
update public.pet_catalog set price_inr = 399, price_usd_cents = 699 where id = 'red-panda';

update public.pet_catalog set price_inr = 499, price_usd_cents = 899 where id = 'golden-kitsune';
update public.pet_catalog set price_inr = 599, price_usd_cents = 999 where id = 'galaxy-phoenix';

-- First-100 Launch Promo Claims (1 free Normal pet on 1st login for first 100 users)
create table if not exists public.launch_promo_claims (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pet_id text not null references public.pet_catalog(id) on delete restrict,
  claim_number integer generated always as identity,
  claimed_at timestamptz not null default now()
);

alter table public.launch_promo_claims enable row level security;

drop policy if exists "Users read own promo claim" on public.launch_promo_claims;
create policy "Users read own promo claim"
  on public.launch_promo_claims
  for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.launch_promo_claims to authenticated;
