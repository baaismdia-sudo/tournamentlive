-- Additive competition metadata: existing fixtures and results remain untouched.
alter table public.tournament_settings add column if not exists fixture_config jsonb not null default '{}';
alter table public.tournament_settings add column if not exists fixture_revision integer not null default 0;
alter table public.matches add column if not exists competition_stage text;
-- Historically included features become individually configurable without removing existing access.
update public.rental_plans set features=features||'["teams_players","commentary"]'::jsonb
 where tier in ('essential','premium') and not (features ? 'teams_players' or features ? 'commentary');
update public.subscriptions set features_snapshot=features_snapshot||'["teams_players","commentary"]'::jsonb
 where features_snapshot is not null and not (features_snapshot ? 'teams_players' or features_snapshot ? 'commentary');
update public.rental_enquiries set features_snapshot=features_snapshot||'["teams_players","commentary"]'::jsonb
 where features_snapshot is not null and not (features_snapshot ? 'teams_players' or features_snapshot ? 'commentary');

create or replace function public.save_fixture_plan(p_tournament_id uuid,p_expected_revision integer,p_config jsonb,p_new_rounds jsonb)
returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare s public.tournament_settings; old_rounds jsonb; r jsonb; item jsonb; h uuid; a uuid; gid uuid; fid uuid; used uuid[]; seeds uuid[]; stage text; nm text; start_at timestamptz; scheduled timestamptz; offset_min integer:=0; step_min integer; fmt text; new_revision integer; old_config jsonb;
begin
 if not (public.is_super_admin() or (public.can_modify_tournament(p_tournament_id) and public.current_role_name() in ('organizer','manager') and public.tournament_rental_feature(p_tournament_id,'fixtures'))) then raise exception 'Fixture editing is not allowed for this tournament'; end if;
 if jsonb_typeof(p_config) is distinct from 'object' or jsonb_typeof(p_new_rounds) is distinct from 'array' then raise exception 'Invalid fixture configuration'; end if;
 fmt:=p_config->>'format';
 if fmt is null or fmt not in ('league','round_robin','groups_knockout','knockout','double_elimination','league_playoffs','ipl_playoffs','custom') then raise exception 'Invalid format'; end if;
 if coalesce((p_config->>'legs')::int,0) not in (1,2) or coalesce((p_config->>'qualifiers')::int,0) not between 1 and 32 or coalesce((p_config->>'win')::int,-1) not between 0 and 100 or coalesce((p_config->>'draw')::int,-1) not between 0 and 100 or coalesce((p_config->>'loss')::int,-1) not between 0 and 100 or coalesce((p_config->>'minutes')::int,0) not between 1 and 1440 or coalesce((p_config->>'gap')::int,-1) not between 0 and 1440 then raise exception 'Invalid points or scheduling rules'; end if;
 if jsonb_typeof(p_config->'seeds') is distinct from 'array' then raise exception 'Invalid seeds'; end if;
 seeds:=array(select value::uuid from jsonb_array_elements_text(p_config->'seeds'));
 if cardinality(seeds)>128 or cardinality(seeds)<>(select count(distinct x) from unnest(seeds) x) or exists(select 1 from unnest(seeds) x where not exists(select 1 from public.teams t where t.id=x and t.tournament_id=p_tournament_id and t.deleted_at is null)) then raise exception 'Invalid or unavailable teams'; end if;
 if jsonb_array_length(p_new_rounds)>254 or (select coalesce(sum(jsonb_array_length(value->'pairs')),0) from jsonb_array_elements(p_new_rounds))>5000 then raise exception 'Too many matches in one generation'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_tournament_id::text,0));
 select * into s from public.tournament_settings where tournament_id=p_tournament_id for update;
 if not found then raise exception 'Tournament settings not found'; end if;
 if s.fixture_revision is distinct from p_expected_revision then raise exception 'Fixture settings changed. Reload and preview again.'; end if;
 old_rounds:=coalesce(s.fixture_config->'rounds','[]');old_config:=s.fixture_config->'config';
 if jsonb_array_length(old_rounds)>0 and (old_config - array['start','minutes','gap','venue','scheduleUtc']) is distinct from (p_config - array['start','minutes','gap','venue','scheduleUtc']) then raise exception 'Generated format and seeds cannot be changed. Edit future fixtures instead.';end if;
 if jsonb_array_length(p_new_rounds)>0 then
  if jsonb_array_length(old_rounds)=0 and (exists(select 1 from public.fixtures where tournament_id=p_tournament_id) or exists(select 1 from public.matches where tournament_id=p_tournament_id)) then raise exception 'Existing fixtures are preserved. Add a custom round.'; end if;
  if jsonb_array_length(old_rounds)>0 and exists(select 1 from public.matches where tournament_id=p_tournament_id and competition_stage is not null and (status<>'completed' or (competition_stage<>'league' and winner_team_id is null))) then raise exception 'Complete previous fixtures before generating the next stage';end if;
  if cardinality(seeds)<2 then raise exception 'Select at least two teams'; end if;
 end if;
 start_at:=nullif(p_config->>'scheduleUtc','')::timestamptz; step_min:=(p_config->>'minutes')::int+(p_config->>'gap')::int;
 for r in select value from jsonb_array_elements(p_new_rounds) loop
  nm:=trim(r->>'name');stage:=r->>'stage';gid:=nullif(r->>'groupId','')::uuid;
  if nm is null or nm='' or length(nm)>100 or stage is null or stage not in ('league','knockout','third_place','double','double_final','ipl_q1','ipl_elim','ipl_q2','ipl_final') or jsonb_typeof(r->'pairs') is distinct from 'array' or jsonb_array_length(r->'pairs') not between 1 and 64 then raise exception 'Invalid round'; end if;
  if gid is not null and not exists(select 1 from public.groups where id=gid and tournament_id=p_tournament_id) then raise exception 'Invalid group';end if;
  if exists(select 1 from public.fixtures where tournament_id=p_tournament_id and lower(round_name)=lower(nm)) then raise exception 'A round with that name already exists';end if;
  scheduled:=start_at+make_interval(mins=>offset_min);
  insert into public.fixtures(tournament_id,group_id,round_name,scheduled_at,venue) values(p_tournament_id,gid,nm,scheduled,nullif(p_config->>'venue','')) returning id into fid;
  used:='{}';
  for item in select value from jsonb_array_elements(r->'pairs') loop
   h:=(item->>'home')::uuid;a:=(item->>'away')::uuid;
   if h is null or a is null or h=a or h=any(used) or a=any(used) or not(h=any(seeds) and a=any(seeds)) then raise exception 'Invalid or repeated team pairing';end if;
   if gid is not null and (select count(*) from public.teams where id in(h,a) and group_id=gid)<>2 then raise exception 'Teams are not in the selected group';end if;
   used:=used||array[h,a];
   scheduled:=start_at+make_interval(mins=>offset_min);
   insert into public.matches(tournament_id,fixture_id,group_id,home_team_id,away_team_id,round,scheduled_at,venue,status,competition_stage) values(p_tournament_id,fid,gid,h,a,nm,scheduled,nullif(p_config->>'venue',''),'scheduled',stage);
   offset_min:=offset_min+step_min;
  end loop;
 end loop;
 update public.tournament_settings set fixture_config=jsonb_build_object('config',p_config,'rounds',old_rounds||p_new_rounds),fixture_revision=fixture_revision+1,
 requested_format=fmt,format=case when fmt in ('double_elimination','custom') then 'knockout' when fmt in ('league_playoffs','ipl_playoffs') then 'league' else fmt end,
 points_win=(p_config->>'win')::int,points_draw=(p_config->>'draw')::int,points_loss=(p_config->>'loss')::int
 where tournament_id=p_tournament_id returning fixture_revision into new_revision;
 return new_revision;
