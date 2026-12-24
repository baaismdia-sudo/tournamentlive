-- Rental contracts are per tournament. Historical rows are preserved, prices for
-- newly submitted contracts are snapshotted and activation requires manual payment verification.
alter table public.rental_enquiries
  add column if not exists quoted_plan_name text,
  add column if not exists quoted_price_cents bigint,
  add column if not exists quoted_currency text,
  add column if not exists quoted_duration text,
  add column if not exists quoted_custom_days integer,
  add column if not exists requested_start_at timestamptz,
  add column if not exists agreed_start_at timestamptz,
  add column if not exists agreed_amount_cents bigint,
  add column if not exists contract_confirmed_at timestamptz,
  add column if not exists contract_note text,
  add column if not exists payment_verified_at timestamptz,
  add column if not exists payment_id uuid references public.payments(id),
  add column if not exists rejection_reason text,
  add column if not exists activated_subscription_id uuid references public.subscriptions(id);
alter table public.subscriptions
  add column if not exists tournament_id uuid references public.tournaments(id) on delete set null,
  add column if not exists rental_enquiry_id uuid references public.rental_enquiries(id),
  add column if not exists plan_name_snapshot text,
  add column if not exists price_cents_snapshot bigint,
  add column if not exists currency_snapshot text,
  add column if not exists duration_snapshot text,
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists expiry_notified_at timestamptz;
create unique index if not exists scorio_rental_contract_subscription on public.subscriptions(rental_enquiry_id) where rental_enquiry_id is not null;
create index if not exists scorio_rental_tournament_period on public.subscriptions(tournament_id,starts_at,ends_at);
create index if not exists scorio_rental_enquiry_tournament on public.rental_enquiries(tournament_id,status);
create unique index if not exists scorio_manual_payment_reference on public.payments(gateway_ref) where gateway='scorio_manual' and gateway_ref is not null;
-- Link only legacy subscriptions whose current tournament association is unambiguous.
update public.subscriptions s set tournament_id=t.id
from public.tournaments t where t.subscription_id=s.id and t.organizer_id=s.organizer_id and s.tournament_id is null
and (select count(*) from public.tournaments x where x.subscription_id=s.id)=1;

create or replace function public.prepare_rental_enquiry()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.rental_plans; t public.tournaments;
begin
  if auth.uid() is null or public.is_super_admin() then return new; end if;
  if public.current_role_name() is distinct from 'organizer' or new.organizer_id is distinct from auth.uid() then raise exception 'Only the tournament organizer can request a rental'; end if;
  select * into t from public.tournaments where id=new.tournament_id and organizer_id=auth.uid() and deleted_at is null for update;
  if not found then raise exception 'Select an existing tournament you own'; end if;
  if t.status='suspended' then raise exception 'Contact Scorio to restore a suspended tournament'; end if;
  if exists(select 1 from public.rental_enquiries where tournament_id=t.id and status in ('pending','contacted','payment_pending','approved')) then raise exception 'An open rental request already exists for this tournament'; end if;
  select * into p from public.rental_plans where id=new.rental_plan_id and is_active and archived_at is null;
  if not found then raise exception 'Choose an available rental plan'; end if;
  if p.duration='custom' and coalesce(p.custom_duration_days,0)<=0 then raise exception 'This custom rental plan has no valid duration'; end if;
  if coalesce(length(trim(new.contact_name)),0)=0 or coalesce(length(trim(new.contact_phone)),0)=0 or coalesce(length(trim(new.organization_name)),0)=0 then raise exception 'Contact name, organization and phone are required'; end if;
  if new.tournament_starts_at>new.tournament_ends_at then raise exception 'Tournament end must follow start'; end if;
  if coalesce(new.expected_teams,0)<0 or coalesce(new.expected_players,0)<0 then raise exception 'Expected counts must not be negative'; end if;
  new.tournament_name:=t.name; new.sport:=t.sport; new.status:='pending';
  new.quoted_plan_name:=p.name; new.quoted_price_cents:=p.price_cents; new.quoted_currency:=p.currency;
  new.quoted_duration:=p.duration::text; new.quoted_custom_days:=p.custom_duration_days;
  new.reviewed_by:=null; new.reviewed_at:=null; new.agreed_start_at:=null; new.agreed_amount_cents:=null;
  new.contract_confirmed_at:=null; new.contract_note:=null; new.payment_verified_at:=null; new.payment_id:=null; new.rejection_reason:=null; new.activated_subscription_id:=null;
  return new;
