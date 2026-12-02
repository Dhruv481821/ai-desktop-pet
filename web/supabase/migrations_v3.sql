-- FoxPet AI (foxpetai) — v3 Migration: User Feedback Table
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  email text,
  category text not null check (category in ('feature', 'bug', 'animal_idea', 'general')),
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.user_feedback enable row level security;

-- Only server (service_role) inserts/reads feedback via /api/feedback & /admin
create index if not exists idx_user_feedback_created on public.user_feedback (created_at desc);
