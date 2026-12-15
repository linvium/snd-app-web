-- Parallel photo uploads all got the same sort_order (fixed in the app on
-- 7 Dec 2026), so some listings have ties and a random cover photo.
-- Renumber every listing's photos 0..n-1, keeping the current order and
-- breaking ties by upload time. Idempotent.
with ranked as (
  select id,
         row_number() over (partition by listing_id order by sort_order, created_at, id) - 1 as position
  from public.listing_images
)
update public.listing_images li
   set sort_order = ranked.position
  from ranked
 where ranked.id = li.id
   and li.sort_order is distinct from ranked.position;
