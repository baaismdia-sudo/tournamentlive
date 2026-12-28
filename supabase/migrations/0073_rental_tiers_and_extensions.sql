-- Paid rental slots and hour extensions. Existing contracts and invoices are retained.
alter table public.rental_plans add column if not exists tier text not null default 'legacy' check(tier in ('legacy','essential','premium')),
 add column if not exists addon_prices jsonb not null default '{}'::jsonb,
 add column if not exists addon_max_hours integer not null default 10 check(addon_max_hours between 0 and 720);
alter table public.rental_enquiries add column if not exists slot_tournament_ids uuid[],
 add column if not exists slot_limit_snapshot integer,
 add column if not exists features_snapshot jsonb,
 add column if not exists tier_snapshot text,
 add column if not exists addon_subscription_id uuid,
 add column if not exists addon_hours integer,
 add column if not exists base_starts_at timestamptz,
 add column if not exists base_ends_at timestamptz;
alter table public.subscriptions add column if not exists bundle_enquiry_id uuid references public.rental_enquiries(id),
 add column if not exists slot_no integer,
 add column if not exists tier_snapshot text,
 add column if not exists features_snapshot jsonb,
 add column if not exists addon_used_hours integer not null default 0,
 add column if not exists addon_limit_override integer;
create unique index if not exists scorio_bundle_slot_unique on public.subscriptions(bundle_enquiry_id,slot_no) where slot_no is not null;
create index if not exists scorio_bundle_idx on public.subscriptions(bundle_enquiry_id);
-- Legacy pricing remains linked to historical contracts, but is no longer sold.
update public.rental_plans set is_active=false where tier='legacy' and is_active;
insert into public.rental_plans(name,slug,duration,price_cents,currency,features,max_tournaments,is_active,sort_order,tier,addon_prices,addon_max_hours,has_public_website,has_custom_domain,has_white_label,has_priority_support)
select initcap(tier)||' · '||label,'scorio-'||tier||'-'||duration,duration::public.rental_duration,price*100,'INR',
 case when tier='essential' then '["live_scoring","public_website","fixtures","results","points_table","statistics","standard_theme","hero_image","gallery","news","sponsors","standard_downloads"]'::jsonb
 else '["live_scoring","public_website","fixtures","results","points_table","statistics","standard_theme","hero_image","gallery","news","sponsors","standard_downloads","advanced_website_studio","custom_domain","white_label","live_streaming","advanced_downloads","analytics","priority_support"]'::jsonb end,
 case when tier='essential' then 1 else 2 end,true,ord,tier,
 case when tier='essential' then '{"2":4900,"5":9900,"10":17900}'::jsonb else '{"2":7900,"5":15900,"10":24900}'::jsonb end,10,true,tier='premium',tier='premium',tier='premium'
from (values ('essential','1_day','1 day',299,1),('essential','3_day','3 days',499,2),('essential','1_week','1 week',799,3),('essential','1_month','30 days',1999,4),('premium','1_day','1 day',499,5),('premium','3_day','3 days',799,6),('premium','1_week','1 week',1299,7),('premium','1_month','30 days',2999,8)) v(tier,duration,label,price,ord)
on conflict(slug) do nothing;

