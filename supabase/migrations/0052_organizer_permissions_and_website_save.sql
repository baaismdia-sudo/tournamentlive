-- Management writes are separate from scorekeeping. An expired rental stays
-- readable to its owner, but no longer permits tournament edits/scoring.
create or replace function public.can_modify_tournament(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_tournament_staff(p_tournament_id) and exists (
    select 1 from public.tournaments t where t.id = p_tournament_id
      and t.deleted_at is null and t.status not in ('archived','suspended')
      and (t.rental_ends_at is null or t.rental_ends_at > now())
  );
$$;
create or replace function public.can_manage_tournament(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.is_super_admin() or
    (coalesce(public.current_role_name() in ('organizer','manager'),false)
     and public.can_modify_tournament(p_tournament_id));
$$;
create or replace function public.is_tournament_scorekeeper(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce(public.current_role_name() in ('scorekeeper','manager','organizer'),false)
    and public.can_modify_tournament(p_tournament_id);
$$;
create or replace function public.is_tournament_commentator(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select coalesce(public.current_role_name() in ('commentator','manager','organizer'),false)
    and public.can_modify_tournament(p_tournament_id);
$$;
-- Preserve existing select policies and layer a restrictive check on writes.
do $$
declare t text; expr text; cmd text;
begin
  foreach t in array ARRAY['tournament_settings','website_themes','site_settings','seo_settings','domains','custom_domains','groups','teams','fixtures','standings','sponsors','gallery','news','testimonials','faq','advertisements','custom_pages','navigation_menus','tournament_downloads','live_streams','announcements','forms'] loop
    expr := 'public.can_manage_tournament(tournament_id)';
    foreach cmd in array ARRAY['insert','update','delete'] loop
      execute format('create policy scorio_manage_%s on public.%I as restrictive for %s to authenticated %s',cmd,t,cmd,
        case cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
    end loop;
  end loop;
  foreach t in array ARRAY['players','player_private_contacts','navigation_items','form_fields'] loop
    expr := case t 
      when 'players' then 'exists (select 1 from public.teams t where t.id = team_id and public.can_manage_tournament(t.tournament_id))'
      when 'player_private_contacts' then 'exists (select 1 from public.players p join public.teams t on t.id=p.team_id where p.id=player_id and public.can_manage_tournament(t.tournament_id))'
      when 'navigation_items' then 'exists (select 1 from public.navigation_menus m where m.id=menu_id and public.can_manage_tournament(m.tournament_id))'
      when 'form_fields' then 'exists (select 1 from public.forms f where f.id=form_id and public.can_manage_tournament(f.tournament_id))' end;
    foreach cmd in array ARRAY['insert','update','delete'] loop
      execute format('create policy scorio_manage_%s on public.%I as restrictive for %s to authenticated %s',cmd,t,cmd,
        case cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
    end loop;
  end loop;
end $$;
create policy scorio_manage_update on public.tournaments as restrictive for update to authenticated using (public.can_manage_tournament(id)) with check (public.can_manage_tournament(id));
create policy scorio_manage_insert on public.matches as restrictive for insert to authenticated with check (public.can_manage_tournament(tournament_id));
create policy scorio_manage_delete on public.matches as restrictive for delete to authenticated using (public.can_manage_tournament(tournament_id));
create policy scorio_score_update on public.matches as restrictive for update to authenticated using (public.is_super_admin() or public.is_tournament_scorekeeper(tournament_id)) with check (public.is_super_admin() or public.is_tournament_scorekeeper(tournament_id));
do $$
declare t text; expr text; cmd text;
begin
  foreach t in array ARRAY['match_events','live_scores','commentary'] loop
    expr := 'exists (select 1 from public.matches m where m.id=match_id and (public.is_super_admin() or public.is_tournament_scorekeeper(m.tournament_id)'||case when t='commentary' then ' or public.is_tournament_commentator(m.tournament_id)' else '' end||'))';
    foreach cmd in array ARRAY['insert','update','delete'] loop
      execute format('create policy scorio_score_%s on public.%I as restrictive for %s to authenticated %s',cmd,t,cmd,
        case cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
    end loop;
  end loop;
end $$;

-- Atomic website save. Explicit column lists preserve advanced branding &
-- SEO options managed by their own pages. The caller's RLS applies.
create or replace function public.save_tournament_website(p_tournament_id uuid,p_theme jsonb,p_site jsonb,p_seo jsonb)
returns void language plpgsql security invoker set search_path=public
as $$
begin
  if not public.can_manage_tournament(p_tournament_id) then raise exception 'Not authorized to edit this tournament website'; end if;
  if not (p_theme->>'primary_color' ~ '^#[0-9a-fA-F]{6}$' and p_theme->>'secondary_color' ~ '^#[0-9a-fA-F]{6}$' and p_theme->>'accent_color' ~ '^#[0-9a-fA-F]{6}$') then raise exception 'Invalid theme colour'; end if;
  if jsonb_typeof(p_site->'homepage_sections') <> 'array' then raise exception 'Invalid homepage sections'; end if;
  insert into website_themes(tournament_id,primary_color,secondary_color,accent_color,font_heading,font_body,dark_mode_enabled,layout_variant)
    values(p_tournament_id,p_theme->>'primary_color',p_theme->>'secondary_color',p_theme->>'accent_color',p_theme->>'font_heading',p_theme->>'font_body',(p_theme->>'dark_mode_enabled')::boolean,p_theme->>'layout_variant')
    on conflict(tournament_id) do update set primary_color=excluded.primary_color,secondary_color=excluded.secondary_color,accent_color=excluded.accent_color,font_heading=excluded.font_heading,font_body=excluded.font_body,dark_mode_enabled=excluded.dark_mode_enabled,layout_variant=excluded.layout_variant;
  insert into site_settings(tournament_id,site_title,tagline,show_sponsors,show_gallery,show_news,show_live_stream,footer_text,homepage_sections)
    values(p_tournament_id,nullif(p_site->>'site_title',''),nullif(p_site->>'tagline',''),(p_site->>'show_sponsors')::boolean,(p_site->>'show_gallery')::boolean,(p_site->>'show_news')::boolean,(p_site->>'show_live_stream')::boolean,nullif(p_site->>'footer_text',''),p_site->'homepage_sections')
    on conflict(tournament_id) do update set site_title=excluded.site_title,tagline=excluded.tagline,show_sponsors=excluded.show_sponsors,show_gallery=excluded.show_gallery,show_news=excluded.show_news,show_live_stream=excluded.show_live_stream,footer_text=excluded.footer_text,homepage_sections=excluded.homepage_sections;
  insert into seo_settings(tournament_id,meta_title,meta_description) values(p_tournament_id,nullif(p_seo->>'meta_title',''),nullif(p_seo->>'meta_description',''))
    on conflict(tournament_id) do update set meta_title=excluded.meta_title,meta_description=excluded.meta_description;
end $$;
revoke execute on function public.save_tournament_website(uuid,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.save_tournament_website(uuid,jsonb,jsonb,jsonb) to authenticated;

-- Only track actual published tournament pages, with bounded fields and
-- no personal identifiers. This is still client-side approximate analytics.
create policy scorio_page_view_validation on public.page_views as restrictive for insert to anon,authenticated
with check (public.is_super_admin() or (tournament_id is not null and public.is_publicly_visible_tournament(tournament_id) and length(path) between 1 and 500 and length(session_id) between 1 and 100 and device in ('mobile','desktop') and referrer is null and country is null and browser is null and os is null and created_at between now()-interval '5 minutes' and now()+interval '1 minute'));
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

  if not public.can_manage_tournament(p_tournament_id) or public.current_role_name() not in ('organizer','manager') then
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

-- Preserve the information previously collected but discarded by the wizard.
alter table public.tournament_settings add column if not exists registration_starts_at timestamptz;
alter table public.tournament_settings add column if not exists country text;
alter table public.tournament_settings add column if not exists state text;
alter table public.tournament_settings add column if not exists city text;
alter table public.tournament_settings add column if not exists venue text;
alter table public.tournament_settings add column if not exists google_maps_url text;
alter table public.tournament_settings add column if not exists requested_format text;

create or replace function public.create_tournament_with_settings(p_payload jsonb)
returns public.tournaments language plpgsql security invoker set search_path=public
as $$
declare t public.tournaments; tz text := coalesce(nullif(p_payload->>'timezone',''),'Asia/Kolkata'); fmt text:=p_payload->>'format';
begin
  if not coalesce(public.current_role_name()='organizer',false) then raise exception 'Only organizers can create tournaments'; end if;
  if nullif(trim(p_payload->>'name'),'') is null or nullif(p_payload->>'sport','') is null then raise exception 'Tournament name and sport are required'; end if;
  if not coalesce(p_payload->>'slug' ~ '^[a-z0-9]+(-[a-z0-9]+)*$',false) or length(p_payload->>'slug') > 63 then raise exception 'Invalid tournament website slug'; end if;
  if not exists(select 1 from pg_timezone_names where name=tz) then raise exception 'Invalid time zone'; end if;
  if fmt not in ('league','knockout','round_robin','groups_knockout','double_elimination','custom') then raise exception 'Invalid format'; end if;
  if nullif(p_payload->>'startsAt','')::date > nullif(p_payload->>'endsAt','')::date or nullif(p_payload->>'registrationStart','')::date > nullif(p_payload->>'registrationEnd','')::date then raise exception 'Start date must be before end date'; end if;
  insert into tournaments(organizer_id,rental_plan_id,name,slug,sport,description,status,season,logo_url,cover_image_url,is_public,timezone,starts_at,ends_at)
    values(auth.uid(),nullif(p_payload->>'rentalPlanId','')::uuid,trim(p_payload->>'name'),p_payload->>'slug',p_payload->>'sport',nullif(p_payload->>'description',''),'draft',nullif(p_payload->>'season',''),nullif(p_payload->>'logoUrl',''),nullif(p_payload->>'bannerUrl',''),coalesce((p_payload->>'isPublic')::boolean,true),tz,nullif(p_payload->>'startsAt','')::timestamp at time zone tz,nullif(p_payload->>'endsAt','')::timestamp at time zone tz)
    returning * into t;
  insert into tournament_settings(tournament_id,format,requested_format,registration_open,registration_starts_at,registration_deadline,country,state,city,venue,google_maps_url)
    values(t.id,case when fmt in ('double_elimination','custom') then 'knockout' else fmt end,fmt,true,nullif(p_payload->>'registrationStart','')::timestamp at time zone tz,nullif(p_payload->>'registrationEnd','')::timestamp at time zone tz,nullif(p_payload->>'country',''),nullif(p_payload->>'state',''),nullif(p_payload->>'city',''),nullif(p_payload->>'venue',''),nullif(p_payload->>'googleMapsUrl',''));
  insert into website_themes(tournament_id,primary_color,secondary_color,font_heading,font_body)
    values(t.id,p_payload->>'primaryColor',p_payload->>'secondaryColor',p_payload->>'fontHeading',p_payload->>'fontBody');
  insert into site_settings(tournament_id,site_title) values(t.id,t.name);
  insert into seo_settings(tournament_id,meta_title,meta_description) values(t.id,coalesce(nullif(p_payload->>'seoTitle',''),t.name),coalesce(nullif(p_payload->>'seoDescription',''),t.description));
  insert into domains(tournament_id,subdomain) values(t.id,t.slug);
  return t;
end $$;
revoke execute on function public.create_tournament_with_settings(jsonb) from public, anon;
grant execute on function public.create_tournament_with_settings(jsonb) to authenticated;