end $$;
drop trigger if exists scorio_prepare_rental_enquiry on public.rental_enquiries;
create trigger scorio_prepare_rental_enquiry before insert on public.rental_enquiries for each row execute function public.prepare_rental_enquiry();
revoke execute on function public.prepare_rental_enquiry() from public,anon,authenticated;

create or replace function public.admin_link_rental_enquiry(p_enquiry_id uuid,p_tournament_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into e from public.rental_enquiries where id=p_enquiry_id for update;
 if not found or e.status not in ('pending','contacted','payment_pending') or e.payment_id is not null then raise exception 'Request cannot be linked'; end if;
 if not exists(select 1 from public.tournaments where id=p_tournament_id and organizer_id=e.organizer_id and deleted_at is null) then raise exception 'Tournament does not belong to this organizer'; end if;
 if exists(select 1 from public.rental_enquiries where tournament_id=p_tournament_id and id<>e.id and status in ('pending','contacted','payment_pending','approved')) then raise exception 'Tournament already has an open request'; end if;
 update public.rental_enquiries set tournament_id=p_tournament_id,tournament_name=(select name from public.tournaments where id=p_tournament_id),sport=(select sport from public.tournaments where id=p_tournament_id) where id=e.id;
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
 select max(ends_at) into last_end from public.subscriptions where tournament_id=t.id and status in ('active','trialing') and ends_at>now();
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

create or replace function public.admin_approve_enquiry(p_enquiry_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.admin_confirm_rental_quote(p_enquiry_id,null,null,null);
end $$;
create or replace function public.admin_contact_rental_enquiry(p_enquiry_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 update public.rental_enquiries set status='contacted',reviewed_by=auth.uid(),reviewed_at=now() where id=p_enquiry_id and status='pending';
 if not found then raise exception 'Only pending requests can be marked contacted'; end if;
end $$;
create or replace function public.admin_reject_enquiry(p_enquiry_id uuid,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries;
begin
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 if coalesce(length(trim(p_reason)),0)=0 then raise exception 'Enter a reason'; end if;
 update public.rental_enquiries set status='rejected',reviewed_by=auth.uid(),reviewed_at=now(),rejection_reason=left(trim(p_reason),2000)
 where id=p_enquiry_id and status in ('pending','contacted','payment_pending','approved') and payment_id is null returning * into e;
 if not found then raise exception 'Only unpaid open requests may be rejected'; end if;
 insert into public.notifications(profile_id,type,title,body,link_url) values(e.organizer_id,'error','Rental request declined',e.rejection_reason,'/dashboard/subscription');
end $$;
create or replace function public.cancel_own_rental_request(p_enquiry_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'Not authenticated'; end if;
 update public.rental_enquiries set status='cancelled' where id=p_enquiry_id and organizer_id=auth.uid() and status in ('pending','contacted','payment_pending') and payment_id is null;
 if not found then raise exception 'Only your unpaid requests may be cancelled'; end if;
end $$;
create or replace function public.admin_verify_rental_payment(p_enquiry_id uuid,p_amount_cents bigint,p_method text,p_reference text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries; pid uuid; ref text;
begin
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into e from public.rental_enquiries where id=p_enquiry_id for update;
 if not found or e.status<>'payment_pending' or e.contract_confirmed_at is null or e.payment_id is not null then raise exception 'Confirm the contract before verifying payment'; end if;
 if p_amount_cents is null or p_amount_cents<>e.agreed_amount_cents then raise exception 'Payment must equal the agreed contract amount'; end if;
 if p_method is null or p_method not in ('UPI','Bank transfer','Cash','Other','Complimentary') or (p_amount_cents=0 and p_method<>'Complimentary') or (p_amount_cents>0 and p_method='Complimentary') then raise exception 'Select a valid payment method'; end if;
 ref:=case when p_amount_cents=0 then 'WAIVED-'||e.id::text else upper(trim(p_reference)) end;
 if coalesce(length(ref),0)<3 or length(ref)>200 then raise exception 'Payment reference or receipt identifier is required'; end if;
 insert into public.payments(organizer_id,tournament_id,amount_cents,currency,status,gateway,gateway_ref)
 values(e.organizer_id,e.tournament_id,p_amount_cents,e.quoted_currency,'succeeded','scorio_manual',ref) returning id into pid;
 insert into public.transactions(payment_id,type,amount_cents,currency,status,gateway,gateway_ref,raw_response)
 values(pid,'charge',p_amount_cents,e.quoted_currency,'succeeded','scorio_manual',ref,jsonb_build_object('method',p_method,'verified_by',auth.uid(),'manual',true));
 update public.rental_enquiries set status='approved',payment_id=pid,payment_verified_at=now(),reviewed_by=auth.uid(),reviewed_at=now() where id=e.id;
 insert into public.notifications(profile_id,type,title,body,link_url) values(e.organizer_id,'success','Rental payment verified','Scorio has recorded your payment. Activation is the next step.','/dashboard/subscription');
 return pid;
end $$;

create or replace function public.admin_activate_rental_enquiry(p_enquiry_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.rental_enquiries; t public.tournaments; p public.payments; sid uuid; start_at timestamptz; end_at timestamptz; span interval; last_end timestamptz;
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
 span:=case e.quoted_duration when '1_day' then interval '1 day' when '3_day' then interval '3 days' when '1_week' then interval '7 days' when '2_week' then interval '14 days' when '1_month' then interval '30 days' when '3_month' then interval '3 months' when '6_month' then interval '6 months' when '1_year' then interval '1 year' when 'unlimited' then interval '100 years' when 'custom' then case when e.quoted_custom_days>0 then make_interval(days=>e.quoted_custom_days) end end;
 if span is null then raise exception 'Invalid contract duration'; end if;
 select max(ends_at) into last_end from public.subscriptions where tournament_id=t.id and status in ('active','trialing') and ends_at>now();
 start_at:=greatest(now(),coalesce(e.agreed_start_at,now()),coalesce(last_end,now()),case when t.status in ('active','expiring') then coalesce(t.rental_ends_at,now()) else now() end);
 end_at:=start_at+span;
 insert into public.subscriptions(organizer_id,plan_id,tournament_id,rental_enquiry_id,status,starts_at,ends_at,plan_name_snapshot,price_cents_snapshot,currency_snapshot,duration_snapshot)
 values(e.organizer_id,e.rental_plan_id,t.id,e.id,case when start_at<=now() then 'active'::public.subscription_status else 'trialing'::public.subscription_status end,start_at,end_at,e.quoted_plan_name,e.agreed_amount_cents,e.quoted_currency,e.quoted_duration)
 returning id into sid;
 update public.payments set subscription_id=sid where id=p.id;
 insert into public.invoices(invoice_number,organizer_id,payment_id,subscription_id,plan_name,amount_cents,discount_cents,gst_cents,total_cents,currency,status)
 values('INV-'||to_char(now(),'YYYYMM')||'-'||lpad(nextval('public.invoice_number_seq')::text,5,'0'),e.organizer_id,p.id,sid,e.quoted_plan_name,e.quoted_price_cents,e.quoted_price_cents-e.agreed_amount_cents,0,e.agreed_amount_cents,e.quoted_currency,'succeeded');
 if start_at<=now() then
   update public.tournaments set status='active',subscription_id=sid,rental_plan_id=e.rental_plan_id,rental_starts_at=start_at,rental_ends_at=end_at where id=t.id;
 elsif t.status in ('draft','pending_payment') and (t.rental_ends_at is null or t.rental_ends_at<=now()) then
   update public.tournaments set status='pending_payment' where id=t.id;
 end if;
 update public.rental_enquiries set status='activated',activated_subscription_id=sid,reviewed_by=auth.uid(),reviewed_at=now() where id=e.id;
 insert into public.notifications(profile_id,type,title,body,link_url) values(e.organizer_id,'success',case when start_at<=now() then 'Rental activated' else 'Rental scheduled' end,format('Your rental is confirmed from %s to %s. Your invoice is ready.',start_at,end_at),'/dashboard/subscription');
 return sid;
end $$;

-- Public archive remains readable; draft preparation is allowed. All scoring
-- and organizer editing stop exactly at expiry, regardless of Cron delay.
create or replace function public.can_modify_tournament(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select public.is_tournament_staff(p_tournament_id) and exists (
 select 1 from public.tournaments t where t.id=p_tournament_id and t.deleted_at is null and t.status not in ('archived','suspended')
 and (t.rental_ends_at is null or t.rental_ends_at>now())
 and (t.subscription_id is null or exists(select 1 from public.subscriptions s where s.id=t.subscription_id and s.status='active' and s.starts_at<=now() and s.ends_at>now()))
 );
$$;
create or replace function public.is_tournament_scorekeeper(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(public.current_role_name() in ('scorekeeper','manager','organizer'),false) and public.can_modify_tournament(p_tournament_id)
;
$$;
create or replace function public.is_tournament_commentator(p_tournament_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(public.current_role_name() in ('commentator','manager','organizer'),false) and public.can_modify_tournament(p_tournament_id)
;
$$;
-- Staff assignments must not bypass rental expiry.
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='tournament_staff_assignments' and policyname='scorio_rental_assignment_insert') then
  create policy scorio_rental_assignment_insert on public.tournament_staff_assignments as restrictive for insert to authenticated with check(public.can_manage_tournament(tournament_id));
  create policy scorio_rental_assignment_update on public.tournament_staff_assignments as restrictive for update to authenticated using(public.can_manage_tournament(tournament_id)) with check(public.can_manage_tournament(tournament_id));
  create policy scorio_rental_assignment_delete on public.tournament_staff_assignments as restrictive for delete to authenticated using(public.can_manage_tournament(tournament_id));
 end if;
end $$;

create or replace function public.admin_suspend_subscription(p_subscription_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 update public.subscriptions set status='past_due' where id=p_subscription_id and status in ('active','trialing');
 if not found then raise exception 'Only active or scheduled rentals may be suspended'; end if;
 update public.tournaments set status='suspended' where subscription_id=p_subscription_id;
end $$;
create or replace function public.admin_resume_subscription(p_subscription_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 select * into s from public.subscriptions where id=p_subscription_id for update;
 if not found or s.status<>'past_due' or s.ends_at<=now() or s.tournament_id is null then raise exception 'Only an unexpired suspended tournament rental may be resumed'; end if;
 if exists(select 1 from public.subscriptions x where x.tournament_id=s.tournament_id and x.id<>s.id and x.status in ('active','trialing') and x.starts_at<s.ends_at and x.ends_at>s.starts_at) then raise exception 'Another rental overlaps this period'; end if;
 update public.subscriptions set status=case when s.starts_at<=now() then 'active'::public.subscription_status else 'trialing'::public.subscription_status end where id=s.id;
 if s.starts_at<=now() then update public.tournaments set status='active',subscription_id=s.id,rental_plan_id=s.plan_id,rental_starts_at=s.starts_at,rental_ends_at=s.ends_at where id=s.tournament_id and deleted_at is null; end if;
end $$;
create or replace function public.admin_cancel_subscription(p_subscription_id uuid,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 update public.subscriptions set status='cancelled',cancelled_at=now() where id=p_subscription_id and status in ('active','trialing','past_due') returning * into s;
 if not found then raise exception 'Rental is not cancellable'; end if;
 update public.tournaments set status=case when status in ('active','expiring','suspended') then 'archived'::public.tournament_status else status end,rental_ends_at=least(coalesce(rental_ends_at,now()),now()) where subscription_id=s.id;
 insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'info','Rental cancelled',coalesce(nullif(trim(p_reason),''),'Your rental was cancelled. Contact Scorio for assistance.'),'/dashboard/subscription');
end $$;
create or replace function public.admin_extend_subscription(p_subscription_id uuid,p_days integer)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions; new_end timestamptz;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 if not public.is_super_admin() then raise exception 'Not authorized'; end if;
 if p_days is null or p_days<1 or p_days>3650 then raise exception 'Extension must be between 1 and 3650 days'; end if;
 select * into s from public.subscriptions where id=p_subscription_id for update;
 if not found or s.status not in ('active','trialing','expired') or s.tournament_id is null then raise exception 'Select an active, scheduled or expired tournament rental'; end if;
 perform 1 from public.tournaments where id=s.tournament_id and deleted_at is null for update;
 if not found then raise exception 'Tournament not found'; end if;
 if exists(select 1 from public.subscriptions x where x.tournament_id=s.tournament_id and x.id<>s.id and x.status in ('active','trialing') and x.ends_at>now()) then raise exception 'Extend the latest rental or use the scheduled renewal instead'; end if;
 new_end:=greatest(s.ends_at,now())+make_interval(days=>p_days);
 update public.subscriptions set ends_at=new_end,status=case when s.starts_at>now() then 'trialing'::public.subscription_status else 'active'::public.subscription_status end,reminder_sent_at=null,expiry_notified_at=null where id=s.id;
 if s.starts_at<=now() then update public.tournaments set status='active',subscription_id=s.id,rental_plan_id=s.plan_id,rental_starts_at=case when s.ends_at<=now() then now() else s.starts_at end,rental_ends_at=new_end where id=s.tournament_id; end if;
 insert into public.notifications(profile_id,type,title,body,link_url) values(s.organizer_id,'success','Rental extended',format('Your rental now runs until %s.',new_end),'/dashboard/subscription');
end $$;

-- Safe to run repeatedly; never changes scores or deletes content.
create or replace function public.process_rental_lifecycle()
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.subscriptions;
begin
 perform pg_advisory_xact_lock(61490723001::bigint);
 for s in select x.* from public.subscriptions x join public.tournaments t on t.id=x.tournament_id where x.status='trialing' and x.rental_enquiry_id is not null and x.starts_at<=now() and x.ends_at>now() and t.deleted_at is null and t.status<>'suspended' order by x.starts_at for update of x skip locked loop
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

-- Explicit API grants for authorized RPCs; internal lifecycle only runs as privileged job.
do $$ declare f text; begin
 foreach f in array array['admin_link_rental_enquiry(uuid,uuid)','admin_confirm_rental_quote(uuid,bigint,timestamptz,text)','admin_approve_enquiry(uuid)','admin_contact_rental_enquiry(uuid)','admin_reject_enquiry(uuid,text)','cancel_own_rental_request(uuid)','admin_verify_rental_payment(uuid,bigint,text,text)','admin_activate_rental_enquiry(uuid)','admin_suspend_subscription(uuid)','admin_resume_subscription(uuid)','admin_cancel_subscription(uuid,text)','admin_extend_subscription(uuid,integer)'] loop
  execute 'revoke execute on function public.'||f||' from public,anon';
  execute 'grant execute on function public.'||f||' to authenticated';
 end loop;
end $$;
revoke execute on function public.process_rental_lifecycle() from public,anon,authenticated;
grant execute on function public.process_rental_lifecycle() to service_role;

do $$ declare t text; v_cmd text; expr text; begin
 foreach t in array array['match_lineups','match_official_assignments'] loop
  expr:='(public.is_super_admin() or exists(select 1 from public.matches m where m.id=match_id and public.can_modify_tournament(m.tournament_id)))';
  foreach v_cmd in array array['insert','update','delete'] loop
   if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='scorio_rental_'||v_cmd) then
    execute format('create policy scorio_rental_%s on public.%I as restrictive for %s to authenticated %s',v_cmd,t,v_cmd,case v_cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
   end if;
  end loop;
 end loop;
end $$;

-- Pending/draft and suspended sites must not become publicly readable.
drop policy if exists tournaments_public_read on public.tournaments;
create policy tournaments_public_read on public.tournaments for select
 using(is_public and deleted_at is null and status in ('active','expiring','archived'));

-- Allow a paid organizer to keep an archive, but never manufacture a free
-- archive by marking an unpaid draft as archived.
create or replace function public.guard_tournament_rental()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if current_user in ('anon','authenticated') and not public.is_super_admin() then
  if tg_op='INSERT' then
   if new.status<>'draft' or new.subscription_id is not null or new.rental_starts_at is not null or new.rental_ends_at is not null then
    raise exception 'New tournaments must start as drafts';
   end if;
  else
   if new.organizer_id is distinct from old.organizer_id or new.subscription_id is distinct from old.subscription_id
      or new.rental_starts_at is distinct from old.rental_starts_at or new.rental_ends_at is distinct from old.rental_ends_at
      or (old.subscription_id is not null and new.rental_plan_id is distinct from old.rental_plan_id) then
    raise exception 'Rental details are managed by Scorio';
   end if;
   if old.status in ('archived','suspended') or (old.rental_ends_at is not null and old.rental_ends_at<=now()) then
    raise exception 'Tournament is read-only';
   end if;
   if new.status in ('active','expiring','archived') and new.status is distinct from old.status
     and not (new.status='archived' and old.status in ('active','expiring'))
     and not exists(select 1 from public.subscriptions s where s.id=new.subscription_id and s.organizer_id=new.organizer_id
       and s.status='active' and s.starts_at<=now() and s.ends_at>now()) then
     raise exception 'An active rental is required to publish or archive this tournament';
   end if;
  end if;
 end if;
 return new;
end $$;

do $$ declare v_cmd text; expr text; begin
 expr:='(public.is_super_admin() or exists(select 1 from public.players pl join public.teams t on t.id=pl.team_id where pl.id=player_id and public.can_modify_tournament(t.tournament_id)))';
 foreach v_cmd in array array['insert','update','delete'] loop
  execute format('create policy scorio_rental_stat_%s on public.player_statistics as restrictive for %s to authenticated %s',v_cmd,v_cmd,case v_cmd when 'insert' then 'with check ('||expr||')' when 'delete' then 'using ('||expr||')' else 'using ('||expr||') with check ('||expr||')' end);
 end loop;
end $$;
