-- A renter keeps seeing the item they talked about or rented, even after the
-- owner pauses, archives or deletes the listing. Without this the inbox,
-- the thread header and "Moji najmovi" fall back to a generic "Oglas" with no
-- photo, including during an active rental when the owner pauses the listing.
--
-- Read-only and limited to listings the viewer has a conversation about; it
-- does not make paused or deleted listings searchable (search filters on
-- status explicitly).

create policy "listings: select as conversation party"
  on public.listings
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.listing_id = listings.id
        and auth.uid() in (c.renter_id, c.owner_id)
    )
  );

create policy "listing_images: select as conversation party"
  on public.listing_images
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversations c
      where c.listing_id = listing_images.listing_id
        and auth.uid() in (c.renter_id, c.owner_id)
    )
  );
