-- The league clock: once a minute the "game" edge function freezes rounds
-- that have kicked off and finishes rounds that are over. The tick action is
-- public and safe to call any number of times.
create extension if not exists pg_net schema extensions;
create extension if not exists pg_cron;

select cron.schedule(
  'game-tick',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://fiwhkuzxtlgygslolshn.supabase.co/functions/v1/game',
       body := '{"action":"tick"}'::jsonb,
       headers := '{"Content-Type":"application/json"}'::jsonb,
       timeout_milliseconds := 20000
     ) $$
);
