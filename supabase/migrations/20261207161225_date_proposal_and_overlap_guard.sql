-- 1) "Predloži druge datume" used to overwrite the request's dates on the spot:
--    the renter's card silently changed, the renter had no say, and the owner
--    then accepted their own proposal. A proposal is now stored next to the
--    request; the renter accepts it (the term is booked) or turns it down
--    (the original request stands and the owner answers it as before).
--
-- 2) Accepting never checked the calendar. blocked_dates is filled with
--    "on conflict do nothing", so two overlapping requests could both be
--    accepted and the item was double-booked without any error. Accepting a
--    request or a proposal now fails with DATES_TAKEN when any day of the term
--    is already blocked by another booking or by the owner.

alter table public.bookings
  add column if not exists proposed_start_date date,
  add column if not exists proposed_end_date date,
  add column if not exists proposed_at timestamptz;

alter table public.bookings drop constraint if exists bookings_proposed_dates_check;
alter table public.bookings
  add constraint bookings_proposed_dates_check check (
    (proposed_start_date is null) = (proposed_end_date is null)
    and (proposed_end_date is null or proposed_end_date >= proposed_start_date)
  );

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
       and (b.booking_id is null or b.booking_id <> p_booking_id)
  );
$function$;

revoke execute on function public.snd_booking_dates_taken(uuid, uuid, date, date) from public, anon, authenticated;

create or replace function public.snd_respond_to_rental_request(
  p_booking_id uuid,
  p_action text,
  p_start_date date default null,
  p_end_date date default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_booking record;
  v_conversation record;
  v_next_status public.booking_status;
  v_message_type text;
  v_preview varchar(160);
  v_body text;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
  v_metadata jsonb;
  v_vars jsonb;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_action is null or p_action not in ('accept', 'decline', 'propose') then
    raise exception 'VALIDATION_FAILED';
  end if;

  select id, owner_id, renter_id, status, listing_id, start_date, end_date
    into v_booking
    from public.bookings
   where id = p_booking_id
   for update;

  if v_booking.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if v_booking.owner_id <> v_user_id then
    raise exception 'FORBIDDEN';
  end if;

  if v_booking.status <> 'requested' then
    raise exception 'CONFLICT';
  end if;

  select id, renter_id, owner_id
    into v_conversation
    from public.conversations
   where booking_id = p_booking_id
   order by last_message_at desc nulls last
   limit 1;

  if v_conversation.id is null then
    raise exception 'NOT_FOUND';
  end if;

  v_metadata := jsonb_build_object('booking_id', p_booking_id, 'action', p_action);

  if p_action = 'propose' then
    if p_start_date is null or p_end_date is null or p_end_date < p_start_date or p_start_date < v_today then
      raise exception 'VALIDATION_FAILED';
    end if;

    if public.snd_booking_dates_taken(v_booking.listing_id, p_booking_id, p_start_date, p_end_date) then
      raise exception 'DATES_TAKEN';
    end if;

    update public.bookings
       set proposed_start_date = p_start_date,
           proposed_end_date = p_end_date,
           proposed_at = now()
     where id = p_booking_id
       and status = 'requested';

    if not found then
      raise exception 'CONFLICT';
    end if;

    v_next_status := 'requested';
    v_message_type := 'system';
    v_preview := 'Predloženi su drugi datumi.';
    v_body := 'Predlažem druge datume: ' || to_char(p_start_date, 'DD.MM.YYYY.') || ' - ' || to_char(p_end_date, 'DD.MM.YYYY.');
    v_metadata := v_metadata || jsonb_build_object('start_date', p_start_date, 'end_date', p_end_date);

  elsif p_action = 'accept' then
    -- No agreed term, nothing to reserve: the owner proposes dates first.
    if v_booking.start_date is null or v_booking.end_date is null then
      raise exception 'VALIDATION_FAILED';
    end if;

    if public.snd_booking_dates_taken(v_booking.listing_id, p_booking_id, v_booking.start_date, v_booking.end_date) then
      raise exception 'DATES_TAKEN';
    end if;

    v_next_status := 'booked';
    v_message_type := 'booking_accepted';
    v_preview := 'Zahtev je prihvaćen. Termin je rezervisan.';
    v_body := 'Zahtev je prihvaćen. Termin je rezervisan.';

    update public.bookings
       set status = 'booked',
           accepted_at = now(),
           booked_at = now(),
           proposed_start_date = null,
           proposed_end_date = null,
           proposed_at = null
     where id = p_booking_id
       and status = 'requested';

    if not found then
      raise exception 'CONFLICT';
    end if;

  else
    v_next_status := 'declined';
    v_message_type := 'booking_declined';
    v_preview := 'Zahtev je odbijen.';
    v_body := 'Zahtev je odbijen.';

    update public.bookings
       set status = v_next_status,
           declined_at = now(),
           proposed_start_date = null,
           proposed_end_date = null,
           proposed_at = null
     where id = p_booking_id
       and status = 'requested';

    if not found then
      raise exception 'CONFLICT';
    end if;
  end if;

  insert into public.messages (conversation_id, sender_id, type, body, metadata)
  values (v_conversation.id, v_user_id, v_message_type, v_body, v_metadata);

  update public.conversations
     set last_message_at = timezone('utc', now()),
         last_message_preview = v_preview,
         renter_unread_count = renter_unread_count + 1,
         owner_unread_count = 0
   where id = v_conversation.id;

  if p_action in ('accept', 'decline') then
    v_vars := public.snd_booking_email_vars(p_booking_id);
    perform public.snd_queue_email(
      case when p_action = 'accept' then 'booking_accepted' else 'booking_declined' end,
      v_booking.renter_id,
      v_vars,
      p_booking_id
    );
  end if;

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'status', v_next_status,
    'conversation_id', v_conversation.id
  );
