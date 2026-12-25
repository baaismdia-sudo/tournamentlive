-- Website publication is independent of rental lifecycle.
create or replace function public.guard_organizer_website_visibility()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
begin
  if new.is_public is not distinct from old.is_public then return new; end if;
  -- Existing administrative suspension and trusted rental workflows remain intact.
  if current_user not in ('anon','authenticated') or public.is_super_admin() then return new; end if;
  if auth.uid() is distinct from old.organizer_id or public.current_role_name() is distinct from 'organizer' then
    raise exception 'Only the tournament organizer can change website visibility';
  end if;
  if old.status not in ('active','expiring') or new.status not in ('active','expiring')
    or old.deleted_at is not null or new.deleted_at is not null
    or old.rental_starts_at is null or old.rental_starts_at > now()
    or old.rental_ends_at is null or old.rental_ends_at <= now()
    or not exists (
      select 1 from public.subscriptions s
      where s.id=old.subscription_id and s.tournament_id=old.id
        and s.organizer_id=old.organizer_id and s.status='active'
        and s.starts_at<=now() and s.ends_at>now()
    ) then raise exception 'An active rental is required to change website visibility'; end if;
  return new;
end $$;
revoke execute on function public.guard_organizer_website_visibility() from public, anon, authenticated;
drop trigger if exists guard_organizer_website_visibility on public.tournaments;
create trigger guard_organizer_website_visibility before update of is_public on public.tournaments
for each row execute function public.guard_organizer_website_visibility();
