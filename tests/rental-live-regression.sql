-- Run by the project database owner. All fixtures and changes are rolled back.
-- Invoice sequence numbers, as in ordinary aborted transactions, may have gaps.
begin;
select set_config('scorio.owner',(select p.id::text from public.profiles p join public.roles r on p.role_id=r.id where r.name='organizer' and p.status='active' limit 1),true);
select set_config('scorio.admin',(select p.id::text from public.profiles p join public.roles r on p.role_id=r.id where r.name='super_admin' and p.status='active' limit 1),true);
select set_config('scorio.t',gen_random_uuid()::text,true),set_config('scorio.p',gen_random_uuid()::text,true),set_config('scorio.e1',gen_random_uuid()::text,true),set_config('scorio.e2',gen_random_uuid()::text,true),set_config('scorio.e3',gen_random_uuid()::text,true);
insert into public.rental_plans(id,name,slug,duration,price_cents) values(current_setting('scorio.p')::uuid,'Rental regression test','test-'||current_setting('scorio.p'),'1_week',1000);
insert into public.tournaments(id,organizer_id,name,slug,sport,status,is_public) values(current_setting('scorio.t')::uuid,current_setting('scorio.owner')::uuid,'Rental regression test','test-'||current_setting('scorio.t'),'football','draft',true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.owner'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.owner'),'role','authenticated')::text,true);
do $$ declare t uuid:=current_setting('scorio.t')::uuid; p uuid:=current_setting('scorio.p')::uuid; e uuid:=current_setting('scorio.e1')::uuid;
begin
  if public.current_role_name() is distinct from 'organizer' then raise exception 'Test organizer unavailable'; end if;
  if not public.can_modify_tournament(t) then raise exception 'Draft preparation denied'; end if;
  begin update public.tournaments set status='archived' where id=t; raise exception 'TEST_FAIL: free archive'; exception when others then if sqlerrm like 'TEST_FAIL:%' then raise; end if; end;
  insert into public.rental_enquiries(id,organizer_id,rental_plan_id,tournament_id,organization_name,contact_name,contact_phone,contact_email,status,quoted_price_cents)
  values(e,auth.uid(),p,t,'Test','Test','123','test@example.test','activated',1);
  if not exists(select 1 from public.rental_enquiries where id=e and status='pending' and quoted_price_cents=1000) then raise exception 'Snapshot or forged-status prevention failed'; end if;
  begin
    insert into public.rental_enquiries(organizer_id,rental_plan_id,tournament_id,organization_name,contact_name,contact_phone,contact_email) values(auth.uid(),p,t,'Test','Test','123','test@example.test');
    raise exception 'TEST_FAIL: duplicate request';
  exception when others then if sqlerrm like 'TEST_FAIL:%' then raise; end if; end;
  begin perform public.admin_confirm_rental_quote(e,900,now(),null); raise exception 'TEST_FAIL: owner confirms own contract'; exception when others then if sqlerrm like 'TEST_FAIL:%' then raise; end if; end;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin if exists(select 1 from public.tournaments where id=current_setting('scorio.t')::uuid) then raise exception 'Public draft leak'; end if; end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.admin'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.admin'),'role','authenticated')::text,true);
do $$ declare e uuid:=current_setting('scorio.e1')::uuid; sid uuid; sid2 uuid;
begin
  if not public.is_super_admin() then raise exception 'Test admin unavailable'; end if;
  begin perform public.admin_activate_rental_enquiry(e); raise exception 'TEST_FAIL: unpaid activation'; exception when others then if sqlerrm like 'TEST_FAIL:%' then raise; end if; end;
  perform public.admin_confirm_rental_quote(e,900,now(), 'WhatsApp agreed');
  begin perform public.admin_verify_rental_payment(e,800,'UPI','TEST-'||e); raise exception 'TEST_FAIL: incorrect amount accepted'; exception when others then if sqlerrm like 'TEST_FAIL:%' then raise; end if; end;
  perform public.admin_verify_rental_payment(e,900,'UPI','TEST-'||e);
  sid:=public.admin_activate_rental_enquiry(e);
  sid2:=public.admin_activate_rental_enquiry(e);
  if sid is distinct from sid2 then raise exception 'Activation not idempotent'; end if;
  if not exists(select 1 from public.subscriptions s join public.invoices i on i.subscription_id=s.id join public.payments p on p.id=i.payment_id where s.id=sid and s.status='active' and s.ends_at=s.starts_at+interval '7 days' and i.total_cents=900 and i.discount_cents=100 and p.amount_cents=900 and p.status='succeeded') then raise exception 'Contract reconciliation failed'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.owner'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.owner'),'role','authenticated')::text,true);
