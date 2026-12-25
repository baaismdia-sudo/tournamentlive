-- Non-destructive business tools and coupon validation.
alter table public.rental_enquiries add column if not exists coupon_code text, add column if not exists coupon_discount_cents bigint not null default 0, add column if not exists coupon_id uuid references public.coupons(id) on delete set null;
create or replace function public.apply_rental_coupon() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.coupons; amount bigint;
begin
 new.coupon_discount_cents:=0; new.coupon_id:=null;
 new.coupon_code:=nullif(upper(trim(new.coupon_code)),'');
 if new.coupon_code is null then return new; end if;
 select * into c from public.coupons where upper(code)=new.coupon_code for update;
 if not found or not coalesce(c.is_active,false) or (c.valid_from is not null and c.valid_from>now()) or (c.valid_until is not null and c.valid_until<now()) or (c.max_redemptions is not null and coalesce(c.times_redeemed,0)>=c.max_redemptions) then raise exception 'Coupon is invalid, inactive, expired or fully redeemed'; end if;
 if new.quoted_price_cents is null or new.quoted_price_cents<=0 then raise exception 'Coupon requires a priced rental plan'; end if;
 if c.discount_value<=0 or (c.discount_type='percentage' and c.discount_value>100) then raise exception 'Invalid coupon discount'; end if;
 if c.discount_type='fixed' and new.quoted_currency<>'INR' then raise exception 'Fixed coupons are available only for INR plans'; end if;
 amount:=least(new.quoted_price_cents, case when c.discount_type='percentage' then round(new.quoted_price_cents*c.discount_value/100)::bigint else round(c.discount_value*100)::bigint end);
 new.coupon_id:=c.id; new.coupon_discount_cents:=amount; new.quoted_price_cents:=new.quoted_price_cents-amount;
 update public.coupons set times_redeemed=coalesce(times_redeemed,0)+1 where id=c.id;
 return new;
end $$;
revoke execute on function public.apply_rental_coupon() from public,anon,authenticated;
drop trigger if exists zz_apply_rental_coupon on public.rental_enquiries;
create trigger zz_apply_rental_coupon before insert on public.rental_enquiries for each row execute function public.apply_rental_coupon();
create table if not exists public.business_ledger(id uuid primary key default gen_random_uuid(), entry_date date not null default current_date, kind text not null check(kind in ('income','expense')), amount_cents bigint not null check(amount_cents>0), description text not null check(length(trim(description))>0), created_at timestamptz not null default now());
alter table public.business_ledger enable row level security;
revoke all on public.business_ledger from anon,authenticated;
grant select,insert,update,delete on public.business_ledger to authenticated;
create policy business_ledger_admin on public.business_ledger for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create table if not exists public.organizer_email_outbox(id uuid primary key default gen_random_uuid(), notification_id uuid unique references public.notifications(id) on delete set null, recipient text not null, subject text not null, body text, status text not null default 'pending' check(status in ('pending','sending','sent','failed')), created_at timestamptz not null default now(), sent_at timestamptz, last_error text);
alter table public.organizer_email_outbox enable row level security;
revoke all on public.organizer_email_outbox from anon,authenticated;
grant select on public.organizer_email_outbox to authenticated;
create policy organizer_email_admin on public.organizer_email_outbox for select to authenticated using (public.is_super_admin());
create or replace function public.queue_organizer_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare subject_line text; body_line text;
begin
 if TG_OP='UPDATE' and new.status=old.status then return new; end if;
 if TG_TABLE_NAME='rental_enquiries' then
 subject_line:='Scorio rental request: '||replace(new.status::text,'_',' ');
 body_line:='Your rental request for '||coalesce(new.tournament_name,'your tournament')||' is '||replace(new.status::text,'_',' ')||'. Sign in to your Scorio dashboard to review the details.';
 else
 subject_line:='Scorio rental: '||replace(new.status::text,'_',' ');
 body_line:='Your rental status is '||replace(new.status::text,'_',' ')||'. Sign in to your Scorio dashboard to review your rental.';
 end if;
 insert into public.organizer_email_outbox(recipient,subject,body)
 select p.email::text,subject_line,body_line from public.profiles p join public.roles r on r.id=p.role_id where p.id=new.organizer_id and p.deleted_at is null and p.status='active' and r.name='organizer';
 return new;
