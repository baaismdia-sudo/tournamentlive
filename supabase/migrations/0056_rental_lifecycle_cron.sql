-- Supabase Cron manages scheduled activations, expiry and reminders.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('scorio-rental-lifecycle','* * * * *','select public.process_rental_lifecycle()');
