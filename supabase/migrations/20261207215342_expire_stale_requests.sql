-- Requests never expired. The FAQ promises "Zahtev ističe sam od sebe" and the
-- card counts down "Ističe za 1 dan", but nothing ever set status 'expired'
-- (there is no pg_cron on this project), so requests from August were still
-- open. Since request_guards allows one open request per renter and item, a
-- stuck request would also keep the renter from asking again.
--
-- Expiry is lazy: every place that reads or answers requests calls
-- snd_expire_stale_requests() first, so the database is correct whenever
-- anyone looks, without a scheduler. Idempotent and cheap (index-free scan of
-- the few open requests).

create or replace function public.snd_expire_stale_requests()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_row record;
  v_count integer := 0;
  v_conversation_id uuid;
begin
  for v_row in
    update public.bookings
       set status = 'expired',
           proposed_start_date = null,
           proposed_end_date = null,
           proposed_at = null
     where status = 'requested'
       and requested_at < now() - interval '24 hours'
    returning id
  loop
    v_count := v_count + 1;

    select id into v_conversation_id
      from public.conversations
     where booking_id = v_row.id
     limit 1;

    if v_conversation_id is not null then
      insert into public.messages (conversation_id, sender_id, type, body, metadata)
      values (
        v_conversation_id, null, 'system',
        'Zahtev je istekao - vlasnik nije odgovorio u roku od 24 sata.',
        jsonb_build_object('booking_id', v_row.id, 'action', 'expired')
      );

      update public.conversations
         set last_message_at = timezone('utc', now()),
             last_message_preview = 'Zahtev je istekao.',
             renter_unread_count = renter_unread_count + 1
       where id = v_conversation_id;
    end if;
  end loop;

  return v_count;
end;
$function$;

revoke execute on function public.snd_expire_stale_requests() from public, anon;
grant execute on function public.snd_expire_stale_requests() to authenticated;
