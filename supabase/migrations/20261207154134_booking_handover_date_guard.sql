-- A booking for 9-11 Dec was marked picked up, returned and rated on 7 Dec:
-- nothing tied the lifecycle to the agreed term. Handover may now be marked
-- from the day before the start date (an evening pickup), not earlier.
-- Returning early stays allowed once the item is out.

create or replace function public.snd_mark_booking_picked_up(p_booking_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_booking record;
  v_conversation record;
  v_vars jsonb;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select id, owner_id, renter_id, status, start_date into v_booking
    from public.bookings where id = p_booking_id for update;

  if v_booking.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if v_booking.owner_id <> v_user_id then
    raise exception 'FORBIDDEN';
  end if;

  if v_booking.status <> 'booked' then
    raise exception 'CONFLICT';
  end if;

  if v_booking.start_date is not null and v_today < v_booking.start_date - 1 then
    raise exception 'TOO_EARLY';
  end if;

  update public.bookings
     set status = 'picked_up',
         picked_up_at = now()
   where id = p_booking_id
     and status = 'booked';

  if not found then
    raise exception 'CONFLICT';
  end if;

  select id into v_conversation from public.conversations
   where booking_id = p_booking_id
   order by last_message_at desc nulls last limit 1;

  if v_conversation.id is not null then
    insert into public.messages (conversation_id, sender_id, type, body, metadata)
    values (
      v_conversation.id, null, 'booking_picked_up',
      'Predmet je preuzet.',
      jsonb_build_object('booking_id', p_booking_id)
    );

    update public.conversations
       set last_message_at = timezone('utc', now()),
           last_message_preview = 'Predmet je preuzet.',
           renter_unread_count = renter_unread_count + 1
     where id = v_conversation.id;
  end if;

  v_vars := public.snd_booking_email_vars(p_booking_id);
  perform public.snd_queue_email('booking_picked_up', v_booking.renter_id, v_vars, p_booking_id);

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'status', 'picked_up',
    'conversation_id', v_conversation.id
  );
end;
$function$;

create or replace function public.snd_mark_booking_returned(p_booking_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_booking record;
  v_conversation record;
  v_vars jsonb;
  v_today date := (timezone('Europe/Belgrade', now()))::date;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select id, owner_id, renter_id, status, start_date into v_booking
    from public.bookings where id = p_booking_id for update;

  if v_booking.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if v_booking.owner_id <> v_user_id then
    raise exception 'FORBIDDEN';
  end if;

  if v_booking.status not in ('booked', 'picked_up') then
    raise exception 'CONFLICT';
  end if;

  -- Straight from 'booked' skips the pickup step, so the same date rule applies.
  if v_booking.status = 'booked'
     and v_booking.start_date is not null
     and v_today < v_booking.start_date - 1 then
    raise exception 'TOO_EARLY';
  end if;

  update public.bookings
     set status = 'returned',
         returned_at = now(),
         completed_at = now(),
         picked_up_at = coalesce(picked_up_at, now())
   where id = p_booking_id
     and status in ('booked', 'picked_up');

  if not found then
    raise exception 'CONFLICT';
  end if;

  select id into v_conversation from public.conversations
   where booking_id = p_booking_id
   order by last_message_at desc nulls last limit 1;

  if v_conversation.id is not null then
    insert into public.messages (conversation_id, sender_id, type, body, metadata)
    values (
      v_conversation.id, null, 'booking_returned',
      'Predmet je vraćen. Iznajmljivanje je završeno - ostavite ocene.',
      jsonb_build_object('booking_id', p_booking_id)
    );

    update public.conversations
       set last_message_at = timezone('utc', now()),
           last_message_preview = 'Predmet je vraćen. Ostavite ocene.',
           renter_unread_count = renter_unread_count + 1,
           owner_unread_count = owner_unread_count + 1
     where id = v_conversation.id;
  end if;

  v_vars := public.snd_booking_email_vars(p_booking_id);

  perform public.snd_queue_email(
    'booking_returned_review_request',
    v_booking.renter_id,
    v_vars || jsonb_build_object(
      'recipient_name', v_vars ->> 'renter_name',
      'other_party_name', v_vars ->> 'owner_name'
    ),
    p_booking_id
  );
  perform public.snd_queue_email(
    'booking_returned_review_request',
    v_booking.owner_id,
    v_vars || jsonb_build_object(
      'recipient_name', v_vars ->> 'owner_name',
      'other_party_name', v_vars ->> 'renter_name'
    ),
    p_booking_id
  );

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'status', 'returned',
    'conversation_id', v_conversation.id
  );
end;
$function$;
