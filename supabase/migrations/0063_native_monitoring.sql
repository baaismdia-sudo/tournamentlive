-- Native monitoring: bounded, structured telemetry, not client-supplied error messages.
create table public.monitoring_events (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 user_id uuid default auth.uid(),
 level text not null check (level in ('info','warn','error')),
 event text not null check (length(event)<=100 and event ~ '^(auth|account|admin|scoring|rental|staff|offline|http|ui|monitoring|newsletter|contact|thirdparty)\.[a-z0-9_.]+$'),
 session_id text not null check (session_id ~ '^ses_[a-f0-9]{10}$'),
 request_id text not null check (request_id ~ '^req_[a-f0-9]{8}$'),
 route text not null check (route in ('home','admin','dashboard','scorekeeper','commentator','account','tournament','live','auth','other')),
 http_status integer check (http_status between 100 and 599),
 duration_ms integer check (duration_ms between 0 and 3600000)
);
create index monitoring_events_created_idx on public.monitoring_events(created_at desc);
create index monitoring_events_user_time_idx on public.monitoring_events(user_id,created_at desc);
alter table public.monitoring_events enable row level security;
revoke all on public.monitoring_events from public,anon,authenticated;
grant select on public.monitoring_events to authenticated;
grant insert (level,event,session_id,request_id,route,http_status,duration_ms) on public.monitoring_events to anon,authenticated;
create policy monitoring_admin_read on public.monitoring_events for select to authenticated using (public.is_super_admin());
create policy monitoring_authenticated_write on public.monitoring_events for insert to authenticated with check (user_id=auth.uid());
create policy monitoring_anonymous_write on public.monitoring_events for insert to anon with check (
 user_id is null and event in ('auth.login.failed','auth.signup.failed','ui.render_crash','ui.uncaught_error','ui.unhandled_rejection','http.supabase.server_error','http.supabase.network_error')
);
create schema if not exists scorio_monitor_private;
revoke all on schema scorio_monitor_private from public,anon,authenticated;
create function scorio_monitor_private.limit_events() returns trigger language plpgsql security definer set search_path='' as $$
declare recent integer;
begin
 -- Serialize per principal, cap unauthenticated traffic globally, and cap authenticated traffic per user.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('scorio_monitor:'||coalesce(new.user_id::text,'anon'),0));
 select count(*) into recent from public.monitoring_events where user_id is not distinct from new.user_id and created_at > now()-interval '1 hour';
 if recent >= (case when new.user_id is null then 300 else 200 end) then
   raise exception 'Monitoring event rate limit reached' using errcode='P0001';
 end if;
 return new;
end;
$$;
revoke all on function scorio_monitor_private.limit_events() from public,anon,authenticated;
create trigger monitor_rate_limit before insert on public.monitoring_events for each row execute function scorio_monitor_private.limit_events();
select cron.schedule('scorio-monitoring-retention','23 3 * * *', $job$delete from public.monitoring_events where created_at<now()-interval '14 days'$job$);
