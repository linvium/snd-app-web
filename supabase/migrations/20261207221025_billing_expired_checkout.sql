-- A checkout the owner simply walked away from was recorded as a failed
-- payment ("Sesija plaćanja je istekla." in payments, status 'failed') and the
-- order stayed 'pending' forever, although the order itself had expired at the
-- same moment as the Stripe session (both are created with the same expiry).
--
-- Now: when the order is at (or within a minute of) its expiry, the event is
-- an expiry, not a payment attempt - the order becomes 'expired' and no
-- payment row is written. A refused card before that still records the failed
-- attempt and keeps the order open for another try, as before.

create or replace function public.snd_record_billing_failure(
  p_token text,
  p_reason text default null,
  p_provider_reference text default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_order public.billing_orders;
begin
  select * into v_order
    from public.billing_orders
   where token = btrim(coalesce(p_token, ''))
   for update;

  if v_order.id is null then
    raise exception 'NOT_FOUND';
  end if;

  if v_order.expires_at <= now() + interval '1 minute' then
    update public.billing_orders
       set status = 'expired',
           provider_session_id = null,
           provider_checkout_url = null,
           last_error = left(coalesce(p_reason, 'expired'), 500)
     where id = v_order.id
       and status = 'pending';

    return jsonb_build_object('order_id', v_order.id, 'retryable', false, 'expired', true);
  end if;

  insert into public.payments (user_id, purpose, amount_minor, currency, status, provider, provider_payment_id, failure_code)
  values (
    v_order.user_id,
    case v_order.kind when 'subscription' then 'subscription' else 'listing_credits' end,
    v_order.amount_minor,
    v_order.currency,
    'failed',
    v_order.provider,
    p_provider_reference,
    left(coalesce(p_reason, 'unknown'), 255)
  );

  -- A refused card is a reason to try again: the order stays open and the
  -- session is cleared so the next attempt starts a fresh checkout.
  update public.billing_orders
     set provider_session_id = null,
         provider_checkout_url = null,
         last_error = left(coalesce(p_reason, 'unknown'), 500)
   where id = v_order.id
     and status = 'pending';

  return jsonb_build_object('order_id', v_order.id, 'retryable', v_order.status = 'pending');
end;
$function$;

-- Orders already stuck the old way.
update public.billing_orders
   set status = 'expired'
 where status = 'pending'
   and expires_at < now();
