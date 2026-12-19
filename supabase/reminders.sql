-- ARISE push reminders: run the "reminders" Edge Function every 15 minutes.
-- Run this AFTER schema.sql and after deploying the function (SETUP.md Part 3).
-- Before running, replace the two placeholders:
--   YOUR-PROJECT-REF   the id in your project URL: https://YOUR-PROJECT-REF.supabase.co
--   YOUR-CRON-SECRET   the same random value you stored with: supabase secrets set CRON_SECRET=...
-- Safe to re-run (it replaces the stored secret and the schedule).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Keep the secret in Supabase Vault instead of in the job text.
select vault.create_secret('YOUR-CRON-SECRET', 'arise_cron_secret')
  where not exists (select 1 from vault.secrets where name = 'arise_cron_secret');
select vault.update_secret(id, 'YOUR-CRON-SECRET') from vault.secrets where name = 'arise_cron_secret';

select cron.unschedule(jobid) from cron.job where jobname = 'arise-reminders';
select cron.schedule('arise-reminders', '*/15 * * * *', $job$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'arise_cron_secret')
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$job$);

-- Check it later with:
--   select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'arise-reminders') order by start_time desc limit 5;
--   select id, status_code, content from net._http_response order by created desc limit 5;
