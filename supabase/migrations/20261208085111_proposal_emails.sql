-- Emails for the date-proposal round trip, which until now only posted a chat
-- message:
--   owner proposes other dates     -> renter: booking_dates_proposed
--   renter accepts the proposal    -> owner:  booking_proposal_accepted (termin rezervisan)
--   renter declines the proposal   -> owner:  booking_proposal_declined (zahtev ostaje)

insert into public.email_templates (key, name, description, subject, html_body, variables)
values
(
  'booking_dates_proposed',
  'Vlasnik predlaže druge datume',
  'Zakupcu, kada vlasnik umesto prihvatanja predloži druge datume.',
  '{{owner_name}} predlaže druge datume za {{listing_title}}',
  '<p>Zdravo {{renter_name}},</p><p><strong>{{owner_name}}</strong> ne može za datume koje si tražio/la, ali predlaže druge datume za <strong>{{listing_title}}</strong>.</p><p>Predloženi termin: <strong>{{proposed_range}}</strong><br />Tvoj zahtev: {{date_range}}<br />Broj zahteva: {{booking_reference}}</p><p>Ako ti odgovaraju, prihvati ih i termin je rezervisan.</p><p><a href="{{thread_url}}">Pogledaj predlog</a></p>',
  '["renter_name","owner_name","listing_title","proposed_range","date_range","booking_reference","thread_url","app_url"]'::jsonb
),
(
  'booking_proposal_accepted',
  'Zakupac prihvatio predložene datume',
  'Vlasniku, kada zakupac prihvati datume koje je vlasnik predložio. Time je termin rezervisan.',
  'Rezervisano: {{listing_title}} ({{date_range}})',
  '<p>Zdravo {{owner_name}},</p><p><strong>{{renter_name}}</strong> je prihvatio/la datume koje si predložio/la za <strong>{{listing_title}}</strong>. Termin je rezervisan.</p><p>Termin: {{date_range}}<br />Cena najma: {{rental_amount}}<br />Broj rezervacije: {{booking_reference}}</p><p><a href="{{thread_url}}">Otvori rezervaciju</a></p>',
  '["owner_name","renter_name","listing_title","date_range","rental_amount","booking_reference","thread_url","app_url"]'::jsonb
),
(
  'booking_proposal_declined',
  'Zakupac odbio predložene datume',
  'Vlasniku, kada zakupac odbije predložene datume. Zahtev ostaje otvoren za prvobitne datume.',
  'Predlog datuma za {{listing_title}} nije prihvaćen',
  '<p>Zdravo {{owner_name}},</p><p><strong>{{renter_name}}</strong> nije prihvatio/la predložene datume ({{proposed_range}}) za <strong>{{listing_title}}</strong>.</p><p>Zahtev ostaje otvoren za prvobitne datume: {{date_range}}</p><p>Možeš da ga prihvatiš, odbiješ ili predložiš druge datume.</p><p><a href="{{thread_url}}">Otvori zahtev</a></p>',
  '["owner_name","renter_name","listing_title","proposed_range","date_range","thread_url","app_url"]'::jsonb
)
on conflict (key) do update
set name = excluded.name,
    description = excluded.description,
    subject = excluded.subject,
    html_body = excluded.html_body,
    variables = excluded.variables,
    is_active = true,
    updated_at = now();

-- Owner answers a request: unchanged except that a proposal now emails the renter.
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

  v_vars := public.snd_booking_email_vars(p_booking_id);

  if p_action in ('accept', 'decline') then
    perform public.snd_queue_email(
      case when p_action = 'accept' then 'booking_accepted' else 'booking_declined' end,
      v_booking.renter_id,
      v_vars,
      p_booking_id
    );
  else
    perform public.snd_queue_email(
      'booking_dates_proposed',
      v_booking.renter_id,
      v_vars || jsonb_build_object(
        'proposed_range',
        to_char(p_start_date, 'DD.MM.YYYY.') || ' - ' || to_char(p_end_date, 'DD.MM.YYYY.')
      ),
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

-- Renter answers the owner's proposal: unchanged except that the owner is emailed.
create or replace function public.snd_respond_to_date_proposal(p_booking_id uuid, p_action text)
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
  v_proposed_range text;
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

  v_proposed_range := to_char(v_booking.proposed_start_date, 'DD.MM.YYYY.') || ' - '
                   || to_char(v_booking.proposed_end_date, 'DD.MM.YYYY.');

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

  perform public.snd_queue_email(
    case when p_action = 'accept' then 'booking_proposal_accepted' else 'booking_proposal_declined' end,
    v_booking.owner_id,
    public.snd_booking_email_vars(p_booking_id) || jsonb_build_object('proposed_range', v_proposed_range),
    p_booking_id
  );

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'status', v_next_status,
    'conversation_id', v_conversation.id
  );
end;
$function$;
