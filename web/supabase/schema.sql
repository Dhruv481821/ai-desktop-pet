-- FoxDesk AI — Step 1: Pet Catalog, User Unlocked Pets & VIP Subscriptions
-- Run this inside Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

create extension if not exists "pgcrypto";

-- 1. Pet Catalog (Free, Normal, Rare, Super Rare)
create table if not exists public.pet_catalog (
  id text primary key,
  name text not null,
  tagline text not null,
  rarity text not null check (rarity in ('free', 'normal', 'rare', 'super_rare')),
  price_inr integer not null default 0 check (price_inr >= 0),
  price_usd_cents integer not null default 0 check (price_usd_cents >= 0),
  is_free boolean not null default false,
  is_active boolean not null default true,
  accent_color text not null default '#f97316',
  preview_image_url text not null default '/assets/fox.png',
  sprite_pack_url text,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

-- 2. User Unlocked Pets (Server/Webhook writes only; users can only read their own)
create table if not exists public.user_unlocked_pets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pet_id text not null references public.pet_catalog(id) on delete cascade,
  unlock_source text not null check (unlock_source in ('free', 'purchase', 'vip_pass', 'promo')),
  payment_ref text,
  unlocked_at timestamptz not null default now(),
  unique (user_id, pet_id)
);

-- 3. VIP All-Access Subscriptions (Server/Webhook writes only)
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'vip_monthly', 'vip_yearly')),
  status text not null default 'inactive' check (status in ('active', 'inactive', 'cancelled', 'expired')),
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.pet_catalog enable row level security;
alter table public.user_unlocked_pets enable row level security;
alter table public.subscriptions enable row level security;

-- Policies: pet_catalog is publicly readable for active pets
drop policy if exists "Public can read active pets" on public.pet_catalog;
create policy "Public can read active pets"
  on public.pet_catalog
  for select
  to anon, authenticated
  using (is_active = true);

-- Policies: users can only read their own unlocked pets (never insert/update directly!)
drop policy if exists "Users read own unlocked pets" on public.user_unlocked_pets;
create policy "Users read own unlocked pets"
  on public.user_unlocked_pets
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Policies: users can only read their own subscription
drop policy if exists "Users read own subscription" on public.subscriptions;
create policy "Users read own subscription"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Helpful indexes
create index if not exists idx_pet_catalog_rarity on public.pet_catalog (rarity, sort_order);
create index if not exists idx_user_unlocked_pets_user on public.user_unlocked_pets (user_id);

-- Explicit schema & table grants (secure: read-only for clients; writes require service_role)
grant usage on schema public to anon, authenticated;
grant select on public.pet_catalog to anon, authenticated;
grant select on public.user_unlocked_pets to authenticated;
grant select on public.subscriptions to authenticated;

-- Seed Starter Catalog (3 Free + Normal + Rare + Super Rare)
insert into public.pet_catalog (id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sort_order)
values
  ('fox', 'Bandana Fox', 'Curious, warm, and always cheering your focus streaks.', 'free', 0, 0, true, '#f97316', '/assets/fox.png', 1),
  ('cat', 'Tabby Kitten', 'Cozy study buddy who naps when you rest.', 'free', 0, 0, true, '#f59e0b', '/assets/fox_happy.png', 2),
  ('bot', 'Owl Bot', 'Minimalist AI sentinel built for deep coding sessions.', 'free', 0, 0, true, '#38bdf8', '/assets/fox_focused.png', 3),

  ('panda', 'Bamboo Panda', 'Calm Pomodoro companion for long study marathons.', 'normal', 29, 99, false, '#22c55e', '/assets/fox_happy.png', 10),
  ('penguin', 'Chill Penguin', 'Cool-headed focus partner for late-night builds.', 'normal', 29, 99, false, '#06b6d4', '/assets/fox_focused.png', 11),
  ('shiba', 'Shiba Inu', 'Loyal streak keeper that nudges you off distractions.', 'normal', 49, 149, false, '#eab308', '/assets/fox.png', 12),
  ('bunny', 'Cloud Bunny', 'Soft aesthetic companion for writing & design.', 'normal', 49, 149, false, '#ec4899', '/assets/fox_happy.png', 13),

  ('baby-dragon', 'Baby Dragon', 'Sparks up when you hit consecutive focus goals.', 'rare', 79, 199, false, '#ef4444', '/assets/fox_focused.png', 20),
  ('cyber-wolf', 'Cyber Wolf', 'Neon-visor sentinel for hardcore sprint nights.', 'rare', 99, 249, false, '#8b5cf6', '/assets/fox_focused.png', 21),
  ('red-panda', 'Red Panda', 'Playful desk acrobat with expressive break reminders.', 'rare', 99, 249, false, '#f97316', '/assets/fox_happy.png', 22),

  ('golden-kitsune', 'Golden Kitsune', 'Nine-tailed mythic guardian with golden aura effects.', 'super_rare', 149, 399, false, '#facc15', '/assets/fox_happy.png', 30),
  ('galaxy-phoenix', 'Galaxy Phoenix', 'Cosmic companion unlocked with exclusive stardust glow.', 'super_rare', 199, 499, false, '#a855f7', '/assets/fox.png', 31)
on conflict (id) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  rarity = excluded.rarity,
  price_inr = excluded.price_inr,
  price_usd_cents = excluded.price_usd_cents,
  is_free = excluded.is_free,
  accent_color = excluded.accent_color,
  preview_image_url = excluded.preview_image_url,
  sort_order = excluded.sort_order;
