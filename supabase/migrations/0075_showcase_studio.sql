-- Separate private drafts from explicitly published tournament content.
create table public.scorio_poster_templates (
 id uuid primary key default gen_random_uuid(), name text not null check(length(name) between 1 and 120),
 category text not null, style integer not null check(style between 0 and 7),
 accent text not null check(accent ~ '^#[0-9a-fA-F]{6}$'), background text not null check(background ~ '^#[0-9a-fA-F]{6}$'),
 image_url text, premium boolean not null default false, active boolean not null default true
);
alter table public.scorio_poster_templates enable row level security;
revoke all on public.scorio_poster_templates from anon,authenticated;
grant select,insert,update,delete on public.scorio_poster_templates to authenticated;
create policy template_read on public.scorio_poster_templates for select to authenticated using(active or public.is_super_admin());
create policy template_admin on public.scorio_poster_templates for all to authenticated using(public.is_super_admin()) with check(public.is_super_admin());
create table public.tournament_showcase (
 id uuid primary key default gen_random_uuid(), tournament_id uuid not null references public.tournaments(id) on delete cascade,
 kind text not null check(kind in ('poster','award','hero','plan')), title text not null check(length(title) between 1 and 150),
 published boolean not null default false, data jsonb not null default '{}' check(jsonb_typeof(data)='object' and octet_length(data::text)<100000),
 updated_at timestamptz not null default now()
);
create index showcase_lookup on public.tournament_showcase(tournament_id,kind,published);
create unique index showcase_single_hero on public.tournament_showcase(tournament_id) where kind='hero' and published;
create unique index showcase_single_plan on public.tournament_showcase(tournament_id) where kind='plan';
alter table public.tournament_showcase enable row level security;
revoke all on public.tournament_showcase from anon,authenticated;
grant select on public.tournament_showcase to anon,authenticated;
grant insert,update,delete on public.tournament_showcase to authenticated;
create policy showcase_public on public.tournament_showcase for select to anon,authenticated using(published and public.is_publicly_visible_tournament(tournament_id));
create policy showcase_staff on public.tournament_showcase for select to authenticated using(public.is_super_admin() or public.is_tournament_staff(tournament_id));
create policy showcase_write on public.tournament_showcase for all to authenticated
using(public.can_manage_tournament(tournament_id) and (public.is_super_admin() or public.tournament_rental_feature(tournament_id,case kind when 'plan' then 'fixtures' when 'hero' then 'hero_image' else 'standard_downloads' end)))
with check(public.can_manage_tournament(tournament_id) and (public.is_super_admin() or public.tournament_rental_feature(tournament_id,case kind when 'plan' then 'fixtures' when 'hero' then 'hero_image' else 'standard_downloads' end)));
-- Template access and feature choices remain under platform administration.
insert into public.scorio_poster_templates(name,category,style,accent,background,premium)
select s.name || ' · ' || c.category,c.category,s.style,s.accent,s.background,s.style>=4
from (values ('Royal Gold',0,'#eac56f','#15110c'),('Silver Elite',1,'#c9d6e6','#192638'),('Neon Arena',2,'#b6f544','#0d2117'),('Crimson',3,'#ff727a','#390f19'),('Minimal',4,'#172c25','#f3f2e9'),('Electric Blue',5,'#75baff','#11254b'),('Editorial',6,'#ffb681','#28201d'),('Stadium',7,'#e4d9ff','#211832')) s(name,style,accent,background)
cross join (values ('Champions'),('Runners-up'),('Matchday'),('Final result'),('Player award'),('Team introduction'),('Fixtures'),('Standings'),('Lineup'),('Sponsor'),('Tournament announcement'),('Custom')) c(category);
alter publication supabase_realtime add table public.tournament_showcase;
create policy showcase_feature_check on public.tournament_showcase as restrictive for insert to authenticated
with check(public.is_super_admin() or (
 (kind <> 'poster' or ((not published or public.tournament_rental_feature(tournament_id,'advanced_downloads'))
 and (not exists(select 1 from public.scorio_poster_templates t where t.id::text=data->>'templateId' and t.premium) or public.tournament_rental_feature(tournament_id,'advanced_downloads'))))
));
create policy showcase_feature_update on public.tournament_showcase as restrictive for update to authenticated
with check(public.is_super_admin() or (
 (kind <> 'poster' or ((not published or public.tournament_rental_feature(tournament_id,'advanced_downloads'))
 and (not exists(select 1 from public.scorio_poster_templates t where t.id::text=data->>'templateId' and t.premium) or public.tournament_rental_feature(tournament_id,'advanced_downloads'))))
));
