-- Scorio targeted security, scoring and rental hotfix.
-- Earlier RPCs referenced two columns that were absent from the committed schema.
alter table public.match_events add column if not exists score_delta integer;
alter table public.match_events add column if not exists scoring_team text;

-- =========================================================================
-- 0011_auth_helper_functions.sql
-- Helper functions used by RLS policies. Defined as SECURITY DEFINER +
-- STABLE so they can be safely referenced inside policy expressions
-- without recursive RLS evaluation on public.profiles itself.
-- =========================================================================

-- Current user's role name ('super_admin','organizer','manager', etc.)
create or replace function public.current_role_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.name
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.status = 'active' and p.deleted_at is null
  limit 1;
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role_name() = 'super_admin', false);
$$;

-- The "organizer account" a profile belongs to: organizers own themselves,
-- staff (manager/scorekeeper/commentator) point at their organizer via
-- profiles.organizer_id.
create or replace function public.effective_organizer_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p.organizer_id, p.id)
  from public.profiles p
  where p.id = auth.uid() and p.status = 'active' and p.deleted_at is null;
$$;

-- Is the current user the organizer (or staff of the organizer) that owns
-- the given tournament?
create or replace function public.is_tournament_staff(p_tournament_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tournaments t
    where t.id = p_tournament_id
      and t.organizer_id = public.effective_organizer_id()
      and t.deleted_at is null
      and (
        t.organizer_id = auth.uid()
        or exists (
          select 1 from public.tournament_staff_assignments a
          where a.tournament_id = t.id and a.profile_id = auth.uid()
            and a.role_in_tournament = public.current_role_name()
        )
      )
  );
$$;

-- Scorekeeper/commentator role check scoped to a tournament they staff.
create or replace function public.is_tournament_scorekeeper(p_tournament_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role_name() in ('scorekeeper','manager','organizer'), false)
     and public.is_tournament_staff(p_tournament_id);
$$;

create or replace function public.is_tournament_commentator(p_tournament_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role_name() in ('commentator','manager','organizer'), false)
     and public.is_tournament_staff(p_tournament_id);
$$;

-- Fine-grained permission check against the role_permissions table.
create or replace function public.has_permission(p_permission_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.role_permissions rp on rp.role_id = p.role_id
    join public.permissions perm on perm.id = rp.permission_id
    where p.id = auth.uid() and p.status = 'active' and p.deleted_at is null
      and perm.code = p_permission_code
  );
$$;


-- Prevent client-side modification of identity, entitlement and role fields.
create or replace function public.guard_profile_update()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon','authenticated') and not public.is_super_admin() then
    if new.id is distinct from old.id or new.role_id is distinct from old.role_id
       or new.organizer_id is distinct from old.organizer_id
       or new.email is distinct from old.email
       or new.white_label_enabled is distinct from old.white_label_enabled
       or new.custom_css_enabled is distinct from old.custom_css_enabled
       or new.created_at is distinct from old.created_at then
      raise exception 'Protected profile fields cannot be changed' using errcode = '42501';
    end if;
    if (new.status is distinct from old.status or new.deleted_at is distinct from old.deleted_at)
       and not (old.deleted_at is null and new.deleted_at is not null and new.status = 'suspended') then
      raise exception 'Profile status is managed by an administrator' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_profile_update on public.profiles;
create trigger trg_guard_profile_update before update on public.profiles
for each row execute function public.guard_profile_update();

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
using (id = auth.uid() and status = 'active' and deleted_at is null)
with check (id = auth.uid());

-- Manual rental activation is a privileged operation, never a client insert.
drop policy if exists subscriptions_insert_own on public.subscriptions;
drop policy if exists payments_insert_own on public.payments;
drop policy if exists rental_enquiries_owner_insert on public.rental_enquiries;
create policy rental_enquiries_owner_insert on public.rental_enquiries
for insert to authenticated with check (organizer_id = auth.uid()
  and status = 'pending' and reviewed_by is null and reviewed_at is null
  and public.current_role_name() = 'organizer'
  and (tournament_id is null or exists (select 1 from public.tournaments t
       where t.id = tournament_id and t.organizer_id = auth.uid() and t.deleted_at is null)));
