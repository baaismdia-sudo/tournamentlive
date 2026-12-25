-- PostgreSQL does not provide max(uuid). Select the greatest non-null UUID
-- with an ordered aggregate instead, preserving existing standings logic.
CREATE OR REPLACE FUNCTION public.recalculate_standings(p_tournament_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    from matches where tournament_id = p_tournament_id and status = 'completed' and home_team_id is not null
    union all
    select away_team_id as team_id, group_id, away_score as gf, home_score as ga,
           case when away_score > home_score then 'W' when away_score < home_score then 'L' else 'D' end as result
    from matches where tournament_id = p_tournament_id and status = 'completed' and away_team_id is not null
  ),
  aggregated as (
    select
      team_id,
      (array_agg(group_id order by group_id desc nulls last))[1] as group_id,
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

  -- Rank by points desc, then goal difference desc.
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
$function$;