end $$;
revoke all on function public.save_fixture_plan(uuid,integer,jsonb,jsonb) from public,anon;
grant execute on function public.save_fixture_plan(uuid,integer,jsonb,jsonb) to authenticated;

create or replace function public.edit_fixture_round(p_fixture uuid,p_name text,p_date timestamptz,p_venue text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare f public.fixtures;
begin
 select * into f from public.fixtures where id=p_fixture;
 if not found or not(public.is_super_admin() or (public.can_modify_tournament(f.tournament_id) and public.current_role_name() in ('organizer','manager') and public.tournament_rental_feature(f.tournament_id,'fixtures'))) then raise exception 'Fixture editing is not permitted';end if;
 perform pg_advisory_xact_lock(hashtextextended(f.tournament_id::text,0));
 if nullif(trim(p_name),'') is null or length(p_name)>100 then raise exception 'Enter a valid round name'; end if;
 if trim(p_name)<>f.round_name and exists(select 1 from public.matches where fixture_id=f.id and competition_stage is not null) then raise exception 'Generated round names are locked to preserve qualification links';end if;
 if exists(select 1 from public.fixtures where tournament_id=f.tournament_id and id<>f.id and lower(round_name)=lower(trim(p_name))) then raise exception 'Round name already exists';end if;
 update public.fixtures set round_name=trim(p_name),scheduled_at=p_date,venue=p_venue where id=f.id;
 update public.matches set round=trim(p_name),scheduled_at=case when p_date is null then null when f.scheduled_at is not null and scheduled_at is not null then p_date+(scheduled_at-f.scheduled_at) else p_date end,venue=p_venue where fixture_id=f.id and status in ('scheduled','postponed');
end $$;
revoke all on function public.edit_fixture_round(uuid,text,timestamptz,text) from public,anon;
grant execute on function public.edit_fixture_round(uuid,text,timestamptz,text) to authenticated;

-- Guard generated groups and rounds; automatic tournament cascade deletion still works.
create or replace function public.guard_fixture_planner_changes() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_table_name='fixtures' then
   if exists(select 1 from public.tournaments where id=old.tournament_id and deleted_at is null) and exists(select 1 from public.matches where fixture_id=old.id) then raise exception 'This round has matches. Edit the match schedule instead.';end if;
 elsif tg_table_name='teams' then
   if old.group_id is distinct from new.group_id and exists(select 1 from public.matches where tournament_id=old.tournament_id and group_id is not null and competition_stage='league' and old.id in(home_team_id,away_team_id)) then raise exception 'Group assignment is locked after the group fixtures are generated';end if;
 elsif tg_table_name='groups' then
   if exists(select 1 from public.tournaments where id=old.tournament_id and deleted_at is null) and exists(select 1 from public.matches where group_id=old.id and competition_stage='league') then raise exception 'This group has generated matches';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
revoke all on function public.guard_fixture_planner_changes() from public,anon,authenticated;
create trigger scorio_guard_fixture_delete before delete on public.fixtures for each row execute function public.guard_fixture_planner_changes();
create trigger scorio_guard_group_delete before delete on public.groups for each row execute function public.guard_fixture_planner_changes();
create trigger scorio_guard_group_assignment before update of group_id on public.teams for each row execute function public.guard_fixture_planner_changes();

-- Direct table writes and the older custom round RPC use the same entitlement.
do $$ declare rec record; cmd text; expr text; begin
 for rec in select * from (values ('fixtures','fixtures'),('groups','fixtures'),('teams','teams_players')) v(tbl,feature) loop
 expr:=format('(public.is_super_admin() or public.tournament_rental_feature(tournament_id,%L))',rec.feature);
 foreach cmd in array array['insert','update','delete'] loop
 execute format('create policy scorio_plan_feature_%s on public.%I as restrictive for %s to authenticated %s',cmd,rec.tbl,cmd,case cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
 end loop;end loop;
end $$;
create or replace function public.is_tournament_scorekeeper(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(public.current_role_name() in ('scorekeeper','manager','organizer'),false) and public.can_modify_tournament(p_tournament_id) and public.tournament_rental_feature(p_tournament_id,'live_scoring')
$$;
create or replace function public.is_tournament_commentator(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(public.current_role_name() in ('commentator','manager','organizer'),false) and public.can_modify_tournament(p_tournament_id) and public.tournament_rental_feature(p_tournament_id,'commentary')
$$;
-- League tables do not accumulate elimination-match scores.
create or replace function scorio_internal.recalculate_standings(p_tournament_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pts_win int;
  pts_draw int;
  pts_loss int;
begin
  select points_win, points_draw, points_loss
    into pts_win, pts_draw, pts_loss
  from tournament_settings where tournament_id = p_tournament_id;

  pts_win := coalesce(pts_win, 3);
  pts_draw := coalesce(pts_draw, 1);
  pts_loss := coalesce(pts_loss, 0);

  with team_matches as (
    select home_team_id as team_id, group_id, home_score as gf, away_score as ga,
           case when home_score > away_score then 'W' when home_score < away_score then 'L' else 'D' end as result
    from matches where tournament_id = p_tournament_id and status = 'completed' and (competition_stage is null or competition_stage='league') and home_team_id is not null
    union all
    select away_team_id as team_id, group_id, away_score as gf, home_score as ga,
           case when away_score > home_score then 'W' when away_score < home_score then 'L' else 'D' end as result
    from matches where tournament_id = p_tournament_id and status = 'completed' and (competition_stage is null or competition_stage='league') and away_team_id is not null
  ),
  aggregated as (
    select
      team_id,
      max(group_id) as group_id,
      count(*) as played,
      count(*) filter (where result = 'W') as won,
      count(*) filter (where result = 'D') as drawn,
      count(*) filter (where result = 'L') as lost,
      coalesce(sum(gf), 0) as goals_for,
      coalesce(sum(ga), 0) as goals_against,
      count(*) filter (where result = 'W') * pts_win
        + count(*) filter (where result = 'D') * pts_draw
        + count(*) filter (where result = 'L') * pts_loss as points
    from team_matches
    group by team_id
  )
  insert into standings (tournament_id, group_id, team_id, played, won, drawn, lost, goals_for, goals_against, points, updated_at)
  select p_tournament_id, a.group_id, a.team_id, a.played, a.won, a.drawn, a.lost, a.goals_for, a.goals_against, a.points, now()
  from aggregated a
  on conflict (tournament_id, team_id) do update set
    group_id = excluded.group_id,
    played = excluded.played,
    won = excluded.won,
    drawn = excluded.drawn,
    lost = excluded.lost,
    goals_for = excluded.goals_for,
    goals_against = excluded.goals_against,
    points = excluded.points,
    updated_at = now();

  with ranked as (
    select id, row_number() over (
      partition by tournament_id, group_id
      order by points desc, (goals_for - goals_against) desc, goals_for desc
    ) as rnk
    from standings where tournament_id = p_tournament_id
  )
  update standings s set rank = ranked.rnk
  from ranked where ranked.id = s.id;
end;
$$;

create or replace function public.create_tournament_with_settings(p_payload jsonb)
returns public.tournaments language plpgsql security invoker set search_path=public
as $$
declare t public.tournaments; tz text := coalesce(nullif(p_payload->>'timezone',''),'Asia/Kolkata'); fmt text:=p_payload->>'format';
begin
  if not coalesce(public.current_role_name()='organizer',false) then raise exception 'Only organizers can create tournaments'; end if;
  if nullif(trim(p_payload->>'name'),'') is null or nullif(p_payload->>'sport','') is null then raise exception 'Tournament name and sport are required'; end if;
  if not coalesce(p_payload->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$',false) or length(p_payload->>'slug') > 63 then raise exception 'Invalid tournament website slug'; end if;
  if not exists(select 1 from pg_timezone_names where name=tz) then raise exception 'Invalid time zone'; end if;
  if fmt not in ('league','knockout','round_robin','groups_knockout','double_elimination','custom','league_playoffs','ipl_playoffs') then raise exception 'Invalid format'; end if;
  if nullif(p_payload->>'startsAt','')::date > nullif(p_payload->>'endsAt','')::date or nullif(p_payload->>'registrationStart','')::date > nullif(p_payload->>'registrationEnd','')::date then raise exception 'Start date must be before end date'; end if;
  insert into tournaments(organizer_id,rental_plan_id,name,slug,sport,description,status,season,logo_url,cover_image_url,is_public,timezone,starts_at,ends_at)
    values(auth.uid(),nullif(p_payload->>'rentalPlanId','')::uuid,trim(p_payload->>'name'),p_payload->>'slug',p_payload->>'sport',nullif(p_payload->>'description',''),'draft',nullif(p_payload->>'season',''),nullif(p_payload->>'logoUrl',''),nullif(p_payload->>'bannerUrl',''),coalesce((p_payload->>'isPublic')::boolean,true),tz,nullif(p_payload->>'startsAt','')::timestamp at time zone tz,nullif(p_payload->>'endsAt','')::timestamp at time zone tz)
    returning * into t;
  insert into tournament_settings(tournament_id,format,requested_format,registration_open,registration_starts_at,registration_deadline,country,state,city,venue,google_maps_url)
    values(t.id,case when fmt in ('double_elimination','custom') then 'knockout' when fmt in ('league_playoffs','ipl_playoffs') then 'league' else fmt end,fmt,true,nullif(p_payload->>'registrationStart','')::timestamp at time zone tz,nullif(p_payload->>'registrationEnd','')::timestamp at time zone tz,nullif(p_payload->>'country',''),nullif(p_payload->>'state',''),nullif(p_payload->>'city',''),nullif(p_payload->>'venue',''),nullif(p_payload->>'googleMapsUrl',''));
  insert into website_themes(tournament_id,primary_color,secondary_color,font_heading,font_body)
    values(t.id,p_payload->>'primaryColor',p_payload->>'secondaryColor',p_payload->>'fontHeading',p_payload->>'fontBody');
  insert into site_settings(tournament_id,site_title) values(t.id,t.name);
  insert into seo_settings(tournament_id,meta_title,meta_description) values(t.id,coalesce(nullif(p_payload->>'seoTitle',''),t.name),coalesce(nullif(p_payload->>'seoDescription',''),t.description));
  insert into domains(tournament_id,subdomain) values(t.id,t.slug);
  return t;
end $$;

-- Public feature list exposes only included feature keys, never contract or customer data.
create or replace function public.public_site_features(p_tournament_id uuid)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select case when public.is_publicly_visible_tournament(p_tournament_id) or public.is_tournament_staff(p_tournament_id) or public.is_super_admin()
 then (select s.features_snapshot from public.tournaments t left join public.subscriptions s on s.id=t.subscription_id where t.id=p_tournament_id) else '[]'::jsonb end
$$;
revoke all on function public.public_site_features(uuid) from public;
grant execute on function public.public_site_features(uuid) to anon,authenticated;

-- Keep statistics data available for organizers and archives, but control the
-- public and organizer presentation separately. Enforce premium analytics RPC.
alter function public.get_page_view_stats(uuid,integer) set schema scorio_internal;
revoke all on function scorio_internal.get_page_view_stats(uuid,integer) from public,anon,authenticated;
create function public.get_page_view_stats(p_tournament_id uuid default null,p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not(public.is_super_admin() or (p_tournament_id is not null and public.is_tournament_staff(p_tournament_id) and public.tournament_rental_feature(p_tournament_id,'analytics'))) then raise exception 'Analytics is not included in this rental';end if;
 return scorio_internal.get_page_view_stats(p_tournament_id,greatest(1,least(p_days,365)));
end $$;
revoke all on function public.get_page_view_stats(uuid,integer) from public,anon;
grant execute on function public.get_page_view_stats(uuid,integer) to authenticated;
do $$ declare cmd text; expr text:='(public.is_super_admin() or exists (select 1 from public.teams t where t.id=team_id and public.tournament_rental_feature(t.tournament_id,''teams_players'')))';begin
 foreach cmd in array array['insert','update','delete'] loop
 execute format('create policy scorio_plan_feature_%s on public.players as restrictive for %s to authenticated %s',cmd,cmd,case cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
 end loop;
end $$;
notify pgrst,'reload schema';