end $$;
revoke execute on function public.queue_organizer_email() from public,anon,authenticated;
create trigger queue_organizer_email_rental after insert or update of status on public.rental_enquiries for each row execute function public.queue_organizer_email();
create trigger queue_organizer_email_subscription after update of status on public.subscriptions for each row execute function public.queue_organizer_email();
insert into public.system_settings(key,value,description) values ('organizer_email_from','"abdulbaaisna@gmail.com"'::jsonb,'Authenticated organizer email sender'),('organizer_email_enabled','false'::jsonb,'Enable automatic organizer mail only after provider configured'),('announcement_bar','"New: ball-by-ball cricket scoring with a live public scoreboard."'::jsonb,'Marketing announcement (empty hides banner)'),('brand_overrides','{}'::jsonb,'Explicitly published brand settings') on conflict(key) do nothing;
create policy admin_public_brand_overrides on public.system_settings for select to anon,authenticated using (key in ('announcement_bar','brand_overrides'));
create or replace function public.release_rental_coupon() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status in ('cancelled','rejected') and old.status not in ('cancelled','rejected') and old.coupon_id is not null then
 update public.coupons set times_redeemed=greatest(0,coalesce(times_redeemed,0)-1) where id=old.coupon_id;
 end if;
 return new;
end $$;
revoke execute on function public.release_rental_coupon() from public,anon,authenticated;
create trigger release_rental_coupon after update of status on public.rental_enquiries for each row execute function public.release_rental_coupon();

insert into public.faq(question,answer,sort_order) select v.question,v.answer,v.sort_order from (values ('How does rental work?','Pick a duration — from 1 day to unlimited — pay once, and your tournament site is live for that period. You can renew anytime before or after it expires.',0),('Can I customize my website?','Yes. Colors, fonts, layout, logo, banners, and which sections appear are all editable from your dashboard — no code required.',1),('Can I use my own domain?','Yes, on 1-month and Unlimited plans you can connect a custom domain in addition to your free subdomain.',2),('Can I update live scores?','Yes. Organizers, managers, and invited scorekeepers can push live score and event updates from any device.',3),('Can I renew my rental?','Yes, you can renew before expiry to keep your site active, or renew an archived site later to bring it back online.',4),('Can I stream live?','Yes, you can embed a YouTube or custom live stream directly on your tournament''s match page.',5),('Can I manage multiple tournaments?','Yes, your organizer dashboard supports as many tournaments as you''d like to run, each with its own rental and settings.',6),('Can I export data?','Yes, teams, players, and results can all be exported from your dashboard at any time.',7)) v(question,answer,sort_order) where not exists(select 1 from public.faq where tournament_id is null);
-- Only expose media explicitly used in a published tournament's public gallery.
create policy public_gallery_media_read on public.media_library for select to anon,authenticated using (deleted_at is null and exists (select 1 from public.gallery g where g.media_id=media_library.id and g.tournament_id=media_library.tournament_id and public.is_publicly_visible_tournament(g.tournament_id)));
create or replace function public.admin_ledger_monthly_summary() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 return (select jsonb_build_object('income',coalesce(sum(amount_cents) filter(where kind='income'),0),'expense',coalesce(sum(amount_cents) filter(where kind='expense'),0)) from public.business_ledger where entry_date>=date_trunc('month',current_date)::date and entry_date<(date_trunc('month',current_date)+interval '1 month')::date);
end $$;
revoke all on function public.admin_ledger_monthly_summary() from public,anon;
grant execute on function public.admin_ledger_monthly_summary() to authenticated;
create or replace function public.claim_organizer_email_jobs(p_limit integer default 10) returns setof public.organizer_email_outbox language sql security definer set search_path=public,pg_temp as $$
 update public.organizer_email_outbox set status='sending',last_error=null where id in (select id from public.organizer_email_outbox where status='pending' order by created_at limit greatest(1,least(p_limit,20)) for update skip locked) returning *;
$$;
revoke all on function public.claim_organizer_email_jobs(integer) from public,anon,authenticated;
grant execute on function public.claim_organizer_email_jobs(integer) to service_role;
grant select,update on public.organizer_email_outbox to service_role;
