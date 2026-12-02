-- FoxPet AI — v5 Migration: Add newly generated 3D pets
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

insert into public.pet_catalog (id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sort_order)
values
  ('dalmatian', 'Spotty Dalmatian', 'Classic spotted pup with playful firehouse energy.', 'normal', 89, 178, false, '#e2e8f0', '/assets/pets/dalmatian.png', 40),
  ('duckling', 'Sunny Duckling', 'Brightens your screen with cheerful focus vibes.', 'normal', 69, 149, false, '#facc15', '/assets/pets/duckling.png', 41),
  ('hamster', 'Cheeky Hamster', 'Full of energy and snacks for late-night sprints.', 'normal', 69, 149, false, '#f59e0b', '/assets/pets/hamster.png', 42),
  ('hedgehog', 'Pocket Hedgehog', 'Tiny spiky desk friend with a warm smile.', 'normal', 69, 149, false, '#d97706', '/assets/pets/hedgehog.png', 43),
  ('husky-pup', 'Husky Pup', 'Ice-blue eyed pup built for deep winter focus.', 'normal', 89, 178, false, '#38bdf8', '/assets/pets/husky-pup.png', 44),
  ('koala', 'Eucalyptus Koala', 'Sleepy eucalyptus buddy who loves calm study hours.', 'normal', 69, 149, false, '#94a3b8', '/assets/pets/koala.png', 45),
  ('pug', 'Cozy Pug', 'Squishy-faced companion for relaxed coding.', 'normal', 79, 158, false, '#a8a29e', '/assets/pets/pug.png', 46),
  ('ragdoll-cat', 'Fluffy Ragdoll', 'Cloud-soft blue-eyed kitty for peaceful reading.', 'normal', 89, 178, false, '#60a5fa', '/assets/pets/ragdoll-cat.png', 47),
  ('sloth', 'Chill Sloth', 'Reminds you to breathe, stretch, and stay calm.', 'normal', 79, 158, false, '#84cc16', '/assets/pets/sloth.png', 48)
on conflict (id) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  rarity = excluded.rarity,
  price_inr = excluded.price_inr,
  price_usd_cents = excluded.price_usd_cents,
  accent_color = excluded.accent_color,
  preview_image_url = excluded.preview_image_url,
  sort_order = excluded.sort_order;
