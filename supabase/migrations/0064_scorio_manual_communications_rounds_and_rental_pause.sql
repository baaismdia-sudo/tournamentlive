-- Stop automatic organizer email; retain historical outbox records.
update public.system_settings set value='false'::jsonb where key='organizer_email_enabled';
drop trigger if exists queue_organizer_email_rental on public.rental_enquiries;
drop trigger if exists queue_organizer_email_subscription on public.subscriptions;
select cron.unschedule(jobid) from cron.job where jobname='scorio-organizer-email-dispatch';

-- Public content is available only after a real rental; previously published
-- expired tournaments remain read-only archives.
create or replace function public.is_publicly_visible_tournament(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
select exists(select 1 from public.tournaments t join public.subscriptions s on s.id=t.subscription_id and s.tournament_id=t.id
 where t.id=p_tournament_id and t.is_public and t.deleted_at is null and s.starts_at<=now()
 and ((t.status in ('active','expiring') and s.status='active' and s.ends_at>now())
 or (t.status='archived' and s.status in ('active','expired','cancelled'))
 or (t.status in ('active','expiring') and s.status in ('active','expired') and s.ends_at<=now())));
$$;
drop policy if exists tournaments_public_read on public.tournaments;
create policy tournaments_public_read on public.tournaments for select using(public.is_publicly_visible_tournament(id));

alter table public.subscriptions add column if not exists paused_at timestamptz;
create or replace function public.admin_pause_subscription(p_subscription_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into s from public.subscriptions where id=p_subscription_id for update;
 if not found or s.status<>'active' or s.ends_at<=now() or s.tournament_id is null then raise exception 'Select a current active tournament rental'; end if;
 if not exists(select 1 from public.tournaments where id=s.tournament_id and subscription_id=s.id and deleted_at is null) then raise exception 'Rental is not current'; end if;
 if exists(select 1 from public.subscriptions x where x.tournament_id=s.tournament_id and x.id<>s.id and x.status in ('active','trialing') and x.ends_at>now()) then raise exception 'Resolve the scheduled renewal before pausing'; end if;
 update public.subscriptions set status='past_due',paused_at=now() where id=s.id;
 update public.tournaments set status='suspended' where subscription_id=s.id;
 insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'info','Rental paused','Your remaining rental time is preserved until Scorio resumes it.','/dashboard/subscription');
end $$;
create or replace function public.admin_resume_subscription(p_subscription_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions; new_end timestamptz;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into s from public.subscriptions where id=p_subscription_id for update;
 if not found or s.status<>'past_due' or s.tournament_id is null then raise exception 'Select a suspended rental'; end if;
 new_end:=s.ends_at+coalesce(now()-s.paused_at,interval '0');
 if new_end<=now() then raise exception 'Suspended rental has expired'; end if;
 if exists(select 1 from public.subscriptions x where x.tournament_id=s.tournament_id and x.id<>s.id and x.status in ('active','trialing') and x.starts_at<new_end and x.ends_at>greatest(s.starts_at,now())) then raise exception 'Another rental overlaps this period'; end if;
 update public.subscriptions set status=case when s.starts_at<=now() then 'active'::public.subscription_status else 'trialing'::public.subscription_status end,ends_at=new_end,paused_at=null,reminder_sent_at=null,expiry_notified_at=null where id=s.id;
 if s.starts_at<=now() then update public.tournaments set status='active',subscription_id=s.id,rental_plan_id=s.plan_id,rental_starts_at=s.starts_at,rental_ends_at=new_end where id=s.tournament_id and deleted_at is null;
 else update public.tournaments set status='draft' where subscription_id=s.id and status='suspended'; end if;
 insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'success','Rental resumed','Your rental access has been restored.','/dashboard/subscription');
end $$;
revoke execute on function public.admin_pause_subscription(uuid) from public,anon;
grant execute on function public.admin_pause_subscription(uuid) to authenticated;

-- An entire round either succeeds or rolls back, avoiding orphan rounds.
create or replace function public.create_fixture_round(p_tournament_id uuid,p_round text,p_pairs jsonb,p_scheduled_at timestamptz default null,p_venue text default null)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare fid uuid; item jsonb; h uuid; a uuid; used uuid[]:='{}';
begin
 if not public.can_modify_tournament(p_tournament_id) then raise exception 'You cannot edit this tournament'; end if;
 if nullif(trim(p_round),'') is null or length(p_round)>100 or jsonb_typeof(p_pairs)<>'array' or jsonb_array_length(p_pairs) not between 1 and 100 then raise exception 'Invalid round or pairings'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tournament_id::text,0));
 if exists(select 1 from public.fixtures where tournament_id=p_tournament_id and lower(round_name)=lower(trim(p_round))) then raise exception 'A round with that name already exists'; end if;
 insert into public.fixtures(tournament_id,round_name,scheduled_at,venue) values(p_tournament_id,trim(p_round),p_scheduled_at,p_venue) returning id into fid;
 for item in select value from jsonb_array_elements(p_pairs) loop
 h:=(item->>'home')::uuid;a:=(item->>'away')::uuid;
 if h is null or a is null or h=a or h=any(used) or a=any(used) or (select count(*) from public.teams where tournament_id=p_tournament_id and deleted_at is null and id in (h,a))<>2 then raise exception 'Invalid or duplicate team pairing'; end if;
 used:=used||array[h,a];
 insert into public.matches(tournament_id,fixture_id,home_team_id,away_team_id,round,scheduled_at,venue,status) values(p_tournament_id,fid,h,a,trim(p_round),p_scheduled_at,p_venue,'scheduled');
 end loop;
 return fid;
