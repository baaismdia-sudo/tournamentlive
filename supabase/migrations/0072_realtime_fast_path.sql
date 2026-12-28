-- Public settings projection: only keys already anonymously readable through RLS.
-- Never publish system_settings itself (it also contains private configuration).
lock table public.system_settings in share row exclusive mode;
alter table public.platform_update_signals add column if not exists public_settings jsonb;
update public.platform_update_signals set public_settings = coalesce((
  select jsonb_object_agg(key,value) from public.system_settings where key = any(array[
    'brand_overrides','website_name','logo_url','favicon_url','primary_color','secondary_color','accent_color',
    'contact_email','contact_phone','whatsapp_number','social_links','registration_enabled','google_login_enabled',
    'maintenance_mode','announcement_bar','marketing_content','marketing_demo',
    'default_language','default_timezone','default_currency','seo_defaults'
  ])
), '{}'::jsonb) where scope='settings';

create or replace function public.bump_platform_update_signal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s text;
  old_key text;
  new_key text;
  patch jsonb := '{}'::jsonb;
  allowed constant text[] := array['brand_overrides','website_name','logo_url','favicon_url','primary_color','secondary_color','accent_color','contact_email','contact_phone','whatsapp_number','social_links','registration_enabled','google_login_enabled','maintenance_mode','announcement_bar','marketing_content','marketing_demo','default_language','default_timezone','default_currency','seo_defaults'];
begin
  if TG_TABLE_NAME='system_settings' then
    if TG_OP <> 'INSERT' then if OLD.key=any(allowed) then old_key:=OLD.key; end if; end if;
    if TG_OP <> 'DELETE' then if NEW.key=any(allowed) then new_key:=NEW.key; patch:=jsonb_build_object(NEW.key,NEW.value); end if; end if;
    if old_key is null and new_key is null then return null; end if;
    if TG_OP='UPDATE' then if OLD.value is not distinct from NEW.value and OLD.key=NEW.key then return null; end if; end if;
    -- Atomic patch under the revision-row lock; concurrent saves of different keys cannot overwrite each other.
    update public.platform_update_signals set revision=revision+1,
      public_settings=(coalesce(public_settings,'{}'::jsonb)-coalesce(old_key,'')) || patch
      where scope='settings';
    return null;
  elsif TG_TABLE_NAME='marketing_reviews' then
    if TG_OP='INSERT' then if NEW.status<>'published' then return null; end if;
    elsif TG_OP='DELETE' then if OLD.status<>'published' then return null; end if;
    else if OLD.status<>'published' and NEW.status<>'published' then return null; end if;
    end if;
    s:=TG_TABLE_NAME;
  else s:=TG_TABLE_NAME;
  end if;
  update public.platform_update_signals set revision=revision+1 where scope=s;
  return null;
end $$;
revoke all on function public.bump_platform_update_signal() from public,anon,authenticated;
-- Match list and ordered timeline reads use these filters on every sport.
create index if not exists idx_matches_tournament_status_schedule on public.matches(tournament_id,status,scheduled_at);
create index if not exists idx_matches_tournament_status_end on public.matches(tournament_id,status,ended_at desc);
create index if not exists idx_match_events_match_created on public.match_events(match_id,created_at);
create index if not exists idx_commentary_match_created on public.commentary(match_id,created_at desc);
