-- Keep automatic standings calculations intact, but remove publicly callable
-- write access to the unrestricted internal SECURITY DEFINER routine.
create schema if not exists scorio_internal;
revoke all on schema scorio_internal from public, anon, authenticated;
alter function public.recalculate_standings(uuid) set schema scorio_internal;
revoke all on function scorio_internal.recalculate_standings(uuid) from public, anon, authenticated;

create function public.recalculate_standings(p_tournament_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.uid() is null or not coalesce(public.can_manage_tournament(p_tournament_id),false) then
    raise exception 'Not authorized to recalculate this tournament' using errcode='42501';
  end if;
  perform scorio_internal.recalculate_standings(p_tournament_id);
end;
$$;
revoke all on function public.recalculate_standings(uuid) from public,anon;
grant execute on function public.recalculate_standings(uuid) to authenticated;

create or replace function public.trg_recalculate_standings_on_match_complete()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if (tg_op = 'UPDATE' and new.status = 'completed' and (old.status is distinct from 'completed' or old.home_score is distinct from new.home_score or old.away_score is distinct from new.away_score))
     or (tg_op = 'INSERT' and new.status = 'completed') then
    perform scorio_internal.recalculate_standings(new.tournament_id);
  end if;
  return new;
end;
$$;

-- Trigger functions are invoked by their database triggers, never by clients.
revoke execute on function public.apply_event_statistics(),public.guard_profile_update(),public.guard_tournament_rental(),public.handle_new_auth_user(),public.log_audit_event(),public.set_updated_at(),public.trg_recalculate_standings_on_match_complete() from public,anon,authenticated;
-- Analytics is currently only used by signed-in organizer/admin pages.
revoke execute on function public.get_page_view_stats(uuid,integer) from public,anon;
grant execute on function public.get_page_view_stats(uuid,integer) to authenticated;
