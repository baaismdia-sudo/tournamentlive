-- Preserve all historical events; count related network failures as incidents separately.
create or replace function public.monitoring_summary()
returns table(errors bigint,warnings bigint,logs bigint,network_errors bigint,network_incidents bigint,server_errors bigint,auth_denials bigint)
language sql stable security invoker set search_path=public,pg_temp as $$
 with recent as (select * from public.monitoring_events where created_at>=now()-interval '24 hours' and public.is_super_admin()),
 net as (select created_at,lag(created_at) over(partition by user_id,session_id order by created_at,id) as previous from recent where event='http.supabase.network_error' and level='error')
 select count(*) filter(where level='error' and event not like 'monitoring.%'),
 count(*) filter(where level='warn' and event not like 'monitoring.%'),count(*),
 count(*) filter(where level='error' and event='http.supabase.network_error'),
 (select count(*) from net where previous is null or created_at-previous>interval '60 seconds'),
 count(*) filter(where level='error' and event='http.supabase.server_error'),
 count(*) filter(where http_status in (401,403))
 from recent;
$$;
revoke all on function public.monitoring_summary() from public,anon;
grant execute on function public.monitoring_summary() to authenticated;

-- Clients can write only the existing self-owned activity types, not admin audit events.
create policy activity_logs_self_bookkeeping on public.activity_logs for insert to authenticated
with check (profile_id=(select auth.uid()) and action in ('login','logout','support_request_submitted','rental_enquiry_submitted')
 and entity_id is null and ip_address is null and (entity_type is null or (action='rental_enquiry_submitted' and entity_type='rental_enquiries'))
 and created_at between now()-interval '5 minutes' and now()+interval '1 minute'
 and jsonb_typeof(metadata)='object' and length(metadata::text)<=256
 and ((action='login' and metadata - array['browser','os','device'] = '{}'::jsonb
   and metadata->>'browser' in ('Edge','Chrome','Firefox','Safari','Unknown browser')
   and metadata->>'os' in ('Windows','macOS','Android','iOS','Linux','Unknown OS')
   and metadata->>'device' in ('Mobile','Tablet','Desktop'))
  or (action<>'login' and metadata='{}'::jsonb)));

-- Atomic visibility check: organizer previews/private/paused sites are not page views.
create or replace function public.record_public_page_view(p_tournament_id uuid,p_path text,p_session_id text,p_device text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if not public.is_publicly_visible_tournament(p_tournament_id) then return false; end if;
 insert into public.page_views(tournament_id,path,session_id,device) values(p_tournament_id,p_path,p_session_id,p_device);
 return true;
end $$;
revoke all on function public.record_public_page_view(uuid,text,text,text) from public;
grant execute on function public.record_public_page_view(uuid,text,text,text) to anon,authenticated;
