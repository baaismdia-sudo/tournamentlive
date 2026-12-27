-- Invalidate public reads without publishing system_settings (contains credentials).
create table public.platform_update_signals (
  scope text primary key check (scope in ('settings','rental_plans','sports','faq','blog_posts','advertisements','marketing_reviews','testimonials')),
  revision bigint not null default 0
);
insert into public.platform_update_signals(scope) values
 ('settings'),('rental_plans'),('sports'),('faq'),('blog_posts'),('advertisements'),('marketing_reviews'),('testimonials');
alter table public.platform_update_signals enable row level security;
revoke all on public.platform_update_signals from anon, authenticated;
grant select on public.platform_update_signals to anon,authenticated;
create policy "public revision signals only" on public.platform_update_signals for select to anon,authenticated using (true);

-- The trigger is not a callable API, publishes a revision number only, and has a fixed search path.
create function public.bump_platform_update_signal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  k text;
  s text;
  allowed text[] := array['brand_overrides','website_name','logo_url','favicon_url','primary_color','secondary_color','accent_color','contact_email','contact_phone','whatsapp_number','social_links','registration_enabled','google_login_enabled','maintenance_mode','announcement_bar','marketing_content','marketing_demo'];
begin
  if TG_TABLE_NAME = 'system_settings' then
    if TG_OP = 'DELETE' then k := OLD.key; else k := NEW.key; end if;
    if not (k = any(allowed)) then return null; end if;
    if TG_OP = 'UPDATE' then
      if OLD.value is not distinct from NEW.value and OLD.key = NEW.key then return null; end if;
    end if;
    s := 'settings';
  elsif TG_TABLE_NAME = 'marketing_reviews' then
    if TG_OP = 'INSERT' then
      if NEW.status <> 'published' then return null; end if;
    elsif TG_OP = 'DELETE' then
      if OLD.status <> 'published' then return null; end if;
    else
      if OLD.status <> 'published' and NEW.status <> 'published' then return null; end if;
    end if;
    s := TG_TABLE_NAME;
  else
    s := TG_TABLE_NAME;
  end if;
  update public.platform_update_signals set revision = revision + 1 where scope = s;
  return null;
end $$;
revoke all on function public.bump_platform_update_signal() from public,anon,authenticated;
create trigger platform_signal_settings after insert or update or delete on public.system_settings
 for each row execute function public.bump_platform_update_signal();
create trigger platform_signal_marketing_reviews after insert or update or delete on public.marketing_reviews
 for each row execute function public.bump_platform_update_signal();
do $$
declare t text;
begin
 foreach t in array array['rental_plans','sports','faq','blog_posts','advertisements','testimonials'] loop
   execute format('create trigger platform_signal_content after insert or update or delete on public.%I for each statement execute function public.bump_platform_update_signal()',t);
 end loop;
end $$;
alter publication supabase_realtime add table public.platform_update_signals;
