-- Auth is the canonical login-email source. Repair stale profile emails
-- and keep profiles synchronized only after Auth commits an email change.
update public.profiles p set email=u.email
from auth.users u
where p.id=u.id and u.email is not null and p.email::text is distinct from u.email;

create or replace function scorio_internal.sync_profile_auth_email()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.email is not null and new.email is distinct from old.email then
    update public.profiles set email=new.email where id=new.id;
  end if;
  return new;
end;
$$;
revoke all on function scorio_internal.sync_profile_auth_email() from public,anon,authenticated;
create trigger trg_sync_profile_auth_email after update of email on auth.users
for each row execute function scorio_internal.sync_profile_auth_email();
