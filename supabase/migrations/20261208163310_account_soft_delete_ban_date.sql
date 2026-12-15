-- Supabase Auth (GoTrue) cannot read banned_until = 'infinity': every /user call
-- for that account failed with a 500, so the app could not tell the session was
-- dead. Ban until a real date (what the admin API's ban_duration writes too) and
-- drop the password so the account cannot be signed into under any address.
do $$
declare
  d text := pg_get_functiondef('public.snd_soft_delete_account(uuid)'::regprocedure);
begin
  if position('banned_until = ''infinity''' in d) = 0 then
    raise exception 'snd_soft_delete_account: expected banned_until = ''infinity''';
  end if;
  execute replace(
    d,
    'banned_until = ''infinity'',',
    'banned_until = ''2999-12-31 00:00:00+00'', encrypted_password = '''','
  );
end $$;

-- Accounts already deleted with the old function.
update auth.users a
   set banned_until = '2999-12-31 00:00:00+00',
       encrypted_password = '',
       updated_at = now()
  from public.users u
 where u.id = a.id
   and u.status = 'deleted';
