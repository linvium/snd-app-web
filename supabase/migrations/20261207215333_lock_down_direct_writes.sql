-- Lock down direct table writes from the browser roles.
--
-- Found in the go-live security review (2026-12-07): the anon and
-- authenticated roles still had the default INSERT/UPDATE/DELETE grants on
-- every table, so RLS was the only guard. Several policies check only "is this
-- row mine", not "which columns may change", which let a signed-in user, with
-- the public anon key and their own JWT:
--   * insert a booking with status 'booked' on someone else's listing and
--     block their calendar (31 blocked days in a rolled-back test);
--   * move their own booking to any status (e.g. 'rated') without the flow;
--   * post a 'system' message ("Vlasnik je prihvatio zahtev.") as themselves;
--   * set rating_avg / rating_count / view_count on their own listings;
--   * insert or publish a review with any rating outside the review flow.
--
-- Every one of these writes already goes through a SECURITY DEFINER RPC or the
-- service role (edge functions), which are not affected by these grants. The
-- app's remaining direct writes are re-granted column by column below:
--   listings          insert draft; update editable fields + status/slug/dates
--   listing_images    insert, delete, update sort_order
--   conversations     update the unread counters (mark read)
--   notifications     update read_at
--   review_reports    insert (upsert with ignoreDuplicates)
--   favorites, locations, listing_locations, blocked_dates, user_profiles keep
--   their current authenticated grants (RLS + column grants already fit).

-- 1) The anon role never writes anything except the waitlist.
revoke insert, update, delete on
  public.bookings, public.reviews, public.messages, public.conversations,
  public.listings, public.listing_images, public.listing_locations,
  public.blocked_dates, public.favorites, public.locations,
  public.notifications, public.payments, public.kyc_verifications,
  public.review_reports, public.user_profiles
from anon;

-- 2) Flow tables: only the RPCs write them.
revoke insert, update, delete on public.bookings from authenticated;
revoke insert, update, delete on public.reviews from authenticated;
revoke insert, update, delete on public.messages from authenticated;
revoke insert, update, delete on public.payments from authenticated;
revoke insert, update, delete on public.kyc_verifications from authenticated;

-- 3) Conversations: only "mark as read".
revoke insert, update, delete on public.conversations from authenticated;
grant update (renter_unread_count, owner_unread_count) on public.conversations to authenticated;

-- 4) Listings: no rating, counters or ownership changes from the browser.
revoke insert, update on public.listings from authenticated;
grant insert (owner_id, cancellation_policy, status) on public.listings to authenticated;
grant update (
  title, description, category_id,
  price_1_day_minor, price_3_days_minor, price_7_days_minor,
  item_value_minor, cancellation_policy,
  status, slug, published_at, deleted_at
) on public.listings to authenticated;
-- Listings are soft-deleted; drafts are purged by snd_purge_expired_drafts.
revoke delete on public.listings from authenticated;

-- 5) Listing images: reorder only.
revoke update on public.listing_images from authenticated;
grant update (sort_order) on public.listing_images to authenticated;

-- 6) Notifications: mark read only.
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- 7) Review reports: insert only.
revoke update, delete on public.review_reports from authenticated;

-- 8) Favorite counter. The trigger ran as the user who saves the listing, and
--    RLS only lets the owner update a listing, so favorite_count never moved
--    for anyone else's listing (every listing showed 0). With the column grant
--    above it would now fail outright, so it runs as definer, and the counts
--    are rebuilt from the favorites table.
alter function public.update_listing_favorite_count() security definer;
update public.listings l
   set favorite_count = coalesce((select count(*) from public.favorites f where f.listing_id = l.id), 0)
 where l.favorite_count is distinct from coalesce((select count(*) from public.favorites f where f.listing_id = l.id), 0);

-- 9) Advisor: functions without a fixed search_path.
alter function public.set_updated_at() set search_path = public;
alter function public.check_listing_images_limit() set search_path = public;
alter function public.update_listing_favorite_count() set search_path = public;
alter function public.snd_haversine_m(double precision, double precision, double precision, double precision) set search_path = public;
alter function public.snd_message_payload(public.messages) set search_path = public;
alter function public.handle_auth_user_updated() set search_path = public;
alter function public.handle_new_auth_user() set search_path = public;
