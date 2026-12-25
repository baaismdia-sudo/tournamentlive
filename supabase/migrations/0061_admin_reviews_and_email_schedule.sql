grant insert (submitted_by) on public.marketing_reviews to authenticated;
create policy marketing_reviews_admin_insert on public.marketing_reviews for insert to authenticated with check (public.is_super_admin() and submitted_by is null and status='pending');
create extension if not exists pg_net with schema extensions;
select cron.schedule('scorio-organizer-email-dispatch','*/5 * * * *',$job$
 select net.http_post(
 url:='https://gztxdrsyyuduvzulvomj.supabase.co/functions/v1/dispatch-organizer-emails',
 headers:=jsonb_build_object('Content-Type','application/json','x-scorio-dispatch-secret',s.decrypted_secret),
 body:='{}'::jsonb,
 timeout_milliseconds:=10000)
 from vault.decrypted_secrets s
 where s.name='scorio_email_dispatch_secret' and length(s.decrypted_secret)>=32
 and exists(select 1 from public.system_settings where key='organizer_email_enabled' and value='true'::jsonb)
 limit 1;
$job$);
