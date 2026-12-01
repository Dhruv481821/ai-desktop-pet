-- FoxDesk AI — Step 2: Payment Orders Table (Razorpay)
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text,
  item_type text not null check (item_type in ('pet', 'vip_monthly', 'vip_yearly')),
  pet_id text references public.pet_catalog(id) on delete set null,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.payment_orders enable row level security;

drop policy if exists "Users read own payment orders" on public.payment_orders;
create policy "Users read own payment orders"
  on public.payment_orders
  for select
  to authenticated
  using (auth.uid() = user_id);

create index if not exists idx_payment_orders_user on public.payment_orders (user_id, created_at desc);

grant select on public.payment_orders to authenticated;
