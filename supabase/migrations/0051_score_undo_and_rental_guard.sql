-- Keep regular match scores and their event log consistent on undo.
create or replace function public.undo_match_event(p_event_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare ev public.match_events; mid uuid;
begin
  select * into ev from public.match_events where id = p_event_id for update;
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
end;
$$;

-- Prevent client callers from creating their own live rental or changing billing fields.
-- Existing active tournaments are not automatically archived by this migration.
create or replace function public.guard_tournament_rental()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if current_user in ('anon','authenticated') and not public.is_super_admin() then
    if tg_op='INSERT' then
      if new.status <> 'draft' or new.subscription_id is not null
         or new.rental_starts_at is not null or new.rental_ends_at is not null then
        raise exception 'New tournaments must start as drafts';
      end if;
    else
      if new.organizer_id is distinct from old.organizer_id or new.subscription_id is distinct from old.subscription_id
         or new.rental_starts_at is distinct from old.rental_starts_at
         or new.rental_ends_at is distinct from old.rental_ends_at then
        raise exception 'Rental details are managed by Scorio';
      end if;
      if new.status in ('active','expiring') and new.status is distinct from old.status
        and not exists (select 1 from public.subscriptions s
          where s.id=new.subscription_id and s.organizer_id=new.organizer_id and s.status='active'
            and s.starts_at<=now() and s.ends_at>now()) then
        raise exception 'An active rental is required to publish this tournament';
      end if;
      if old.status in ('archived','suspended') then raise exception 'Tournament is read-only'; end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_guard_tournament_rental before insert or update on public.tournaments
for each row execute function public.guard_tournament_rental();

create or replace function public.log_match_event_atomic(
  p_match_id uuid,
  p_team_id uuid,
  p_player_id uuid,
  p_event_type text,
  p_minute integer,
  p_description text,
  p_value numeric,
  p_score_delta integer,
  p_scoring_team text
)
returns match_events
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_tournament_id uuid;
  v_event public.match_events;
  v_home uuid;
  v_away uuid;
  v_status text;
begin
  select tournament_id, home_team_id, away_team_id, status::text into v_tournament_id, v_home, v_away, v_status from public.matches where id = p_match_id;
  if v_tournament_id is null then
    raise exception 'Match not found';
  end if;
  if not public.is_tournament_scorekeeper(v_tournament_id) then
    raise exception 'Only an assigned scorekeeper or manager may log match events';
  end if;

  if v_status <> 'live' then raise exception 'Match is not live'; end if;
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

  return v_event;
end;
$function$;

create or replace function public.invite_tournament_staff(
  p_email text,
  p_role text,
  p_tournament_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_organizer_id uuid := public.effective_organizer_id();
  v_target_id uuid;
  v_target_role text;
  v_target_organizer_id uuid;
  v_target_name text;
  v_owns_tournaments boolean;
  v_role_id uuid;
begin
  if p_role not in ('manager', 'scorekeeper', 'commentator') then
    raise exception 'Invalid staff role: %', p_role;
  end if;

  if not public.is_tournament_staff(p_tournament_id) or public.current_role_name() not in ('organizer','manager') then
    raise exception 'Not authorized to invite staff for this tournament';
  end if;

  select p.id, r.name, p.organizer_id, p.full_name
    into v_target_id, v_target_role, v_target_organizer_id, v_target_name
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where lower(p.email) = lower(p_email) and p.deleted_at is null;

  if v_target_id is null then
    raise exception 'No TournamentLive account found for that email — ask them to sign up first, then invite them.';
  end if;

  if v_target_id = v_organizer_id then
    raise exception 'You cannot invite yourself';
  end if;

  if v_target_role = 'super_admin' then
    raise exception 'This account cannot be assigned as tournament staff';
  end if;

  if v_target_organizer_id is not null and v_target_organizer_id != v_organizer_id then
    raise exception 'This account is already staff for a different organizer';
  end if;

  if v_target_organizer_id is null then
    select exists(select 1 from public.tournaments t where t.organizer_id = v_target_id) into v_owns_tournaments;
    if v_owns_tournaments then
      raise exception 'This account already runs its own tournaments — have them create a separate account for staff work instead';
    end if;
  end if;

  select id into v_role_id from public.roles where name = p_role;

  update public.profiles
  set organizer_id = v_organizer_id, role_id = v_role_id
  where id = v_target_id;

  delete from public.tournament_staff_assignments
  where tournament_id = p_tournament_id and profile_id = v_target_id;

  insert into public.tournament_staff_assignments (tournament_id, profile_id, role_in_tournament, assigned_by)
  values (p_tournament_id, v_target_id, p_role, auth.uid());

  return jsonb_build_object('profile_id', v_target_id, 'full_name', v_target_name, 'role', p_role);
end;
$function$;
