-- FoxPet AI — v4 Migration: Add real 3D transparent PNGs for all 12 pets
-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

update public.pet_catalog set preview_image_url = '/assets/fox.png' where id = 'fox';
update public.pet_catalog set preview_image_url = '/assets/pets/cat.png' where id = 'cat';
update public.pet_catalog set preview_image_url = '/assets/pets/bot.png' where id = 'bot';
update public.pet_catalog set preview_image_url = '/assets/pets/panda.png' where id = 'panda';
update public.pet_catalog set preview_image_url = '/assets/pets/penguin.png' where id = 'penguin';
update public.pet_catalog set preview_image_url = '/assets/pets/shiba.png' where id = 'shiba';
update public.pet_catalog set preview_image_url = '/assets/pets/bunny.png' where id = 'bunny';
update public.pet_catalog set preview_image_url = '/assets/pets/baby-dragon.png' where id = 'baby-dragon';
update public.pet_catalog set preview_image_url = '/assets/pets/cyber-wolf.png' where id = 'cyber-wolf';
update public.pet_catalog set preview_image_url = '/assets/pets/red-panda.png' where id = 'red-panda';
update public.pet_catalog set preview_image_url = '/assets/pets/golden-kitsune.png' where id = 'golden-kitsune';
update public.pet_catalog set preview_image_url = '/assets/pets/galaxy-phoenix.png' where id = 'galaxy-phoenix';
