-- Additive: preserves all existing tournament colours, layouts, custom sections and data.
alter table public.website_themes add column if not exists design_options jsonb not null default '{}'::jsonb;
alter table public.custom_themes add column if not exists design_options jsonb not null default '{}'::jsonb;
alter table public.custom_themes add column if not exists theme_mode text not null default 'auto' check (theme_mode in ('light','dark','auto'));
alter table public.website_themes alter column primary_color set default '#B8F34A';
alter table public.website_themes alter column secondary_color set default '#145D4A';
alter table public.website_themes alter column accent_color set default '#44D7AC';
alter table public.website_themes alter column font_heading set default 'Space Grotesk';
-- Existing default section arrays are upgraded in the renderer, never overwritten.
alter table public.site_settings alter column homepage_sections set default '[{"key":"hero","visible":true},{"key":"quick_stats","visible":true},{"key":"live_matches","visible":true},{"key":"upcoming_matches","visible":true},{"key":"standings","visible":true},{"key":"latest_results","visible":true},{"key":"featured_teams","visible":true},{"key":"leaders","visible":true},{"key":"featured_players","visible":true},{"key":"rounds","visible":true},{"key":"news","visible":true},{"key":"gallery","visible":true},{"key":"sponsors","visible":true},{"key":"streams","visible":true}]'::jsonb;
-- Football is a supported Scorio sport. Repair the inactive setting on upgraded installations.
update public.sports set status='active' where slug='football' and status='inactive';

create or replace function public.save_tournament_website(p_tournament_id uuid,p_theme jsonb,p_site jsonb,p_seo jsonb)
returns void language plpgsql security invoker set search_path=public
as $$
begin
  if not public.can_manage_tournament(p_tournament_id) then raise exception 'Not authorized to edit this tournament website'; end if;
  if not (p_theme->>'primary_color' ~ '^#[0-9a-fA-F]{6}$' and p_theme->>'secondary_color' ~ '^#[0-9a-fA-F]{6}$' and p_theme->>'accent_color' ~ '^#[0-9a-fA-F]{6}$') then raise exception 'Invalid theme colour'; end if;
  if jsonb_typeof(p_site->'homepage_sections') <> 'array' then raise exception 'Invalid homepage sections'; end if;
  if p_theme ? 'design_options' and coalesce(jsonb_typeof(p_theme->'design_options'),'') <> 'object' then raise exception 'Invalid design options'; end if;
  if p_theme ? 'theme_mode' and coalesce(p_theme->>'theme_mode','') not in ('light','dark','auto') then raise exception 'Invalid appearance'; end if;
  if p_theme->'design_options' ? 'preset' and coalesce(p_theme->'design_options'->>'preset','') not in ('elite','classic','arena','minimal') then raise exception 'Invalid design preset'; end if;
  if p_theme->'design_options' ? 'card_style' and coalesce(p_theme->'design_options'->>'card_style','') not in ('rounded','sharp','soft') then raise exception 'Invalid card style'; end if;
  if p_theme->'design_options' ? 'hero_style' and coalesce(p_theme->'design_options'->>'hero_style','') not in ('split','banner','compact') then raise exception 'Invalid hero style'; end if;
  if p_theme->'design_options' ? 'nav_style' and coalesce(p_theme->'design_options'->>'nav_style','') not in ('tabs','inline') then raise exception 'Invalid navigation style'; end if;
  if coalesce(p_theme->'design_options'->>'background_color','') !~ '^(#[0-9a-fA-F]{6})?$' then raise exception 'Invalid background colour'; end if;
  if coalesce(p_theme->'design_options'->>'banner_url','') !~ '^(https?://[^[:space:]]+)?$' then raise exception 'Invalid banner URL'; end if;
  insert into website_themes(tournament_id,primary_color,secondary_color,accent_color,font_heading,font_body,dark_mode_enabled,layout_variant,theme_mode,design_options)
    values(p_tournament_id,p_theme->>'primary_color',p_theme->>'secondary_color',p_theme->>'accent_color',p_theme->>'font_heading',p_theme->>'font_body',(p_theme->>'dark_mode_enabled')::boolean,p_theme->>'layout_variant',coalesce(p_theme->>'theme_mode','auto'),coalesce(p_theme->'design_options','{}'::jsonb))
    on conflict(tournament_id) do update set primary_color=excluded.primary_color,secondary_color=excluded.secondary_color,accent_color=excluded.accent_color,font_heading=excluded.font_heading,font_body=excluded.font_body,dark_mode_enabled=excluded.dark_mode_enabled,layout_variant=excluded.layout_variant,theme_mode=coalesce(p_theme->>'theme_mode',website_themes.theme_mode),design_options=case when p_theme ? 'design_options' then excluded.design_options else website_themes.design_options end;
  insert into site_settings(tournament_id,site_title,tagline,show_sponsors,show_gallery,show_news,show_live_stream,footer_text,homepage_sections)
    values(p_tournament_id,nullif(p_site->>'site_title',''),nullif(p_site->>'tagline',''),(p_site->>'show_sponsors')::boolean,(p_site->>'show_gallery')::boolean,(p_site->>'show_news')::boolean,(p_site->>'show_live_stream')::boolean,nullif(p_site->>'footer_text',''),p_site->'homepage_sections')
    on conflict(tournament_id) do update set site_title=excluded.site_title,tagline=excluded.tagline,show_sponsors=excluded.show_sponsors,show_gallery=excluded.show_gallery,show_news=excluded.show_news,show_live_stream=excluded.show_live_stream,footer_text=excluded.footer_text,homepage_sections=excluded.homepage_sections;
  insert into seo_settings(tournament_id,meta_title,meta_description) values(p_tournament_id,nullif(p_seo->>'meta_title',''),nullif(p_seo->>'meta_description',''))
    on conflict(tournament_id) do update set meta_title=excluded.meta_title,meta_description=excluded.meta_description;
end $$;
revoke execute on function public.save_tournament_website(uuid,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.save_tournament_website(uuid,jsonb,jsonb,jsonb) to authenticated;
