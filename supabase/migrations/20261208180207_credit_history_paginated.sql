-- Credit history, one page at a time (8.12.2026). The billing page shows the
-- newest five and lets the owner page back, instead of loading everything.
create or replace function public.snd_credit_history(p_page integer default 1, p_page_size integer default 5)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_user_id uuid := auth.uid();
  v_size integer := least(greatest(coalesce(p_page_size, 5), 1), 50);
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_total integer;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  select count(*) into v_total
  from public.listing_credit_transactions
  where user_id = v_user_id;

  return jsonb_build_object(
    'page', v_page,
    'page_size', v_size,
    'total', v_total,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'delta', t.delta,
          'reason', t.reason,
          'listing_title', t.listing_title,
          'created_at', t.created_at
        ) order by t.created_at desc, t.id desc
      )
      from (
        select tx.id, tx.delta, tx.reason, tx.created_at, l.title as listing_title
        from public.listing_credit_transactions tx
        left join public.listings l on l.id = tx.listing_id
        where tx.user_id = v_user_id
        order by tx.created_at desc, tx.id desc
        limit v_size
        offset (v_page - 1) * v_size
      ) t
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.snd_credit_history(integer, integer) from public, anon;
grant execute on function public.snd_credit_history(integer, integer) to authenticated;