-- Validate each selected slot: owned, non-deleted, no other open request.
create or replace function public.validate_rental_slots(p_owner uuid,p_ids uuid[],p_limit integer,p_exclude uuid default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if coalesce(cardinality(p_ids),0)<1 or cardinality(p_ids)>p_limit or cardinality(p_ids)<>(select count(distinct x) from unnest(p_ids) x) then raise exception 'Choose distinct tournaments within your rental slot limit'; end if;
 if exists(select 1 from unnest(p_ids) x where not exists(select 1 from public.tournaments t where t.id=x and t.organizer_id=p_owner and t.deleted_at is null and t.status<>'suspended')) then raise exception 'Choose available tournaments owned by this organizer'; end if;
 if exists(select 1 from public.rental_enquiries e where e.id is distinct from p_exclude and e.status in ('pending','contacted','payment_pending','approved') and coalesce(e.slot_tournament_ids,array[e.tournament_id]) && p_ids) then raise exception 'A selected tournament already has an open rental request'; end if;
end $$;
revoke all on function public.validate_rental_slots(uuid,uuid[],integer,uuid) from public,anon,authenticated;

-- Paid, current assignment only. A deleted/retired slot cannot be reused by an organizer.
create or replace function public.check_hour_extension(p_subscription uuid,p_owner uuid,p_tournament uuid,p_hours integer,p_exclude uuid default null)
returns public.subscriptions language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions; p public.rental_plans;
begin
 select * into s from public.subscriptions where id=p_subscription for update;
 if not found or s.organizer_id<>p_owner or s.tournament_id is distinct from p_tournament or s.status not in ('active','expired') or s.starts_at>now() then raise exception 'Select a paid active or expired tournament rental'; end if;
 if not exists(select 1 from public.rental_enquiries e join public.payments pay on pay.id=e.payment_id where e.id=coalesce(s.bundle_enquiry_id,s.rental_enquiry_id) and e.status='activated' and e.payment_verified_at is not null and pay.status='succeeded') then raise exception 'A verified original rental is required'; end if;
 if not exists(select 1 from public.tournaments t where t.id=s.tournament_id and t.organizer_id=p_owner and t.deleted_at is null and t.status<>'suspended' and t.subscription_id=s.id) then raise exception 'Rental is no longer assigned to this tournament'; end if;
 if exists(select 1 from public.subscriptions x where x.tournament_id=s.tournament_id and x.id<>s.id and x.status in ('active','trialing','past_due') and (x.ends_at>now() or x.status='past_due')) then raise exception 'Resolve the existing renewal or paused rental before extending'; end if;
 select * into p from public.rental_plans where id=s.plan_id;
 if p_hours is null or p_hours<=0 or p_hours>720 or s.addon_used_hours+p_hours>coalesce(s.addon_limit_override,p.addon_max_hours,0) then raise exception 'This tournament has reached its add-on hour limit'; end if;
 if exists(select 1 from public.rental_enquiries e where e.id is distinct from p_exclude and e.status in ('pending','contacted','payment_pending','approved') and coalesce(e.slot_tournament_ids,array[e.tournament_id]) && array[p_tournament]) then raise exception 'An open rental request already exists'; end if;
 return s;
end $$;
revoke all on function public.check_hour_extension(uuid,uuid,uuid,integer,uuid) from public,anon,authenticated;
create or replace function public.prepare_rental_enquiry()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.rental_plans; t public.tournaments; s public.subscriptions;
begin
  if auth.uid() is null or public.is_super_admin() then return new; end if;
  if public.current_role_name() is distinct from 'organizer' or new.organizer_id is distinct from auth.uid() then raise exception 'Only the tournament organizer can request a rental'; end if;
  perform pg_advisory_xact_lock(61490723001::bigint);
  select * into t from public.tournaments where id=new.tournament_id and organizer_id=auth.uid() and deleted_at is null for update;
  if not found then raise exception 'Select an existing tournament you own'; end if;
  if t.status='suspended' then raise exception 'Contact Scorio to restore a suspended tournament'; end if;
  if exists(select 1 from public.rental_enquiries where tournament_id=t.id and status in ('pending','contacted','payment_pending','approved')) then raise exception 'An open rental request already exists for this tournament'; end if;
  if new.addon_subscription_id is not null then
   s:=public.check_hour_extension(new.addon_subscription_id,new.organizer_id,new.tournament_id,new.addon_hours);
   new.rental_plan_id:=s.plan_id;
   select * into p from public.rental_plans where id=s.plan_id;
   if not found or jsonb_typeof(p.addon_prices->new.addon_hours::text) is distinct from 'number' or (p.addon_prices->>new.addon_hours::text)::bigint<0 then raise exception 'This add-on is not available'; end if;
   new.slot_tournament_ids:=array[new.tournament_id];new.slot_limit_snapshot:=1;
   new.features_snapshot:=s.features_snapshot;new.tier_snapshot:=coalesce(s.tier_snapshot,p.tier);
  else
   new.addon_hours:=null;
   select * into p from public.rental_plans where id=new.rental_plan_id and is_active and archived_at is null;
   if not found then raise exception 'Choose an available rental plan'; end if;
   new.slot_limit_snapshot:=greatest(1,least(20,coalesce(p.max_tournaments,1)));
   new.slot_tournament_ids:=coalesce(new.slot_tournament_ids,array[new.tournament_id]);
   if new.slot_tournament_ids[1] is distinct from new.tournament_id then raise exception 'The primary tournament must be the first slot'; end if;
   perform public.validate_rental_slots(new.organizer_id,new.slot_tournament_ids,new.slot_limit_snapshot);
   new.features_snapshot:=case when p.tier='legacy' then null else p.features end; new.tier_snapshot:=p.tier;
  end if;
  if not found then raise exception 'Choose an available rental plan'; end if;
  if p.duration='custom' and coalesce(p.custom_duration_days,0)<=0 then raise exception 'This custom rental plan has no valid duration'; end if;
  if coalesce(length(trim(new.contact_name)),0)=0 or coalesce(length(trim(new.contact_phone)),0)=0 or coalesce(length(trim(new.organization_name)),0)=0 then raise exception 'Contact name, organization and phone are required'; end if;
  if new.tournament_starts_at>new.tournament_ends_at then raise exception 'Tournament end must follow start'; end if;
  if coalesce(new.expected_teams,0)<0 or coalesce(new.expected_players,0)<0 then raise exception 'Expected counts must not be negative'; end if;
  new.tournament_name:=t.name; new.sport:=t.sport; new.status:='pending';
  new.quoted_plan_name:=p.name; new.quoted_price_cents:=p.price_cents; new.quoted_currency:=p.currency;
  new.quoted_duration:=p.duration::text; new.quoted_custom_days:=p.custom_duration_days;
  if new.addon_subscription_id is not null then
   new.quoted_plan_name:=coalesce(s.plan_name_snapshot,p.name)||' · '||new.addon_hours||' hour add-on';
   new.quoted_price_cents:=(p.addon_prices->>new.addon_hours::text)::bigint;
   new.quoted_duration:='hours';new.quoted_custom_days:=null;new.coupon_code:=null;
  end if;
  new.reviewed_by:=null; new.reviewed_at:=null; new.agreed_start_at:=null; new.agreed_amount_cents:=null;
  new.contract_confirmed_at:=null; new.contract_note:=null; new.payment_verified_at:=null; new.payment_id:=null; new.rejection_reason:=null; new.activated_subscription_id:=null;
  return new;
end $$;
create or replace function public.admin_confirm_rental_quote(p_enquiry_id uuid,p_amount_cents bigint,p_start_at timestamptz,p_note text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries; p public.rental_plans; t public.tournaments; amount bigint; last_end timestamptz;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into e from public.rental_enquiries where id=p_enquiry_id for update;
 if not found or e.status not in ('pending','contacted','payment_pending','approved') or e.payment_id is not null then raise exception 'Contract cannot be changed after payment verification'; end if;
 select * into t from public.tournaments where id=e.tournament_id and organizer_id=e.organizer_id and deleted_at is null and status<>'suspended' for update;
 if not found then raise exception 'Link valid tournament before confirming contract'; end if;
 if e.addon_subscription_id is not null then
  perform public.check_hour_extension(e.addon_subscription_id,e.organizer_id,e.tournament_id,e.addon_hours,e.id);
 else
  perform public.validate_rental_slots(e.organizer_id,coalesce(e.slot_tournament_ids,array[e.tournament_id]),coalesce(e.slot_limit_snapshot,1),e.id);
 end if;
 select max(ends_at) into last_end from public.subscriptions where tournament_id=any(coalesce(e.slot_tournament_ids,array[e.tournament_id])) and status in ('active','trialing') and ends_at>now();
 select * into p from public.rental_plans where id=e.rental_plan_id;
 if not found then raise exception 'Plan not found'; end if;
 amount:=coalesce(p_amount_cents,e.quoted_price_cents,p.price_cents);
 if amount<0 or amount>coalesce(e.quoted_price_cents,p.price_cents) then raise exception 'Agreed amount must be between zero and the quoted price'; end if;
 update public.rental_enquiries set
   quoted_plan_name=coalesce(e.quoted_plan_name,p.name),quoted_price_cents=coalesce(e.quoted_price_cents,p.price_cents),
   quoted_currency=coalesce(e.quoted_currency,p.currency),quoted_duration=coalesce(e.quoted_duration,p.duration::text),
   quoted_custom_days=coalesce(e.quoted_custom_days,p.custom_duration_days),agreed_amount_cents=amount,
   agreed_start_at=greatest(coalesce(p_start_at,e.requested_start_at,now()),now(),coalesce(last_end,now()),case when t.status in ('active','expiring') then coalesce(t.rental_ends_at,now()) else now() end),
   contract_confirmed_at=now(),contract_note=nullif(trim(p_note),''),reviewed_by=auth.uid(),reviewed_at=now(),status='payment_pending'
 where id=e.id;
 insert into public.notifications(profile_id,type,title,body,link_url) values(e.organizer_id,'info','Rental contract confirmed','Your agreed rental price and start date are ready. Complete payment through the Scorio WhatsApp team.','/dashboard/subscription');
end $$;
create or replace function public.admin_activate_rental_enquiry(p_enquiry_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries; t public.tournaments; p public.payments; sid uuid; start_at timestamptz; end_at timestamptz; span interval; last_end timestamptz; slot_id uuid; slot_number integer; child uuid; s public.subscriptions;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Only super admins may activate rentals'; end if;
 select * into e from public.rental_enquiries where id=p_enquiry_id for update;
 if not found then raise exception 'Request not found'; end if;
 if e.status='activated' and e.activated_subscription_id is not null then return e.activated_subscription_id; end if;
 if e.status<>'approved' or e.payment_verified_at is null or e.contract_confirmed_at is null or e.payment_id is null then raise exception 'A confirmed contract and verified payment are required'; end if;
 select * into t from public.tournaments where id=e.tournament_id and organizer_id=e.organizer_id and deleted_at is null for update;
 if not found or t.status='suspended' then raise exception 'Link a valid, non-suspended tournament'; end if;
 select * into p from public.payments where id=e.payment_id and organizer_id=e.organizer_id and tournament_id=t.id and status='succeeded' and amount_cents=e.agreed_amount_cents and currency=e.quoted_currency and gateway='scorio_manual' and subscription_id is null for update;
 if not found then raise exception 'Verified payment missing or already used'; end if;
 if e.addon_subscription_id is not null then
   s:=public.check_hour_extension(e.addon_subscription_id,e.organizer_id,e.tournament_id,e.addon_hours,e.id);
   sid:=s.id; end_at:=greatest(s.ends_at,now())+make_interval(hours=>e.addon_hours);
   update public.subscriptions set ends_at=end_at,status='active',addon_used_hours=addon_used_hours+e.addon_hours,reminder_sent_at=null,expiry_notified_at=null where id=sid;
   update public.tournaments set status='active',rental_ends_at=end_at where id=s.tournament_id and subscription_id=sid;
   update public.payments set subscription_id=sid where id=p.id;
   insert into public.invoices(invoice_number,organizer_id,payment_id,subscription_id,plan_name,amount_cents,discount_cents,gst_cents,total_cents,currency,status)
   values('INV-'||to_char(now(),'YYYYMM')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),e.organizer_id,p.id,sid,e.quoted_plan_name,e.quoted_price_cents,e.quoted_price_cents-e.agreed_amount_cents,0,e.agreed_amount_cents,e.quoted_currency,'succeeded');
   update public.rental_enquiries set status='activated',activated_subscription_id=sid,reviewed_by=auth.uid(),reviewed_at=now() where id=e.id;
   insert into public.notifications(profile_id,type,title,body,link_url) values(e.organizer_id,'success','Rental hours added',format('Rental extended by %s hours until %s.',e.addon_hours,end_at),'/dashboard/subscription');
   return sid;
 end if;
 perform public.validate_rental_slots(e.organizer_id,coalesce(e.slot_tournament_ids,array[e.tournament_id]),coalesce(e.slot_limit_snapshot,1),e.id);
 if exists(select 1 from public.subscriptions where tournament_id=any(coalesce(e.slot_tournament_ids,array[e.tournament_id])) and status='past_due') then raise exception 'Resolve paused or suspended rentals first'; end if;
 span:=case e.quoted_duration when '1_day' then interval '1 day' when '3_day' then interval '3 days' when '1_week' then interval '7 days' when '2_week' then interval '14 days' when '1_month' then interval '30 days' when '3_month' then interval '3 months' when '6_month' then interval '6 months' when '1_year' then interval '1 year' when 'unlimited' then interval '100 years' when 'custom' then case when e.quoted_custom_days>0 then make_interval(days=>e.quoted_custom_days) end end;
 if span is null then raise exception 'Invalid contract duration'; end if;
 select max(ends_at) into last_end from public.subscriptions where tournament_id=any(coalesce(e.slot_tournament_ids,array[e.tournament_id])) and status in ('active','trialing') and ends_at>now();
 start_at:=greatest(now(),coalesce(e.agreed_start_at,now()),coalesce(last_end,now()),case when t.status in ('active','expiring') then coalesce(t.rental_ends_at,now()) else now() end);
 end_at:=start_at+span;
 insert into public.subscriptions(organizer_id,plan_id,tournament_id,rental_enquiry_id,status,starts_at,ends_at,plan_name_snapshot,price_cents_snapshot,currency_snapshot,duration_snapshot)
 values(e.organizer_id,e.rental_plan_id,t.id,e.id,case when start_at<=now() then 'active'::public.subscription_status else 'trialing'::public.subscription_status end,start_at,end_at,e.quoted_plan_name,e.agreed_amount_cents,e.quoted_currency,e.quoted_duration)
 returning id into sid;
 update public.subscriptions set bundle_enquiry_id=e.id,slot_no=1,tier_snapshot=e.tier_snapshot,features_snapshot=e.features_snapshot where id=sid;
 slot_number:=1;
 foreach slot_id in array coalesce(e.slot_tournament_ids,array[e.tournament_id]) loop
  if slot_id=t.id then continue; end if;
  slot_number:=slot_number+1;
  insert into public.subscriptions(organizer_id,plan_id,tournament_id,status,starts_at,ends_at,plan_name_snapshot,price_cents_snapshot,currency_snapshot,duration_snapshot,bundle_enquiry_id,slot_no,tier_snapshot,features_snapshot)
  values(e.organizer_id,e.rental_plan_id,slot_id,case when start_at<=now() then 'active'::public.subscription_status else 'trialing'::public.subscription_status end,start_at,end_at,e.quoted_plan_name,0,e.quoted_currency,e.quoted_duration,e.id,slot_number,e.tier_snapshot,e.features_snapshot) returning id into child;
  if start_at<=now() then
   update public.tournaments set status='active',subscription_id=child,rental_plan_id=e.rental_plan_id,rental_starts_at=start_at,rental_ends_at=end_at where id=slot_id;
  elsif start_at>now() then
   update public.tournaments set status='pending_payment' where id=slot_id and status in ('draft','pending_payment') and (rental_ends_at is null or rental_ends_at<=now());
  end if;
 end loop;
 update public.payments set subscription_id=sid where id=p.id;
 insert into public.invoices(invoice_number,organizer_id,payment_id,subscription_id,plan_name,amount_cents,discount_cents,gst_cents,total_cents,currency,status)
 values('INV-'||to_char(now(),'YYYYMM')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),e.organizer_id,p.id,sid,e.quoted_plan_name,e.quoted_price_cents,e.quoted_price_cents-e.agreed_amount_cents,0,e.agreed_amount_cents,e.quoted_currency,'succeeded');
 if start_at<=now() then
   update public.tournaments set status='active',subscription_id=sid,rental_plan_id=e.rental_plan_id,rental_starts_at=start_at,rental_ends_at=end_at where id=t.id;
 elsif t.status in ('draft','pending_payment') and (t.rental_ends_at is null or t.rental_ends_at<=now()) then
   update public.tournaments set status='pending_payment' where id=t.id;
 end if;
 update public.rental_enquiries set status='activated',activated_subscription_id=sid,base_starts_at=start_at,base_ends_at=end_at,reviewed_by=auth.uid(),reviewed_at=now() where id=e.id;
 insert into public.notifications(profile_id,type,title,body,link_url) values(e.organizer_id,'success',case when start_at<=now() then 'Rental activated' else 'Rental scheduled' end,format('Your rental is confirmed from %s to %s. Your invoice is ready.',start_at,end_at),'/dashboard/subscription');
 return sid;
end $$;
create or replace function public.process_rental_lifecycle()
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 for s in select x.* from public.subscriptions x join public.tournaments t on t.id=x.tournament_id where x.status='trialing' and (x.rental_enquiry_id is not null or x.bundle_enquiry_id is not null) and x.starts_at<=now() and x.ends_at>now() and t.deleted_at is null and t.status<>'suspended' order by x.starts_at for update of x skip locked loop
  update public.subscriptions set status='active' where id=s.id;
  update public.tournaments set status='active',subscription_id=s.id,rental_plan_id=s.plan_id,rental_starts_at=s.starts_at,rental_ends_at=s.ends_at where id=s.tournament_id;
  insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'success','Scheduled rental is now active','Your tournament rental period has started.','/dashboard/subscription');
 end loop;
 for s in select * from public.subscriptions where status='active' and ends_at>now() and ends_at<=now()+interval '24 hours' and reminder_sent_at is null for update skip locked loop
  update public.subscriptions set reminder_sent_at=now() where id=s.id;
  insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'info','Rental expires within 24 hours','Renew through WhatsApp to keep scoring and editing access.','/dashboard/subscription');
 end loop;
 for s in select * from public.subscriptions where status in ('active','trialing') and ends_at<=now() for update skip locked loop
  update public.subscriptions set status='expired',expiry_notified_at=now() where id=s.id;
  update public.tournaments set status='archived' where subscription_id=s.id and status in ('active','expiring') and rental_ends_at<=now();
  if s.expiry_notified_at is null then insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'info','Rental expired','Your data is retained and published pages remain readable as an archive. Renew to restore editing.','/dashboard/subscription'); end if;
 end loop;
 update public.tournaments set status='archived' where status in ('active','expiring') and rental_ends_at<=now();
