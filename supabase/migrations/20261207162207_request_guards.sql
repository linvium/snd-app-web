-- New rental requests are checked against what already exists.
--
-- * A renter could open a second request on the same item while the first
--   was still open or already booked. The conversation then points at the new
--   request, so the earlier one could no longer be answered (owner got
--   NOT_FOUND) and a booked term vanished from the thread - nobody could mark
--   it picked up or returned any more. One active request or booking per
--   renter and item; "Pošalji novi zahtev" is offered only after it ends.
-- * Requested dates were never checked against the calendar, so a request
--   for days that are already booked or blocked by the owner went through.
--
-- Also: snd_booking_dates_taken treated a NULL booking id as "every block is
-- mine" (x <> NULL is NULL), so it could not be used before a booking exists.

create or replace function public.snd_booking_dates_taken(
  p_listing_id uuid,
  p_booking_id uuid,
  p_start date,
  p_end date
)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select exists (
    select 1
      from public.blocked_dates b
     where b.listing_id = p_listing_id
       and b.date between p_start and p_end
       and b.booking_id is distinct from p_booking_id
  );
$function$;

revoke execute on function public.snd_booking_dates_taken(uuid, uuid, date, date) from public, anon, authenticated;

create or replace function public.snd_create_rental_request(
  p_listing_id uuid,
  p_body text,
  p_start_date date default null,
  p_end_date date default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_renter_id uuid := auth.uid();
  v_listing record;
  v_location_id uuid;
  v_days smallint;
  v_reference varchar(12);
  v_booking_id uuid;
  v_conversation_id uuid;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_preview varchar(160);
begin
  if v_renter_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_body is null or char_length(btrim(p_body)) < 1 or char_length(p_body) > 2000 then
    raise exception 'VALIDATION_FAILED';
  end if;

  if (p_start_date is null) <> (p_end_date is null) then
    raise exception 'VALIDATION_FAILED';
  end if;

  if p_start_date is not null then
    if p_end_date < p_start_date or p_start_date < v_today then
      raise exception 'VALIDATION_FAILED';
    end if;
    v_days := (p_end_date - p_start_date) + 1;
  end if;

  select id, owner_id, status, deleted_at, cancellation_policy, item_value_minor
    into v_listing
  from public.listings
  where id = p_listing_id;

  if v_listing.id is null or v_listing.status <> 'published' or v_listing.deleted_at is not null then
    raise exception 'NOT_FOUND';
  end if;

  if v_listing.owner_id = v_renter_id then
    raise exception 'FORBIDDEN';
  end if;

  if exists (
    select 1 from public.bookings
     where listing_id = p_listing_id
       and renter_id = v_renter_id
       and status in ('requested', 'booked', 'picked_up')
  ) then
    raise exception 'ACTIVE_BOOKING_EXISTS';
  end if;

  if p_start_date is not null
     and public.snd_booking_dates_taken(p_listing_id, null, p_start_date, p_end_date) then
    raise exception 'DATES_TAKEN';
  end if;

  select ll.location_id
    into v_location_id
  from public.listing_locations ll
  where ll.listing_id = p_listing_id
  limit 1;

  if v_location_id is null then
    raise exception 'VALIDATION_FAILED';
  end if;

  loop
    v_reference := 'SND' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 9));
    exit when not exists (select 1 from public.bookings where reference = v_reference);
  end loop;

  insert into public.bookings (
    reference,
    listing_id,
    renter_id,
    owner_id,
    pickup_location_id,
    start_date,
    end_date,
    days_count,
    status,
    rental_price_minor,
    cancellation_policy,
    item_value_minor
  ) values (
    v_reference,
    p_listing_id,
    v_renter_id,
    v_listing.owner_id,
    v_location_id,
    p_start_date,
    p_end_date,
    v_days,
    'requested',
    0,
    v_listing.cancellation_policy,
    coalesce(v_listing.item_value_minor, 0)
  )
  returning id into v_booking_id;

  v_preview := left(btrim(p_body), 160);

  insert into public.conversations (
    listing_id,
    renter_id,
    owner_id,
    booking_id,
    last_message_at,
    last_message_preview,
    renter_unread_count,
    owner_unread_count
  ) values (
    p_listing_id,
    v_renter_id,
    v_listing.owner_id,
    v_booking_id,
    timezone('utc', now()),
    v_preview,
    0,
    2
  )
  on conflict (listing_id, renter_id) do update set
    booking_id = excluded.booking_id,
    last_message_at = excluded.last_message_at,
    last_message_preview = excluded.last_message_preview,
    renter_unread_count = 0,
    owner_unread_count = conversations.owner_unread_count + 2
  returning id into v_conversation_id;

  insert into public.messages (conversation_id, sender_id, type, body, metadata)
  values (
    v_conversation_id,
    null,
    'system_booking_requested',
    null,
    jsonb_build_object(
      'booking_id', v_booking_id,
      'start_date', p_start_date,
      'end_date', p_end_date
    )
  );

  insert into public.messages (conversation_id, sender_id, type, body)
  values (v_conversation_id, v_renter_id, 'text', btrim(p_body));

  perform public.snd_queue_email(
    'booking_request_received',
    v_listing.owner_id,
    public.snd_booking_email_vars(v_booking_id),
    v_booking_id
  );

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'conversation_id', v_conversation_id,
    'reference', v_reference
  );
end;
$function$;
