-- Account deletion chosen by the user (decision 8.12.2026): a soft delete.
-- The account stops existing for the person (no sign-in, not shown to others,
-- no mail), while its rows stay in the database as a trace. Email gets a
-- prefix and the phone is released, so the same address/number can sign up
-- again later. Original identifiers are kept in users.deleted_identity.

alter table public.users
  add column if not exists deleted_identity jsonb;

comment on column public.users.deleted_identity is
  'Original email/phone of a soft-deleted account (users.status = deleted).';

-- What the deletion screen shows before the user confirms.
create or replace function public.snd_account_deletion_preview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_active int;
  v_pending int;
  v_listings int;
  v_credits int;
  v_sub record;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select count(*) into v_active
  from public.bookings
  where (renter_id = v_uid or owner_id = v_uid)
    and status in ('booked', 'picked_up');

  select count(*) into v_pending
  from public.bookings
  where (renter_id = v_uid or owner_id = v_uid)
    and status = 'requested';

  select count(*) into v_listings
  from public.listings
  where owner_id = v_uid and deleted_at is null and status <> 'deleted';

  select coalesce(sum(delta), 0) into v_credits
  from public.listing_credit_transactions
  where user_id = v_uid;

  select plan_key, current_period_end into v_sub
  from public.user_subscriptions
  where user_id = v_uid and status = 'active'
  order by current_period_end desc
  limit 1;

  return jsonb_build_object(
    'active_bookings', v_active,
    'pending_requests', v_pending,
    'listings', v_listings,
    'credits', greatest(v_credits, 0),
    'subscription_plan', v_sub.plan_key,
    'subscription_period_end', v_sub.current_period_end,
    'can_delete', v_active = 0
  );
end;
$$;

revoke all on function public.snd_account_deletion_preview() from public, anon;
grant execute on function public.snd_account_deletion_preview() to authenticated;

-- The deletion itself. Called only by the account-delete edge function (service
-- role) after the payment provider has stopped any subscription.
create or replace function public.snd_soft_delete_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user record;
  v_stamp text := to_char(timezone('utc', now()), 'YYYYMMDDHH24MISS');
  v_new_email text;
  v_requests int;
  v_listings int;
begin
  select id, email, phone, status into v_user
  from public.users
  where id = p_user_id
  for update;

  if v_user.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if v_user.status = 'deleted' then
    return jsonb_build_object('status', 'already_deleted');
  end if;

  if exists (
    select 1 from public.bookings
    where (renter_id = p_user_id or owner_id = p_user_id)
      and status in ('booked', 'picked_up')
  ) then
    raise exception 'ACTIVE_BOOKINGS';
  end if;

  -- Open requests close: the renter withdraws, the owner declines.
  update public.bookings
     set status = 'cancelled_by_renter', cancelled_at = now(), cancelled_by = 'renter',
         proposed_start_date = null, proposed_end_date = null, proposed_at = null
   where renter_id = p_user_id and status = 'requested';
  get diagnostics v_requests = row_count;

  update public.bookings
     set status = 'declined', declined_at = now(),
         proposed_start_date = null, proposed_end_date = null, proposed_at = null
   where owner_id = p_user_id and status = 'requested';

  -- Listings disappear from search and their pages.
  update public.listings
     set status = 'deleted', deleted_at = coalesce(deleted_at, now())
   where owner_id = p_user_id and status <> 'deleted';
  get diagnostics v_listings = row_count;

  -- Subscription row (the provider was already told by the edge function).
  update public.user_subscriptions
     set status = 'cancelled', cancel_at_period_end = false, cancelled_at = now()
   where user_id = p_user_id and status = 'active';

  -- Never mail a deleted account again.
  update public.email_messages
     set status = 'cancelled', last_error = 'account deleted'
   where to_user_id = p_user_id and status = 'queued';

  v_new_email := case
    when v_user.email is not null and btrim(v_user.email) <> ''
      then 'deleted+' || v_stamp || '+' || lower(v_user.email)
    else 'deleted+' || v_stamp || '+' || left(p_user_id::text, 8) || '@deleted.stvarnadan.rs'
  end;

  update public.users
     set status = 'deleted',
         deleted_at = now(),
         deleted_identity = jsonb_build_object('email', v_user.email, 'phone', v_user.phone, 'deleted_at', now()),
         email = v_new_email,
         updated_at = now()
   where id = p_user_id;

  -- Auth: new address (confirmed, so no mail goes out), phone released, banned,
  -- every session revoked. The update trigger mirrors email/phone to public.users.
  update auth.users
     set email = v_new_email,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         phone = null,
         phone_confirmed_at = null,
         phone_change = '',
         email_change = '',
         banned_until = 'infinity',
         updated_at = now()
   where id = p_user_id;

  delete from auth.identities where user_id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  delete from auth.refresh_tokens where user_id = p_user_id::text;

  return jsonb_build_object(
    'status', 'deleted',
    'closed_requests', v_requests,
    'deleted_listings', v_listings
  );
end;
$$;

revoke all on function public.snd_soft_delete_account(uuid) from public, anon, authenticated;
grant execute on function public.snd_soft_delete_account(uuid) to service_role;

-- Other people see a deleted account as "Bivši korisnik" in their conversations.
create or replace function public.snd_conversation_parties(p_user_ids uuid[])
returns table(user_id uuid, display_name text, first_name text, last_name text, avatar_url text, email text)
language sql
stable
security definer
set search_path = public
as $$
  select
    u.id,
    case when u.status = 'deleted' then 'Bivši korisnik' else p.display_name end,
    case when u.status = 'deleted' then null else p.first_name end,
    case when u.status = 'deleted' then null else p.last_name end,
    case when u.status = 'deleted' then null else p.avatar_url end,
    case when u.status = 'deleted' then null else u.email end
  from public.users u
  left join public.user_profiles p on p.user_id = u.id
  where u.id = any (p_user_ids)
    and exists (
      select 1
      from public.conversations c
      where (c.renter_id = auth.uid() and c.owner_id = u.id)
         or (c.owner_id = auth.uid() and c.renter_id = u.id)
    );
$$;

-- No mail is queued for a deleted account.
create or replace function public.snd_queue_email(
  p_template_key text,
  p_to_user_id uuid,
  p_variables jsonb default '{}'::jsonb,
  p_booking_id uuid default null::uuid,
  p_to_email text default null::text
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_email text := p_to_email;
  v_id uuid;
begin
  if not exists (
    select 1 from public.email_templates
    where key = p_template_key and is_active = true
  ) then
    raise warning 'snd_queue_email: template % is missing or inactive', p_template_key;
    return null;
  end if;

  if p_to_user_id is not null and exists (
    select 1 from public.users where id = p_to_user_id and status = 'deleted'
  ) then
    return null;
  end if;

  if v_email is null and p_to_user_id is not null then
    select email into v_email from public.users where id = p_to_user_id;
  end if;

  if v_email is null or btrim(v_email) = '' then
    raise warning 'snd_queue_email: no address for user %', p_to_user_id;
    return null;
  end if;

  insert into public.email_messages (template_key, to_email, to_user_id, booking_id, variables)
  values (p_template_key, btrim(v_email), p_to_user_id, p_booking_id, coalesce(p_variables, '{}'::jsonb))
  returning id into v_id;

  return v_id;
end;
$function$;