create or replace function public.admin_activate_rental_enquiry(p_enquiry_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  enquiry record;
  plan record;
  new_subscription_id uuid;
  duration_interval interval;
begin
  if not public.is_super_admin() then
    raise exception 'Only super admins may activate rentals';
  end if;

  select * into enquiry from rental_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Enquiry not found';
  end if;

  if enquiry.status not in ('pending','contacted','payment_pending','approved') then
    raise exception 'Enquiry is not eligible for activation';
  end if;
  select * into plan from rental_plans where id = enquiry.rental_plan_id and is_active;
  if not found then raise exception 'Rental plan is not active'; end if;
  if enquiry.tournament_id is not null and not exists (
    select 1 from public.tournaments where id = enquiry.tournament_id
      and organizer_id = enquiry.organizer_id and deleted_at is null
  ) then raise exception 'Tournament does not belong to organizer'; end if;

  duration_interval := case plan.duration
    when '1_day' then interval '1 day'
    when '3_day' then interval '3 days'
    when '1_week' then interval '7 days'
    when '2_week' then interval '14 days'
    when '1_month' then interval '30 days'
    when '3_month' then interval '3 months'
    when '6_month' then interval '6 months'
    when '1_year' then interval '1 year'
    when 'unlimited' then interval '100 years'
    when 'custom' then case when plan.custom_duration_days > 0 then make_interval(days => plan.custom_duration_days) end
    else null
  end;
  if duration_interval is null then raise exception 'Invalid rental duration'; end if;

  insert into subscriptions (organizer_id, plan_id, status, starts_at, ends_at)
  values (enquiry.organizer_id, enquiry.rental_plan_id, 'active', now(), now() + duration_interval)
  returning id into new_subscription_id;

  if enquiry.tournament_id is not null then
    update tournaments
    set status = 'active',
        subscription_id = new_subscription_id,
        rental_starts_at = now(),
        rental_ends_at = now() + duration_interval
    where id = enquiry.tournament_id;
  end if;

  update rental_enquiries
  set status = 'activated', reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_enquiry_id;

  insert into notifications (profile_id, type, title, body, link_url)
  values (
    enquiry.organizer_id, 'success', 'Your rental is now active',
    format('Your %s rental has been activated and your tournament is now live.', plan.name),
    '/dashboard/subscription'
  );

  return new_subscription_id;
end;
$$;
create or replace function public.log_cricket_delivery(
  p_match_id uuid,
  p_delivery_type text,
  p_runs integer default 0,
  p_is_wicket boolean default false,
  p_wicket_type text default null,
  p_dismissed_player_id uuid default null,
  p_fielder_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_tournament_id uuid;
  v_home_team_id uuid;
  v_prev_state jsonb;
  v_state jsonb;
  v_is_legal boolean;
  v_extra_team_runs integer := 0;
  v_bat_runs integer := 0;
  v_bowler_runs integer := 0;
  v_striker uuid;
  v_non_striker uuid;
  v_bowler uuid;
  v_batting_team uuid;
  v_scoring_team_label text;
  v_total_delivery_runs integer;
  v_rotate boolean := false;
  v_event_id uuid;
  v_ball_label text;
begin
  select tournament_id, home_team_id into v_tournament_id, v_home_team_id from public.matches where id = p_match_id;
  if v_tournament_id is null then
    raise exception 'Match not found';
  end if;
  if not public.is_tournament_scorekeeper(v_tournament_id) then
    raise exception 'Only an assigned scorekeeper or manager may log deliveries';
  end if;
  if p_delivery_type is null or p_delivery_type not in ('run', 'wide', 'no_ball', 'bye', 'leg_bye') then
    raise exception 'Invalid delivery type: %', p_delivery_type;
  end if;

  if p_runs is null or p_runs < 0 or p_is_wicket is null then raise exception 'Invalid delivery input'; end if;
  select sport_state into v_prev_state from public.live_scores where match_id = p_match_id for update;
  if v_prev_state is null or v_prev_state->>'innings' is null then
    raise exception 'No innings in progress — start an innings first';
  end if;
  if coalesce((v_prev_state->>'innings_complete')::boolean, false) then raise exception 'Innings already complete'; end if;
  if coalesce((v_prev_state->>'awaiting_new_batter')::boolean, false) then
    raise exception 'Select the new batter before scoring the next delivery';
  end if;
  if coalesce((v_prev_state->>'awaiting_new_bowler')::boolean, false) then
    raise exception 'Select the next bowler before scoring the next delivery';
  end if;

  v_state := v_prev_state;
  v_striker := (v_state->>'striker_id')::uuid;
  v_non_striker := (v_state->>'non_striker_id')::uuid;
  v_bowler := (v_state->>'bowler_id')::uuid;
  v_batting_team := (v_state->>'batting_team_id')::uuid;

  if v_striker is null or v_non_striker is null or v_bowler is null or v_batting_team is null then
    raise exception 'Select valid players before scoring';
  end if;
  if p_is_wicket then
    if p_wicket_type is null or p_wicket_type not in ('bowled','caught','lbw','run_out','stumped','hit_wicket','obstructing','hit_twice')
       or p_dismissed_player_id is null or p_dismissed_player_id not in (v_striker, v_non_striker) then
      raise exception 'Invalid wicket or dismissed batter';
    end if;
    if (p_delivery_type = 'no_ball' or coalesce((v_prev_state->>'free_hit')::boolean, false))
       and p_wicket_type not in ('run_out','obstructing','hit_twice') then
      raise exception 'Dismissal not permitted on a no-ball or free hit';
    end if;
    if p_delivery_type = 'wide' and p_wicket_type not in ('run_out','stumped','hit_wicket','obstructing') then
      raise exception 'Dismissal not permitted on a wide';
    end if;
    if p_wicket_type not in ('run_out','obstructing') and p_dismissed_player_id <> v_striker then
      raise exception 'Only the striker can be dismissed this way';
    end if;
  end if;

  -- ---- apply delivery-type rules ----
  if p_delivery_type = 'run' then
    v_is_legal := true;
    v_bat_runs := coalesce(p_runs, 0);
    v_bowler_runs := v_bat_runs;
    v_rotate := (v_bat_runs % 2) = 1;
    v_state := jsonb_set(v_state, array['batters', v_striker::text, 'runs'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'runs'])::int,0) + v_bat_runs));
    v_state := jsonb_set(v_state, array['batters', v_striker::text, 'balls'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'balls'])::int,0) + 1));
    if v_bat_runs = 4 then
      v_state := jsonb_set(v_state, array['batters', v_striker::text, 'fours'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'fours'])::int,0) + 1));
    elsif v_bat_runs = 6 then
      v_state := jsonb_set(v_state, array['batters', v_striker::text, 'sixes'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'sixes'])::int,0) + 1));
    end if;
    v_state := jsonb_set(v_state, array['bowlers', v_bowler::text, 'balls'], to_jsonb(coalesce((v_state#>>array['bowlers', v_bowler::text, 'balls'])::int,0) + 1));
    v_state := jsonb_set(v_state, array['bowlers', v_bowler::text, 'runs'], to_jsonb(coalesce((v_state#>>array['bowlers', v_bowler::text, 'runs'])::int,0) + v_bowler_runs));

  elsif p_delivery_type = 'wide' then
    v_is_legal := false;
    v_extra_team_runs := 1 + coalesce(p_runs, 0);
    v_bowler_runs := v_extra_team_runs;
    v_rotate := (coalesce(p_runs, 0) % 2) = 1;
    v_state := jsonb_set(v_state, array['extras', 'wide'], to_jsonb(coalesce((v_state#>>array['extras','wide'])::int,0) + v_extra_team_runs));
    v_state := jsonb_set(v_state, array['bowlers', v_bowler::text, 'runs'], to_jsonb(coalesce((v_state#>>array['bowlers', v_bowler::text, 'runs'])::int,0) + v_bowler_runs));

  elsif p_delivery_type = 'no_ball' then
    v_is_legal := false;
    v_bat_runs := coalesce(p_runs, 0);
    v_extra_team_runs := 1;
    v_bowler_runs := 1 + v_bat_runs;
    v_rotate := (v_bat_runs % 2) = 1;
    v_state := jsonb_set(v_state, array['extras', 'no_ball'], to_jsonb(coalesce((v_state#>>array['extras','no_ball'])::int,0) + 1));
    v_state := jsonb_set(v_state, array['batters', v_striker::text, 'runs'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'runs'])::int,0) + v_bat_runs));
    v_state := jsonb_set(v_state, array['batters', v_striker::text, 'balls'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'balls'])::int,0) + 1));
    if v_bat_runs = 4 then
      v_state := jsonb_set(v_state, array['batters', v_striker::text, 'fours'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'fours'])::int,0) + 1));
    elsif v_bat_runs = 6 then
      v_state := jsonb_set(v_state, array['batters', v_striker::text, 'sixes'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'sixes'])::int,0) + 1));
    end if;
    v_state := jsonb_set(v_state, array['bowlers', v_bowler::text, 'runs'], to_jsonb(coalesce((v_state#>>array['bowlers', v_bowler::text, 'runs'])::int,0) + v_bowler_runs));
    v_state := jsonb_set(v_state, '{free_hit}', 'true'::jsonb);

  elsif p_delivery_type in ('bye', 'leg_bye') then
    v_is_legal := true;
    v_extra_team_runs := coalesce(p_runs, 0);
    v_rotate := (v_extra_team_runs % 2) = 1;
    v_state := jsonb_set(v_state, array['extras', p_delivery_type], to_jsonb(coalesce((v_state#>>array['extras', p_delivery_type])::int,0) + v_extra_team_runs));
    v_state := jsonb_set(v_state, array['batters', v_striker::text, 'balls'], to_jsonb(coalesce((v_state#>>array['batters', v_striker::text, 'balls'])::int,0) + 1));
    v_state := jsonb_set(v_state, array['bowlers', v_bowler::text, 'balls'], to_jsonb(coalesce((v_state#>>array['bowlers', v_bowler::text, 'balls'])::int,0) + 1));
    if p_delivery_type = 'run' then null; end if; -- (no-op, kept for clarity of branch list)
  end if;

  if v_is_legal then
    v_state := jsonb_set(v_state, '{free_hit}', 'false'::jsonb);
  end if;

  v_total_delivery_runs := v_bat_runs + v_extra_team_runs;
  v_state := jsonb_set(v_state, '{runs}', to_jsonb(coalesce((v_state->>'runs')::int,0) + v_total_delivery_runs));

  -- ---- wicket ----
  if p_is_wicket then
    if p_wicket_type is null or p_dismissed_player_id is null then
      raise exception 'Wicket type and dismissed player are required';
    end if;
    v_state := jsonb_set(v_state, '{wickets}', to_jsonb(coalesce((v_state->>'wickets')::int,0) + 1));
    v_state := jsonb_set(v_state, array['batters', p_dismissed_player_id::text, 'out'], 'true'::jsonb);
    if p_wicket_type in ('bowled', 'caught', 'lbw', 'stumped', 'hit_wicket') then
      v_state := jsonb_set(v_state, array['bowlers', v_bowler::text, 'wickets'], to_jsonb(coalesce((v_state#>>array['bowlers', v_bowler::text, 'wickets'])::int,0) + 1));
    end if;
    -- open the striker/non-striker slot the dismissed batter occupied
    if p_dismissed_player_id = v_striker then
      v_state := jsonb_set(v_state, '{striker_id}', 'null'::jsonb);
    else
      v_state := jsonb_set(v_state, '{non_striker_id}', 'null'::jsonb);
    end if;
    v_state := jsonb_set(v_state, '{awaiting_new_batter}', 'true'::jsonb);
  end if;

  -- ---- over / ball tracking + strike rotation (only on legal deliveries) ----
  if v_is_legal then
    v_state := jsonb_set(v_state, '{ball}', to_jsonb(coalesce((v_state->>'ball')::int,0) + 1));
  end if;

  v_ball_label := (v_state->>'over') || '.' || greatest(coalesce((v_state->>'ball')::int,0), 0);

  if v_rotate and not p_is_wicket then
    v_state := jsonb_set(
      jsonb_set(v_state, '{striker_id}', coalesce(v_state->'non_striker_id', 'null'::jsonb)),
      '{non_striker_id}', coalesce(v_prev_state->'striker_id', 'null'::jsonb)
    );
  end if;

  if v_is_legal and coalesce((v_state->>'ball')::int,0) >= 6 then
    v_state := jsonb_set(v_state, '{over}', to_jsonb(coalesce((v_state->>'over')::int,0) + 1));
    v_state := jsonb_set(v_state, '{ball}', '0'::jsonb);
    v_state := jsonb_set(v_state, '{current_over_balls}', '[]'::jsonb);
    v_state := jsonb_set(v_state, '{awaiting_new_bowler}', 'true'::jsonb);
    -- end of over: ends change regardless of the last ball's run parity
    v_state := jsonb_set(
        jsonb_set(v_state, '{striker_id}', coalesce(v_state->'non_striker_id', 'null'::jsonb)),
        '{non_striker_id}', coalesce(v_state->'striker_id', 'null'::jsonb)
      );
  else
    v_state := jsonb_set(
      v_state,
      '{current_over_balls}',
      coalesce(v_state->'current_over_balls', '[]'::jsonb) || jsonb_build_object(
        'label', v_ball_label, 'runs', v_total_delivery_runs, 'type', p_delivery_type, 'wicket', p_is_wicket
      )
    );
  end if;

  -- all-out check
  if (select count(*) from jsonb_object_keys(v_state->'batters') k where (v_state#>>array['batters', k, 'out'])::boolean is true) + 1
     >= (select count(distinct id) from public.players where team_id = v_batting_team and deleted_at is null) then
    v_state := jsonb_set(v_state, '{innings_complete}', 'true'::jsonb);
  end if;
  if (v_state->>'total_overs') is not null and (v_state->>'over')::numeric >= (v_state->>'total_overs')::numeric then
    v_state := jsonb_set(v_state, '{innings_complete}', 'true'::jsonb);
  end if;

  if (v_state->>'target') is not null and (v_state->>'runs')::int >= (v_state->>'target')::int then
    v_state := jsonb_set(v_state, '{innings_complete}', 'true'::jsonb);
  end if;
  v_scoring_team_label := case when v_batting_team = v_home_team_id then 'home' else 'away' end;

  update public.live_scores
    set sport_state = v_state, last_updated_by = auth.uid(), updated_at = now(),
        home_score = case when v_scoring_team_label = 'home' then (v_state->>'runs')::int else home_score end,
        away_score = case when v_scoring_team_label = 'away' then (v_state->>'runs')::int else away_score end
  where match_id = p_match_id;

  update public.matches m
    set home_score = ls.home_score, away_score = ls.away_score
    from public.live_scores ls
    where ls.match_id = p_match_id and m.id = p_match_id;

  insert into public.match_events (
    match_id, team_id, player_id, event_type, description, value, score_delta, scoring_team, created_by, metadata
  ) values (
    p_match_id, v_batting_team, v_striker, 'cricket_delivery',
    v_ball_label || ' · ' || p_delivery_type || case when p_is_wicket then ' · WICKET' else '' end,
    v_total_delivery_runs, v_total_delivery_runs, v_scoring_team_label, auth.uid(),
    jsonb_build_object(
      'delivery_type', p_delivery_type, 'runs', p_runs, 'is_wicket', p_is_wicket,
      'wicket_type', p_wicket_type, 'dismissed_player_id', p_dismissed_player_id, 'fielder_id', p_fielder_id,
      'ball_label', v_ball_label, 'previous_state', v_prev_state
    )
  ) returning id into v_event_id;

  return jsonb_build_object('event_id', v_event_id, 'state', v_state);
end;
$function$;

-- SECURITY DEFINER RPCs must not be callable anonymously.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as signature from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and
      (p.proname like 'admin\_%' escape '\' or p.proname in
      ('invite_tournament_staff','log_match_event_atomic','undo_match_event','record_cricket_toss',
       'start_cricket_innings','log_cricket_delivery','undo_cricket_delivery',
       'select_cricket_batter','select_cricket_bowler','swap_cricket_strike','organizer_dashboard_stats'))
  loop
    execute format('revoke execute on function %s from public, anon', f.signature);
    execute format('grant execute on function %s to authenticated', f.signature);
  end loop;
end;
$$;
