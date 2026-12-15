-- Public buckets serve files by URL without any SELECT policy. The old
-- "public read" policies only added the ability for anyone to LIST every file
-- in the bucket (and so learn every listing and user id, drafts included).
-- Replace them with owner-scoped SELECT, which the app still needs: the avatar
-- route lists the user's own folder, and remove() only deletes rows the caller
-- can select.

drop policy if exists "listing-images: public read" on storage.objects;
drop policy if exists "avatars: public read" on storage.objects;

create policy "listing-images: owner select"
on storage.objects for select
to authenticated
using (
  bucket_id = 'listing-images'
  and exists (
    select 1 from public.listings l
    where l.id::text = (storage.foldername(objects.name))[1]
      and l.owner_id = auth.uid()
  )
);

create policy "avatars: owner select"
on storage.objects for select
to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);
