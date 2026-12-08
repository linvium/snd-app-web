-- Internal SECURITY DEFINER functions were callable by anyone through
-- /rest/v1/rpc/<name> (Supabase security advisor, 7 Dec 2026).
--
-- * snd_refresh_last_message_preview has no caller check at all: anyone who
--   knows a conversation id could rewrite its inbox preview.
-- * the recount/sync/metrics/trigger helpers are for triggers and cron only.
--
-- Triggers and other SECURITY DEFINER functions keep working: they run as the
-- function owner, and trigger functions are not checked for EXECUTE when the
-- trigger fires. No app code calls these directly (checked with grep).

revoke execute on function public.snd_refresh_last_message_preview(uuid, uuid, character varying) from public, anon, authenticated;
revoke execute on function public.snd_recount_category(uuid) from public, anon, authenticated;
revoke execute on function public.snd_recount_review_targets(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.snd_refresh_owner_response_metrics() from public, anon, authenticated;
revoke execute on function public.snd_sync_category_counts() from public, anon, authenticated;
revoke execute on function public.snd_sync_listing_category_name() from public, anon, authenticated;
revoke execute on function public.snd_reviews_rollup_trigger() from public, anon, authenticated;
revoke execute on function public.handle_auth_user_updated() from public, anon, authenticated;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;

-- Called lazily by signed-in owners (listOwnDrafts / createDraft); guests have
-- no business triggering it.
revoke execute on function public.snd_purge_expired_drafts() from public, anon;
grant execute on function public.snd_purge_expired_drafts() to authenticated;

-- Message edit/delete RPCs need a signed-in caller; guests never.
revoke execute on function public.snd_edit_text_message(uuid, uuid, text) from public, anon;
revoke execute on function public.snd_delete_text_message(uuid, uuid) from public, anon;
revoke execute on function public.snd_send_text_message(uuid, text) from public, anon;