end;
$function$;

-- The renter answers the owner's proposal.
create or replace function public.snd_respond_to_date_proposal(
  p_booking_id uuid,
  p_action text
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_booking record;
  v_conversation record;
  v_next_status public.booking_status;
  v_message_type text;
  v_body text;
  v_preview varchar(160);
  v_metadata jsonb;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  if p_action is null or p_action not in ('accept', 'decline') then
    raise exception 'VALIDATION_FAILED';
  end if;

  select id, owner_id, renter_id, status, listing_id, proposed_start_date, proposed_end_date
    into v_booking
    from public.bookings
   where id = p_booking_id
   for update;

  if v_booking.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if v_booking.renter_id <> v_user_id then
    raise exception 'FORBIDDEN';
  end if;

  if v_booking.status <> 'requested' or v_booking.proposed_start_date is null then
    raise exception 'CONFLICT';
  end if;

  select id into v_conversation
    from public.conversations
   where booking_id = p_booking_id
   order by last_message_at desc nulls last
   limit 1;

  if v_conversation.id is null then
    raise exception 'NOT_FOUND';
  end if;

  v_metadata := jsonb_build_object(
    'booking_id', p_booking_id,
    'action', 'proposal_' || p_action,
    'start_date', v_booking.proposed_start_date,
    'end_date', v_booking.proposed_end_date
  );

  if p_action = 'accept' then
    if v_booking.proposed_start_date < v_today then
      raise exception 'VALIDATION_FAILED';
    end if;

    if public.snd_booking_dates_taken(
      v_booking.listing_id, p_booking_id, v_booking.proposed_start_date, v_booking.proposed_end_date
    ) then
      raise exception 'DATES_TAKEN';
    end if;

    update public.bookings
       set start_date = proposed_start_date,
           end_date = proposed_end_date,
           proposed_start_date = null,
           proposed_end_date = null,
           proposed_at = null,
           status = 'booked',
           accepted_at = now(),
           booked_at = now()
     where id = p_booking_id
       and status = 'requested';

    if not found then
      raise exception 'CONFLICT';
    end if;

    v_next_status := 'booked';
    v_message_type := 'booking_accepted';
    v_body := 'Predloženi datumi su prihvaćeni. Termin je rezervisan.';
    v_preview := 'Predlog prihvaćen. Termin je rezervisan.';
  else
    update public.bookings
       set proposed_start_date = null,
           proposed_end_date = null,
           proposed_at = null
     where id = p_booking_id
       and status = 'requested';

    if not found then
      raise exception 'CONFLICT';
    end if;

    v_next_status := 'requested';
    v_message_type := 'system';
    v_body := 'Predloženi datumi ne odgovaraju. Zahtev ostaje za prvobitne datume.';
    v_preview := 'Predlog datuma nije prihvaćen.';
  end if;

  insert into public.messages (conversation_id, sender_id, type, body, metadata)
  values (v_conversation.id, v_user_id, v_message_type, v_body, v_metadata);

  update public.conversations
     set last_message_at = timezone('utc', now()),
         last_message_preview = v_preview,
         owner_unread_count = owner_unread_count + 1,
         renter_unread_count = 0
   where id = v_conversation.id;

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'status', v_next_status,
    'conversation_id', v_conversation.id
  );
end;
$function$;

revoke execute on function public.snd_respond_to_date_proposal(uuid, text) from public, anon;
grant execute on function public.snd_respond_to_date_proposal(uuid, text) to authenticated;
