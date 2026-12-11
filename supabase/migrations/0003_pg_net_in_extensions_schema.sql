-- Keep pg_net out of the public schema (Supabase security advice). Its
-- functions stay in the "net" schema, so the cron job is unchanged.
drop extension if exists pg_net;
create extension pg_net schema extensions;
