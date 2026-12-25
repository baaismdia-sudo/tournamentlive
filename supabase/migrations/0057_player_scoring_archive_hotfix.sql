CREATE OR REPLACE FUNCTION public.log_match_event_atomic(p_match_id uuid, p_team_id uuid, p_player_id uuid, p_event_type text, p_minute integer, p_description text, p_value numeric, p_score_delta integer, p_scoring_team text)
 RETURNS match_events
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_tournament_id uuid;
  v_event public.match_events;
  v_home uuid;
  v_away uuid;
  v_status text;
  v_sport text;
  v_shootout boolean;
begin
  select tournament_id, home_team_id, away_team_id, status::text into v_tournament_id, v_home, v_away, v_status from public.matches where id = p_match_id for update;
  if v_tournament_id is null then
    raise exception 'Match not found';
  end if;
  if not public.is_tournament_scorekeeper(v_tournament_id) then
    raise exception 'Only an assigned scorekeeper or manager may log match events';
  end if;

  if v_status not in ('live','extra_time','penalty_shootout') then raise exception 'Match is not in a scoring period'; end if;
  select sport::text into v_sport from public.tournaments where id=v_tournament_id;
  v_shootout := v_status='penalty_shootout';
  if v_shootout then
    if lower(v_sport) <> 'football' or p_event_type not in ('penalty_goal','missed_penalty') or p_team_id is null then raise exception 'Only penalty attempts are allowed in a football shootout'; end if;
    p_event_type := case when p_event_type='penalty_goal' then 'shootout_goal' else 'shootout_miss' end;
    p_score_delta := null; p_scoring_team := null;
  elsif p_event_type in ('shootout_goal','shootout_miss') then raise exception 'Select penalty shootout first'; end if;
  if p_team_id is not null and p_team_id is distinct from v_home and p_team_id is distinct from v_away then
    raise exception 'Team does not belong to this match';
  end if;
  if p_player_id is not null and not exists (
    select 1 from public.players where id=p_player_id and team_id=p_team_id and deleted_at is null
  ) then raise exception 'Player does not belong to this team'; end if;
  if p_score_delta is not null then
    if p_score_delta < 0 or p_scoring_team is null or p_scoring_team not in ('home','away')
       or p_team_id is null then raise exception 'Invalid scoring input'; end if;
    if p_event_type='own_goal' then
      p_scoring_team := case when p_team_id=v_home then 'away' else 'home' end;
    else
      p_scoring_team := case when p_team_id=v_home then 'home' else 'away' end;
    end if;
  end if;
  if not exists(select 1 from public.live_scores where match_id=p_match_id) then
    raise exception 'Initialize the live score first';
  end if;

  insert into public.match_events (
    match_id, team_id, player_id, event_type, minute, description, value, score_delta, scoring_team, created_by
  ) values (
    p_match_id, p_team_id, p_player_id, p_event_type, p_minute, p_description,
    coalesce(p_value, 1), p_score_delta, p_scoring_team, auth.uid()
  ) returning * into v_event;

  if p_score_delta is not null and p_scoring_team is not null then
    if p_scoring_team = 'home' then
      update public.live_scores
        set home_score = coalesce(home_score, 0) + p_score_delta
        where match_id = p_match_id;
    elsif p_scoring_team = 'away' then
      update public.live_scores
        set away_score = coalesce(away_score, 0) + p_score_delta
        where match_id = p_match_id;
    end if;

    update public.matches m
      set home_score = ls.home_score, away_score = ls.away_score
      from public.live_scores ls
      where ls.match_id = p_match_id and m.id = p_match_id;
  end if;

  if v_shootout then
    update public.live_scores set sport_state=coalesce(sport_state,'{}'::jsonb)||jsonb_build_object('shootout_home',(select count(*) from public.match_events where match_id=p_match_id and event_type='shootout_goal' and team_id=v_home and not undone),'shootout_away',(select count(*) from public.match_events where match_id=p_match_id and event_type='shootout_goal' and team_id=v_away and not undone)) where match_id=p_match_id;
  end if;
  return v_event;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.undo_match_event(p_event_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare ev public.match_events; mid uuid; m public.matches;
begin
  select * into ev from public.match_events where id = p_event_id;
  if not found then raise exception 'Event not found'; end if;
  select * into m from public.matches where id=ev.match_id for update;
  select * into ev from public.match_events where id=p_event_id for update;
  if not found then raise exception 'Event not found'; end if;
  select tournament_id into mid from public.matches where id=ev.match_id;
  if not public.is_tournament_scorekeeper(mid) then raise exception 'Not authorized'; end if;
  if ev.undone then return; end if;
  if ev.event_type = 'cricket_delivery' then raise exception 'Use cricket delivery undo'; end if;
  if ev.score_delta is not null and ev.scoring_team in ('home','away') then
    update public.live_scores set
      home_score = home_score - case when ev.scoring_team='home' then ev.score_delta else 0 end,
      away_score = away_score - case when ev.scoring_team='away' then ev.score_delta else 0 end
    where match_id = ev.match_id
      and home_score - case when ev.scoring_team='home' then ev.score_delta else 0 end >= 0
      and away_score - case when ev.scoring_team='away' then ev.score_delta else 0 end >= 0;
    if not found then raise exception 'Cannot reverse score; review the scoreboard'; end if;
    update public.matches m set home_score=ls.home_score, away_score=ls.away_score
    from public.live_scores ls where m.id=ev.match_id and ls.match_id=m.id;
  end if;
  update public.match_events set undone=true, undone_at=now(), undone_by=auth.uid()
  where id=p_event_id;
  if ev.event_type in ('shootout_goal','shootout_miss') then
    if m.status='completed' then raise exception 'A completed shootout cannot be changed'; end if;
    update public.live_scores set sport_state=coalesce(sport_state,'{}'::jsonb)||jsonb_build_object('shootout_home',(select count(*) from public.match_events where match_id=ev.match_id and event_type='shootout_goal' and team_id=m.home_team_id and not undone),'shootout_away',(select count(*) from public.match_events where match_id=ev.match_id and event_type='shootout_goal' and team_id=m.away_team_id and not undone)) where match_id=ev.match_id;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.guard_tournament_rental()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
 if tg_op='UPDATE' then
  -- Admin UI must use the rental workflow; it cannot toggle an archive back to normal.
  if current_user in ('anon','authenticated') and old.status='archived' and new is distinct from old then
    raise exception 'Archived tournaments are read-only. Renew the rental to reopen.';
  end if;
  if new.status in ('active','expiring') and (old.status is distinct from new.status or old.subscription_id is distinct from new.subscription_id or old.rental_ends_at is distinct from new.rental_ends_at) then
   if new.deleted_at is not null or new.rental_ends_at is null or new.rental_ends_at<=now() or not exists(
    select 1 from public.subscriptions s where s.id=new.subscription_id and s.tournament_id=new.id and s.organizer_id=new.organizer_id and s.status='active' and s.starts_at<=now() and s.ends_at>now() and new.rental_ends_at<=s.ends_at
   ) then raise exception 'A valid current tournament rental is required'; end if;
  end if;
 end if;
 if current_user in ('anon','authenticated') and not public.is_super_admin() then
  if tg_op='INSERT' then
   if new.status<>'draft' or new.subscription_id is not null or new.rental_starts_at is not null or new.rental_ends_at is not null then
    raise exception 'New tournaments must start as drafts';
   end if;
  else
   if new.organizer_id is distinct from old.organizer_id or new.subscription_id is distinct from old.subscription_id
      or new.rental_starts_at is distinct from old.rental_starts_at or new.rental_ends_at is distinct from old.rental_ends_at
      or (old.subscription_id is not null and new.rental_plan_id is distinct from old.rental_plan_id) then
    raise exception 'Rental details are managed by Scorio';
   end if;
   if old.status in ('archived','suspended') or (old.rental_ends_at is not null and old.rental_ends_at<=now()) then
    raise exception 'Tournament is read-only';
   end if;
   if new.status in ('active','expiring','archived') and new.status is distinct from old.status
     and not (new.status='archived' and old.status in ('active','expiring'))
     and not exists(select 1 from public.subscriptions s where s.id=new.subscription_id and s.organizer_id=new.organizer_id
       and s.status='active' and s.starts_at<=now() and s.ends_at>now()) then
     raise exception 'An active rental is required to publish or archive this tournament';
   end if;
  end if;
 end if;
 return new;
end $function$
;

create or replace function public.end_match_atomic(p_match_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.matches; ls public.live_scores; h integer; a integer; ph integer; pa integer; winner uuid;
begin
 select * into m from public.matches where id=p_match_id for update;
 if not found or not public.is_tournament_scorekeeper(m.tournament_id) then raise exception 'Not authorized'; end if;
 if m.status='completed' then return; end if;
 select * into ls from public.live_scores where match_id=m.id for update;
 h:=coalesce(ls.home_score,m.home_score,0); a:=coalesce(ls.away_score,m.away_score,0);
 select count(*) filter(where team_id=m.home_team_id),count(*) filter(where team_id=m.away_team_id) into ph,pa from public.match_events where match_id=m.id and event_type='shootout_goal' and not undone;
 if m.status='penalty_shootout' and (h<>a or ph=pa) then raise exception 'A shootout requires a tied match score and a shootout winner'; end if;
 winner:=case when h>a then m.home_team_id when a>h then m.away_team_id when ph>pa then m.home_team_id when pa>ph then m.away_team_id else null end;
 update public.matches set status='completed',ended_at=now(),home_score=h,away_score=a,winner_team_id=winner where id=m.id;
 update public.live_scores set is_live=false,clock_status='stopped',clock_started_at=null,period='completed' where match_id=m.id;
end $$;
revoke all on function public.end_match_atomic(uuid) from public,anon;
grant execute on function public.end_match_atomic(uuid) to authenticated;;

