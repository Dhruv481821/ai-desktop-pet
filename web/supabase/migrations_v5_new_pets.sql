-- FoxPet AI — v5 Migration: Add newly generated 3D pets
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

insert into public.pet_catalog (id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sort_order)
values
  ('beagle', 'Scout Beagle', 'Curious detective pup who tracks your goals.', 'normal', 79, 158, false, '#b45309', '/assets/pets/beagle.png', 40),
  ('calico-cat', 'Calico Kitty', 'Sweet tri-color kitten who purrs during focus.', 'normal', 79, 158, false, '#fb923c', '/assets/pets/calico-cat.png', 41),
  ('chinchilla', 'Velvet Chinchilla', 'Ultra-fluffy silver puffball with giant ears.', 'normal', 89, 178, false, '#94a3b8', '/assets/pets/chinchilla.png', 42),
  ('corgi', 'Happy Corgi', 'Bouncy Pembroke corgi with nonstop positivity.', 'normal', 79, 158, false, '#f97316', '/assets/pets/corgi.png', 43),
  ('dalmatian', 'Spotty Dalmatian', 'Classic spotted pup with playful firehouse energy.', 'normal', 89, 178, false, '#e2e8f0', '/assets/pets/dalmatian.png', 44),
  ('duckling', 'Sunny Duckling', 'Brightens your screen with cheerful focus vibes.', 'normal', 69, 149, false, '#facc15', '/assets/pets/duckling.png', 45),
  ('ferret', 'Playful Ferret', 'Curious slinky buddy always peeking at your code.', 'normal', 79, 158, false, '#a16207', '/assets/pets/ferret.png', 46),
  ('french-bulldog', 'Frenchie Pup', 'Bat-eared desk buddy with big personality.', 'normal', 89, 178, false, '#64748b', '/assets/pets/french-bulldog.png', 47),
  ('golden-retriever', 'Golden Pup', 'Your most loyal desk cheerleader every day.', 'normal', 89, 178, false, '#eab308', '/assets/pets/golden-retriever.png', 48),
  ('guinea-pig', 'Caramel Guinea Pig', 'Tiny cozy floof who loves quiet Pomodoro timers.', 'normal', 69, 149, false, '#ea580c', '/assets/pets/guinea-pig.png', 49),
  ('hamster', 'Cheeky Hamster', 'Full of energy and snacks for late-night sprints.', 'normal', 69, 149, false, '#f59e0b', '/assets/pets/hamster.png', 50),
  ('hedgehog', 'Pocket Hedgehog', 'Tiny spiky desk friend with a warm smile.', 'normal', 69, 149, false, '#d97706', '/assets/pets/hedgehog.png', 51),
  ('husky-pup', 'Husky Pup', 'Ice-blue eyed pup built for deep winter focus.', 'normal', 89, 178, false, '#38bdf8', '/assets/pets/husky-pup.png', 52),
  ('koala', 'Eucalyptus Koala', 'Sleepy eucalyptus buddy who loves calm study hours.', 'normal', 69, 149, false, '#94a3b8', '/assets/pets/koala.png', 53),
  ('lemur', 'Ringtail Lemur', 'Striped-tail acrobat bringing playful focus.', 'normal', 89, 178, false, '#94a3b8', '/assets/pets/lemur.png', 54),
  ('meerkat', 'Lookout Meerkat', 'Always on lookout for distractions on your screen.', 'normal', 79, 158, false, '#ca8a04', '/assets/pets/meerkat.png', 55),
  ('otter', 'River Otter', 'Playful otter cheering every milestone you finish.', 'normal', 69, 149, false, '#38bdf8', '/assets/pets/otter.png', 56),
  ('pug', 'Cozy Pug', 'Squishy-faced companion for relaxed coding.', 'normal', 79, 158, false, '#a8a29e', '/assets/pets/pug.png', 57),
  ('raccoon', 'Bandit Raccoon', 'Clever midnight coder who loves dark mode.', 'normal', 89, 178, false, '#64748b', '/assets/pets/raccoon.png', 58),
  ('ragdoll-cat', 'Fluffy Ragdoll', 'Cloud-soft blue-eyed kitty for peaceful reading.', 'normal', 89, 178, false, '#60a5fa', '/assets/pets/ragdoll-cat.png', 59),
  ('siamese-cat', 'Siamese Cat', 'Elegant cream-and-espresso cat for clean desks.', 'normal', 79, 158, false, '#d6d3d1', '/assets/pets/siamese-cat.png', 60),
  ('sloth', 'Chill Sloth', 'Reminds you to breathe, stretch, and stay calm.', 'normal', 79, 158, false, '#84cc16', '/assets/pets/sloth.png', 61),
  ('squirrel', 'Acorn Squirrel', 'Busily collecting focus streaks like acorns.', 'normal', 69, 149, false, '#c2410c', '/assets/pets/squirrel.png', 62)
on conflict (id) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  rarity = excluded.rarity,
  price_inr = excluded.price_inr,
  price_usd_cents = excluded.price_usd_cents,
  accent_color = excluded.accent_color,
  preview_image_url = excluded.preview_image_url,
  sort_order = excluded.sort_order;