end $$;

-- Existing verified contracts may also request Essential-priced hour extensions.
update public.rental_plans set addon_prices='{"2":4900,"5":9900,"10":17900}'::jsonb where tier='legacy' and addon_prices='{}'::jsonb;

-- Catalog settings validated independently of the client.
create or replace function public.validate_rental_plan_config() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.max_tournaments is not null and new.max_tournaments not between 1 and 20 then raise exception 'Tournament limit must be 1–20'; end if;
 if jsonb_typeof(new.addon_prices)<>'object' or jsonb_typeof(new.features)<>'array' then raise exception 'Invalid rental configuration'; end if;
 if exists(select 1 from jsonb_each(new.addon_prices) a where a.key !~ '^[1-9][0-9]{0,2}$' or jsonb_typeof(a.value)<>'number' or a.value::text !~ '^[0-9]{1,10}$') then raise exception 'Add-on hours and prices must be positive whole hours and nonnegative integer paise'; end if;
 if exists(select 1 from jsonb_array_elements(new.features) a where jsonb_typeof(a)<>'string') then raise exception 'Features must be text keys'; end if;
 return new;
end $$;
create trigger scorio_validate_plan_config before insert or update on public.rental_plans for each row execute function public.validate_rental_plan_config();

-- Correct all slots on an open contract. Verified payments remain verified.
create or replace function public.admin_set_rental_request_slots(p_enquiry_id uuid,p_ids uuid[],p_limit integer,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into e from public.rental_enquiries where id=p_enquiry_id for update;
 if not found or e.status not in ('pending','contacted','payment_pending','approved') or e.addon_subscription_id is not null then raise exception 'Select an open base rental request'; end if;
 if p_limit is null or p_limit not between 1 and 20 or nullif(trim(p_reason),'') is null then raise exception 'Enter a valid limit and reason'; end if;
 perform public.validate_rental_slots(e.organizer_id,p_ids,p_limit,e.id);
 update public.rental_enquiries set tournament_id=p_ids[1],tournament_name=(select name from public.tournaments where id=p_ids[1]),sport=(select sport from public.tournaments where id=p_ids[1]),slot_tournament_ids=p_ids,slot_limit_snapshot=p_limit,reviewed_by=auth.uid(),reviewed_at=now() where id=e.id;
 if e.payment_id is not null then update public.payments set tournament_id=p_ids[1] where id=e.payment_id and subscription_id is null; end if;
 insert into public.activity_logs(profile_id,action,entity_type) values(auth.uid(),'rental_slots_corrected: '||left(trim(p_reason),150),'rental_enquiries');
end $$;
-- Preserve old single-link UI/RPC compatibility while using the same validation.
create or replace function public.admin_link_rental_enquiry(p_enquiry_id uuid,p_tournament_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries; ids uuid[];
begin
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into e from public.rental_enquiries where id=p_enquiry_id;
 ids:=coalesce(e.slot_tournament_ids,array[e.tournament_id]);
 ids[1]:=p_tournament_id;
 perform public.admin_set_rental_request_slots(p_enquiry_id,ids,coalesce(e.slot_limit_snapshot,1),'Correct primary tournament');
end $$;

-- Replace or fill a slot explicitly, without changing scores or copying a paid invoice.
-- Replaced published sites retain their archive association with the original subscription.
create or replace function public.admin_assign_rental_slot(p_subscription_id uuid,p_tournament_id uuid,p_replace boolean,p_reason text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions; root public.rental_enquiries; t public.tournaments; n uuid; slot integer; lim integer; end_at timestamptz; start_at timestamptz;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 if nullif(trim(p_reason),'') is null then raise exception 'Enter the reason for this correction'; end if;
 select * into s from public.subscriptions where id=p_subscription_id for update;
 if not found or s.status not in ('active','trialing','past_due','expired') then raise exception 'Select a current rental slot'; end if;
 select * into root from public.rental_enquiries where id=coalesce(s.bundle_enquiry_id,s.rental_enquiry_id);
 if not found or root.status<>'activated' or root.payment_verified_at is null or not exists(select 1 from public.payments where id=root.payment_id and status='succeeded') then raise exception 'A verified rental contract is required'; end if;
 if s.bundle_enquiry_id is not null and s.slot_no is null then raise exception 'This slot was already replaced'; end if;
 select * into t from public.tournaments where id=p_tournament_id and organizer_id=s.organizer_id and deleted_at is null and status<>'suspended' for update;
 if not found or t.id is not distinct from s.tournament_id then raise exception 'Choose a different available tournament owned by this customer'; end if;
 if exists(select 1 from public.subscriptions x where x.tournament_id=t.id and x.status in ('active','trialing','past_due') and (x.ends_at>now() or x.status='past_due')) then raise exception 'Replacement already has another rental'; end if;
 if exists(select 1 from public.subscriptions x where x.bundle_enquiry_id=root.id and x.slot_no is not null and x.tournament_id=t.id) then raise exception 'Tournament already occupies a slot in this rental'; end if;
 if exists(select 1 from public.rental_enquiries x where x.status in ('pending','contacted','payment_pending','approved') and coalesce(x.slot_tournament_ids,array[x.tournament_id]) && array[t.id,s.tournament_id]) then raise exception 'Resolve the open rental or extension request first'; end if;
 if p_replace then
  if s.status='past_due' then raise exception 'Resume or cancel the paused rental before replacement'; end if;
  if s.ends_at<=now() then raise exception 'No rental time remains. Extend the rental first if appropriate'; end if;
  slot:=coalesce(s.slot_no,1);start_at:=s.starts_at;end_at:=s.ends_at;
  update public.subscriptions set status='cancelled',cancelled_at=now(),slot_no=null where id=s.id;
  update public.tournaments set status=case when s.starts_at<=now() then 'archived'::public.tournament_status else 'draft'::public.tournament_status end,rental_ends_at=least(now(),coalesce(rental_ends_at,now())) where subscription_id=s.id;
 else
  lim:=coalesce(root.slot_limit_snapshot,1);
  select g into slot from generate_series(1,lim) g where not exists(select 1 from public.subscriptions x where x.bundle_enquiry_id=root.id and x.slot_no=g) order by g limit 1;
  if slot is null or s.bundle_enquiry_id is null then raise exception 'No unused tournament slots remain'; end if;
  -- All newly filled slots end at the original base end, not a paid add-on end.
  start_at:=root.base_starts_at;end_at:=root.base_ends_at;
  if end_at is null or end_at<=now() then raise exception 'The base rental has expired'; end if;
 end if;
 insert into public.subscriptions(organizer_id,plan_id,tournament_id,status,starts_at,ends_at,plan_name_snapshot,price_cents_snapshot,currency_snapshot,duration_snapshot,bundle_enquiry_id,slot_no,tier_snapshot,features_snapshot,addon_used_hours,addon_limit_override)
 values(s.organizer_id,s.plan_id,t.id,case when start_at<=now() then 'active'::public.subscription_status else 'trialing'::public.subscription_status end,start_at,end_at,s.plan_name_snapshot,0,s.currency_snapshot,s.duration_snapshot,root.id,slot,s.tier_snapshot,s.features_snapshot,case when p_replace then s.addon_used_hours else 0 end,s.addon_limit_override) returning id into n;
 if start_at<=now() then update public.tournaments set status='active',subscription_id=n,rental_plan_id=s.plan_id,rental_starts_at=start_at,rental_ends_at=end_at where id=t.id;
 else update public.tournaments set status='pending_payment' where id=t.id and status in ('draft','pending_payment'); end if;
 insert into public.activity_logs(profile_id,action,entity_type) values(auth.uid(),'rental_slot_assigned: '||left(trim(p_reason),150),'subscriptions');
 insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'info','Rental tournament assignment updated','Your Scorio administrator corrected a rental tournament assignment. Check My rentals.','/dashboard/subscription');
 return n;
end $$;
create or replace function public.admin_override_rental_terms(p_subscription_id uuid,p_limit integer,p_addon_limit integer,p_features jsonb,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions; root uuid;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 if p_limit is null or p_addon_limit is null or p_limit not between 1 and 20 or p_addon_limit not between 0 and 720 or coalesce(jsonb_typeof(p_features),'')<>'array' or nullif(trim(p_reason),'') is null then raise exception 'Enter valid limits, features and reason'; end if;
 if exists(select 1 from jsonb_array_elements(p_features) f where jsonb_typeof(f)<>'string') then raise exception 'Features must be strings'; end if;
 select * into s from public.subscriptions where id=p_subscription_id for update;
 if not found then raise exception 'Rental not found'; end if;
 root:=coalesce(s.bundle_enquiry_id,s.rental_enquiry_id);
 if root is null then raise exception 'No verified contract to override'; end if;
 if exists(select 1 from public.subscriptions where bundle_enquiry_id=root and slot_no>p_limit) then raise exception 'Resolve occupied slots before reducing the limit'; end if;
 update public.rental_enquiries set slot_limit_snapshot=p_limit,features_snapshot=p_features where id=root;
 update public.subscriptions set addon_limit_override=p_addon_limit,features_snapshot=p_features where bundle_enquiry_id=root or id=s.id;
 insert into public.activity_logs(profile_id,action,entity_type) values(auth.uid(),'rental_terms_overridden: '||left(trim(p_reason),150),'subscriptions');
end $$;

do $$ declare f text; begin
 foreach f in array array['admin_set_rental_request_slots(uuid,uuid[],integer,text)','admin_assign_rental_slot(uuid,uuid,boolean,text)','admin_override_rental_terms(uuid,integer,integer,jsonb,text)'] loop
 execute 'revoke all on function public.'||f||' from public,anon';
 execute 'grant execute on function public.'||f||' to authenticated';
 end loop;
end $$;

create or replace function public.my_rental_addon_options()
returns table(subscription_id uuid,tournament_id uuid,tournament_name text,plan_id uuid,plan_name text,currency text,addon_prices jsonb,remaining_hours integer)
language sql stable security definer set search_path=public,pg_temp as $$
 select s.id,t.id,t.name,p.id,coalesce(s.plan_name_snapshot,p.name),p.currency,p.addon_prices,greatest(0,coalesce(s.addon_limit_override,p.addon_max_hours)-s.addon_used_hours)
 from public.subscriptions s join public.tournaments t on t.id=s.tournament_id and t.subscription_id=s.id
 join public.rental_plans p on p.id=s.plan_id join public.rental_enquiries e on e.id=coalesce(s.bundle_enquiry_id,s.rental_enquiry_id)
 join public.payments pay on pay.id=e.payment_id and pay.status='succeeded'
 where s.organizer_id=auth.uid() and t.organizer_id=auth.uid() and t.deleted_at is null and t.status<>'suspended'
 and s.status in ('active','expired') and s.starts_at<=now() and e.status='activated' and e.payment_verified_at is not null
 and not exists(select 1 from public.subscriptions x where x.tournament_id=t.id and x.id<>s.id and x.status in ('active','trialing','past_due') and (x.ends_at>now() or x.status='past_due'))
 and not exists(select 1 from public.rental_enquiries x where x.status in ('pending','contacted','payment_pending','approved') and coalesce(x.slot_tournament_ids,array[x.tournament_id]) && array[t.id])
$$;
revoke all on function public.my_rental_addon_options() from public,anon;
grant execute on function public.my_rental_addon_options() to authenticated;

-- Enforce feature flags at the data layer on tournament modules. Legacy rentals and
-- unpaid drafts keep their existing preparation workflow; new paid contracts use snapshots.
create or replace function public.tournament_rental_feature(p_tournament uuid,p_feature text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select s.features_snapshot is null or s.features_snapshot ? p_feature
 from public.tournaments t left join public.subscriptions s on s.id=t.subscription_id
 where t.id=p_tournament),false)
$$;
revoke all on function public.tournament_rental_feature(uuid,text) from public,anon;
grant execute on function public.tournament_rental_feature(uuid,text) to authenticated;
do $$ declare rec record; cmd text; expr text; begin
 for rec in select * from (values ('custom_domains','custom_domain'),('live_streams','live_streaming'),('custom_pages','advanced_website_studio'),('gallery','gallery'),('news','news'),('sponsors','sponsors'),('tournament_downloads','standard_downloads')) v(tbl,feature) loop
  expr:=format('(public.is_super_admin() or public.tournament_rental_feature(tournament_id,%L))',rec.feature);
  foreach cmd in array array['insert','update','delete'] loop
   execute format('create policy scorio_plan_feature_%s on public.%I as restrictive for %s to authenticated %s',cmd,rec.tbl,cmd,case cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
  end loop;
 end loop;
end $$;
