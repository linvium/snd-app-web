-- Public, read-only bucket for images used in emails (logo).
-- Public means anyone can GET an object by URL; there are deliberately NO
-- insert/update/delete policies, so only the service role / Dashboard can
-- write. Nothing here grants any access to database tables.
-- The logo (email-assets/snd-logo-email.png, 360x145 PNG cropped from
-- public/images/snd_logo_horizontal.png) was uploaded once on 2026-12-08.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('email-assets', 'email-assets', true, 524288, array['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml'])
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
