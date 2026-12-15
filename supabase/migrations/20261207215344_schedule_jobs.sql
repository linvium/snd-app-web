-- Nothing on this project runs on a schedule (pg_cron was never enabled), so:
--   * owner response metrics ("Stopa odgovora - računa se svake noći") are never
--     computed - the dashboard shows "—" forever;
--   * stale requests only expire when the app happens to call the lazy check.
-- Requires 20261207215342_expire_stale_requests.sql.

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;

-- Unschedule first so the migration can be re-run.
select cron.unschedule(jobid) from cron.job where jobname in ('snd-expire-stale-requests', 'snd-owner-response-metrics');

select cron.schedule(
  'snd-expire-stale-requests',
  '5 * * * *',
  $$select public.snd_expire_stale_requests();$$
);

-- 03:15 Europe/Belgrade is 02:15 UTC in winter; close enough all year.
select cron.schedule(
  'snd-owner-response-metrics',
  '15 2 * * *',
  $$select public.snd_refresh_owner_response_metrics();$$
);
