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
    update public.matches mx set home_score=ls.home_score, away_score=ls.away_score
    from public.live_scores ls where mx.id=ev.match_id and ls.match_id=mx.id;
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