insert into public.rental_enquiries(id,organizer_id,rental_plan_id,tournament_id,organization_name,contact_name,contact_phone,contact_email)
values(current_setting('scorio.e2')::uuid,auth.uid(),current_setting('scorio.p')::uuid,current_setting('scorio.t')::uuid,'Test','Test','123','test@example.test');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.admin'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.admin'),'role','authenticated')::text,true);
do $$ declare e uuid:=current_setting('scorio.e2')::uuid; sid uuid; previous_end timestamptz;
begin
  select ends_at into previous_end from public.subscriptions where rental_enquiry_id=current_setting('scorio.e1')::uuid;
  perform public.admin_confirm_rental_quote(e,1000,now(),null);
  perform public.admin_verify_rental_payment(e,1000,'UPI','TEST-'||e);
  sid:=public.admin_activate_rental_enquiry(e);
  if not exists(select 1 from public.subscriptions where id=sid and status='trialing' and starts_at=previous_end and ends_at=previous_end+interval '7 days') then raise exception 'Renewal lost prepaid rental days'; end if;
  if exists(select 1 from public.tournaments where id=current_setting('scorio.t')::uuid and subscription_id=sid) then raise exception 'Renewal replaced active contract too early'; end if;
end $$;
reset role;
-- Simulate the passage of time without waiting or committing any fixture.
update public.subscriptions set starts_at=now()-interval '8 days',ends_at=now()-interval '1 day' where rental_enquiry_id=current_setting('scorio.e1')::uuid;
update public.subscriptions set starts_at=now()-interval '1 minute',ends_at=now()+interval '6 days' where rental_enquiry_id=current_setting('scorio.e2')::uuid;
update public.tournaments set rental_starts_at=now()-interval '8 days',rental_ends_at=now()-interval '1 day' where id=current_setting('scorio.t')::uuid;
select public.process_rental_lifecycle();
do $$ begin
 if not exists(select 1 from public.tournaments t join public.subscriptions s on s.id=t.subscription_id where t.id=current_setting('scorio.t')::uuid and t.status='active' and s.rental_enquiry_id=current_setting('scorio.e2')::uuid and s.status='active') then raise exception 'Scheduled renewal did not activate'; end if;
end $$;
update public.subscriptions set starts_at=now()-interval '8 days',ends_at=now()-interval '1 day' where rental_enquiry_id=current_setting('scorio.e2')::uuid;
update public.tournaments set rental_starts_at=now()-interval '8 days',rental_ends_at=now()-interval '1 day' where id=current_setting('scorio.t')::uuid;
select public.process_rental_lifecycle();
select public.process_rental_lifecycle();
set local role anon;
select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{"role":"anon"}',true);
do $$ begin if not exists(select 1 from public.tournaments where id=current_setting('scorio.t')::uuid and status='archived') then raise exception 'Archive not readable by public'; end if; end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.owner'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.owner'),'role','authenticated')::text,true);
do $$ declare t uuid:=current_setting('scorio.t')::uuid;
begin
 if public.can_modify_tournament(t) or public.is_tournament_scorekeeper(t) or public.is_tournament_commentator(t) then raise exception 'Archive still writable'; end if;
 begin update public.tournaments set status='active' where id=t; if found then raise exception 'TEST_FAIL: archive reactivated by organizer'; end if; exception when others then if sqlerrm like 'TEST_FAIL:%' then raise; end if; end;
 insert into public.rental_enquiries(id,organizer_id,rental_plan_id,tournament_id,organization_name,contact_name,contact_phone,contact_email)
 values(current_setting('scorio.e3')::uuid,auth.uid(),current_setting('scorio.p')::uuid,t,'Test','Test','123','test@example.test');
 perform public.cancel_own_rental_request(current_setting('scorio.e3')::uuid);
 if not exists(select 1 from public.rental_enquiries where id=current_setting('scorio.e3')::uuid and status='cancelled') then raise exception 'Cancellation failed'; end if;
end $$;
reset role;
rollback;
select 'PASS: draft permissions, forged status, duplicate requests, admin authorization, payment, exact amount, idempotency, invoice, uninterrupted renewal, scheduled activation, public read-only archive and cancellation; fixtures rolled back' as result;