end $$;
revoke execute on function public.create_fixture_round(uuid,text,jsonb,timestamptz,text) from public,anon;
grant execute on function public.create_fixture_round(uuid,text,jsonb,timestamptz,text) to authenticated;

-- Missing sport event mappings. Preserve existing mappings and historical data.
insert into public.event_stat_mappings(event_type,stat_key,use_event_value,multiplier) values
 ('point','points',false,1),('ace','aces',false,1),('attack_point','attack_points',false,1),
 ('raid_point','raid_points',false,1),('bonus_point','raid_points',false,1),('touch_point','raid_points',false,1),
 ('super_raid','raid_points',false,3),('super_tackle','tackle_points',false,2),
 ('smash_winner','smash_winners',false,1),('kill','kills',false,1),('death','deaths',false,1),
 ('knockout','knockouts',false,1),('revive','revives',false,1),('damage','damage',true,1)
 on conflict(event_type) do nothing;
insert into public.player_statistics(player_id,match_id,stat_key,stat_value,source_event_id)
select e.player_id,e.match_id,sm.stat_key,case when sm.use_event_value then e.value*sm.multiplier else sm.multiplier end,e.id
from public.match_events e join public.event_stat_mappings sm on sm.event_type=e.event_type
where e.player_id is not null and not e.undone and e.event_type in ('point','ace','attack_point','raid_point','bonus_point','touch_point','super_raid','super_tackle','smash_winner','kill','death','knockout','revive','damage')
and not exists(select 1 from public.player_statistics ps where ps.source_event_id=e.id and ps.stat_key=sm.stat_key);
create or replace function public.apply_additional_sport_statistics()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.player_id is null or new.undone then return new; end if;
 if new.event_type in ('ace','attack_point','smash_winner') then
 insert into public.player_statistics(player_id,match_id,stat_key,stat_value,source_event_id) values(new.player_id,new.match_id,'points',1,new.id);
 elsif new.event_type='touch_point' then
 insert into public.player_statistics(player_id,match_id,stat_key,stat_value,source_event_id) values(new.player_id,new.match_id,'touches',1,new.id);
 end if;
 return new;
end $$;
revoke execute on function public.apply_additional_sport_statistics() from public,anon,authenticated;
drop trigger if exists trg_apply_additional_sport_statistics on public.match_events;
create trigger trg_apply_additional_sport_statistics after insert on public.match_events for each row execute function public.apply_additional_sport_statistics();
insert into public.player_statistics(player_id,match_id,stat_key,stat_value,source_event_id)
select e.player_id,e.match_id,case when e.event_type='touch_point' then 'touches' else 'points' end,1,e.id
from public.match_events e where e.player_id is not null and not e.undone and e.event_type in ('ace','attack_point','smash_winner','touch_point')
and not exists(select 1 from public.player_statistics ps where ps.source_event_id=e.id and ps.stat_key=case when e.event_type='touch_point' then 'touches' else 'points' end);
