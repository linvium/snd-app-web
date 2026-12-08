-- bookings.cancelled_by holds a role ('renter' | 'owner' | 'system'), not a user id.
-- (A no-op on a fresh database: 20261208160703 already writes 'renter'.)
do $$
declare
  d text := pg_get_functiondef('public.snd_soft_delete_account(uuid)'::regprocedure);
begin
  execute replace(d, 'cancelled_by = p_user_id', 'cancelled_by = ''renter''');
end $$;
