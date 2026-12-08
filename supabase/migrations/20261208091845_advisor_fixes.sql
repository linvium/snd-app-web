-- Supabase advisor fixes (8.12.2026).

-- 1) pg_net was created in "public" by 20261208081510_schedule_email_drain.
--    Its callable functions live in schema "net" either way; only the
--    extension's home schema moves. snd_drain_email_queue is plpgsql, so it
--    resolves net.http_post at call time and keeps working.
drop extension if exists pg_net;
create extension pg_net with schema extensions;

-- 2) Trigger function exposed as an RPC. Triggers do not need EXECUTE at fire
--    time (it is checked only when the trigger is created), so callers lose
--    nothing.
revoke execute on function public.update_listing_favorite_count() from public, anon, authenticated;
