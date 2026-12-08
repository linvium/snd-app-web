-- Retries the email outbox on a schedule. The app drains it right after each
-- mutation; this catches anything a failed provider call left queued.
-- send-email takes no input that matters (the queue is its only input), so the
-- public anon key is enough to pass the gateway's JWT check.
create extension if not exists pg_net with schema extensions;

create or replace function public.snd_drain_email_queue()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not exists (
    select 1 from public.email_messages
    where status = 'queued' and scheduled_at <= now()
  ) then
    return;
  end if;

  perform net.http_post(
    url := 'https://xdthlucvjobsfcknypwe.supabase.co/functions/v1/send-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhkdGhsdWN2am9ic2Zja255cHdlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1MzEyODYsImV4cCI6MjEwMjEwNzI4Nn0.eZvxvt01vFMwBHhCWld_eHCpiBSZ6JgmlUJb2A6_2uk'
    ),
    body := jsonb_build_object('limit', 50),
    timeout_milliseconds := 30000
  );
end;
$$;

revoke all on function public.snd_drain_email_queue() from public, anon, authenticated;

select cron.unschedule('snd-drain-email-queue')
where exists (select 1 from cron.job where jobname = 'snd-drain-email-queue');

select cron.schedule('snd-drain-email-queue', '*/5 * * * *', 'select public.snd_drain_email_queue();');
