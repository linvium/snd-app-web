-- Per-user rate limits, enforced in the database.
--
-- Every write that matters already lands in one of these tables, through an
-- RPC or a direct insert. A BEFORE INSERT trigger counts what the same user
-- wrote recently and refuses past the limit with "RATE_LIMITED:<what>", which
-- the API maps to 429 and a message in Serbian. No extra service, nothing to
-- pay for, and it holds whether the write comes from the app or straight at
-- the REST API with the anon key.
--
-- Only signed-in users are limited (auth.uid() set). The service role, the
-- webhooks and the scheduled jobs write without a user and are never counted.
-- Sign-in, sign-up, SMS codes and password reset are limited by Supabase Auth.
--
--   text messages      20 a minute, 300 a day
--   rental requests    10 a day
--   review reports     10 a day
--   new listings       20 a day (drafts; editing is not limited - autosave)

create index if not exists idx_messages_sender_created
  on public.messages (sender_id, created_at);
create index if not exists idx_bookings_renter_created
  on public.bookings (renter_id, created_at);
create index if not exists idx_review_reports_reporter_created
  on public.review_reports (reporter_id, created_at);
create index if not exists idx_listings_owner_created
  on public.listings (owner_id, created_at);

create or replace function public.snd_rate_limit_messages()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or new.type <> 'text' or new.sender_id is distinct from auth.uid() then
    return new;
  end if;

  if (select count(*) from public.messages
       where sender_id = new.sender_id and type = 'text'
         and created_at > now() - interval '1 minute') >= 20
  or (select count(*) from public.messages
       where sender_id = new.sender_id and type = 'text'
         and created_at > now() - interval '1 day') >= 300 then
    raise exception 'RATE_LIMITED:messages';
  end if;

  return new;
end;
$function$;

create or replace function public.snd_rate_limit_bookings()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or new.renter_id is distinct from auth.uid() then
    return new;
  end if;

  if (select count(*) from public.bookings
       where renter_id = new.renter_id
         and created_at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED:requests';
  end if;

  return new;
end;
$function$;

create or replace function public.snd_rate_limit_review_reports()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or new.reporter_id is distinct from auth.uid() then
    return new;
  end if;

  if (select count(*) from public.review_reports
       where reporter_id = new.reporter_id
         and created_at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED:reports';
  end if;

  return new;
end;
$function$;

create or replace function public.snd_rate_limit_listings()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or new.owner_id is distinct from auth.uid() then
    return new;
  end if;

  if (select count(*) from public.listings
       where owner_id = new.owner_id
         and created_at > now() - interval '1 day') >= 20 then
    raise exception 'RATE_LIMITED:listings';
  end if;

  return new;
end;
$function$;

-- Trigger functions are not callable over REST.
revoke execute on function public.snd_rate_limit_messages() from public, anon, authenticated;
revoke execute on function public.snd_rate_limit_bookings() from public, anon, authenticated;
revoke execute on function public.snd_rate_limit_review_reports() from public, anon, authenticated;
revoke execute on function public.snd_rate_limit_listings() from public, anon, authenticated;

drop trigger if exists trg_messages_rate_limit on public.messages;
create trigger trg_messages_rate_limit before insert on public.messages
  for each row execute function public.snd_rate_limit_messages();

drop trigger if exists trg_bookings_rate_limit on public.bookings;
create trigger trg_bookings_rate_limit before insert on public.bookings
  for each row execute function public.snd_rate_limit_bookings();

drop trigger if exists trg_review_reports_rate_limit on public.review_reports;
create trigger trg_review_reports_rate_limit before insert on public.review_reports
  for each row execute function public.snd_rate_limit_review_reports();

drop trigger if exists trg_listings_rate_limit on public.listings;
create trigger trg_listings_rate_limit before insert on public.listings
  for each row execute function public.snd_rate_limit_listings();
