-- Paired with PlayersPage.tsx; deploy together following a database backup.
create table public.player_private_contacts (
  player_id uuid primary key references public.players(id) on delete cascade,
  email citext,
  phone text,
  emergency_contact_name text,
  emergency_contact_phone text
);
insert into public.player_private_contacts (player_id,email,phone,emergency_contact_name,emergency_contact_phone)
select id,email,phone,emergency_contact_name,emergency_contact_phone from public.players
where email is not null or phone is not null or emergency_contact_name is not null or emergency_contact_phone is not null;
alter table public.player_private_contacts enable row level security;
revoke all on public.player_private_contacts from public, anon;
grant select, insert, update, delete on public.player_private_contacts to authenticated;
grant all on public.player_private_contacts to service_role;
create policy player_private_contacts_staff on public.player_private_contacts
for all to authenticated using (
  public.current_role_name() in ('organizer','manager') and exists (
    select 1 from public.players p join public.teams t on t.id=p.team_id
    where p.id=player_id and public.is_tournament_staff(t.tournament_id)
  )
) with check (
  public.current_role_name() in ('organizer','manager') and exists (
    select 1 from public.players p join public.teams t on t.id=p.team_id
    where p.id=player_id and public.is_tournament_staff(t.tournament_id)
  )
);
create policy player_private_contacts_admin on public.player_private_contacts
for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- Removed only after copying the existing data above, in the same migration.
alter table public.players drop column email, drop column phone,
  drop column emergency_contact_name, drop column emergency_contact_phone;
