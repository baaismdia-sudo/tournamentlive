-- Run as database owner; no production records persist. Invoice sequence gaps are harmless.
begin;
select set_config('scorio.owner',(select p.id::text from public.profiles p join public.roles r on p.role_id=r.id where r.name='organizer' and p.status='active' limit 1),true);
select set_config('scorio.admin',(select p.id::text from public.profiles p join public.roles r on p.role_id=r.id where r.name='super_admin' and p.status='active' limit 1),true);
select set_config('scorio.t1',gen_random_uuid()::text,true),set_config('scorio.t2',gen_random_uuid()::text,true),set_config('scorio.t3',gen_random_uuid()::text,true),set_config('scorio.e',gen_random_uuid()::text,true),set_config('scorio.ext',gen_random_uuid()::text,true);
insert into public.tournaments(id,organizer_id,name,slug,sport,status,is_public)
select x::uuid,current_setting('scorio.owner')::uuid,'Rental tier regression','test-'||x,'football','draft',true from unnest(array[current_setting('scorio.t1'),current_setting('scorio.t2'),current_setting('scorio.t3')]) x;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.owner'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.owner'),'role','authenticated')::text,true);
do $$ declare t1 uuid:=current_setting('scorio.t1')::uuid;t2 uuid:=current_setting('scorio.t2')::uuid;p uuid; e uuid:=current_setting('scorio.e')::uuid;
begin
 select id into p from public.rental_plans where slug='scorio-essential-1_day';
 begin insert into public.rental_enquiries(organizer_id,rental_plan_id,tournament_id,slot_tournament_ids,organization_name,contact_name,contact_phone,contact_email) values(auth.uid(),p,t1,array[t1,t2],'Test','Test','123','test@example.test');raise exception 'TEST_FAIL: Essential accepted 2 tournaments';exception when others then if sqlerrm like 'TEST_FAIL:%' then raise;end if;end;
 select id into p from public.rental_plans where slug='scorio-premium-1_day';
 insert into public.rental_enquiries(id,organizer_id,rental_plan_id,tournament_id,slot_tournament_ids,organization_name,contact_name,contact_phone,contact_email,slot_limit_snapshot,quoted_price_cents)
 values(e,auth.uid(),p,t1,array[t1,t2],'Test','Test','123','test@example.test',20,1);
 if not exists(select 1 from public.rental_enquiries where id=e and slot_limit_snapshot=2 and quoted_price_cents=49900 and cardinality(slot_tournament_ids)=2) then raise exception 'Premium snapshot failed';end if;
 begin perform public.admin_set_rental_request_slots(e,array[t1],20,'fake');raise exception 'TEST_FAIL: organizer override';exception when others then if sqlerrm like 'TEST_FAIL:%' then raise;end if;end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.admin'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.admin'),'role','authenticated')::text,true);
do $$ declare e uuid:=current_setting('scorio.e')::uuid; sid uuid; other uuid;
begin
 perform public.admin_confirm_rental_quote(e,49900,now(),null);
 perform public.admin_verify_rental_payment(e,49900,'UPI','TEST-'||e);
 sid:=public.admin_activate_rental_enquiry(e);
 perform set_config('scorio.sid',sid::text,true);
 select id into other from public.subscriptions where bundle_enquiry_id=e and slot_no=2;
 if (select count(*) from public.subscriptions where bundle_enquiry_id=e and starts_at=(select starts_at from public.subscriptions where id=sid) and ends_at=(select ends_at from public.subscriptions where id=sid))<>2 then raise exception 'Bundle same dates failed';end if;
 if (select count(*) from public.invoices where payment_id=(select payment_id from public.rental_enquiries where id=e))<>1 then raise exception 'Double invoice';end if;
 perform set_config('scorio.other',other::text,true);
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.owner'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.owner'),'role','authenticated')::text,true);
do $$ declare e uuid:=current_setting('scorio.ext')::uuid;s uuid:=current_setting('scorio.sid')::uuid;t uuid:=current_setting('scorio.t1')::uuid;p uuid;
begin
 select plan_id into p from public.subscriptions where id=s;
 begin insert into public.rental_enquiries(organizer_id,rental_plan_id,tournament_id,addon_subscription_id,addon_hours,organization_name,contact_name,contact_phone,contact_email) values(auth.uid(),p,current_setting('scorio.t3')::uuid,s,2,'Test','Test','123','test@example.test');raise exception 'TEST_FAIL: wrong tournament add-on';exception when others then if sqlerrm like 'TEST_FAIL:%' then raise;end if;end;
 insert into public.rental_enquiries(id,organizer_id,rental_plan_id,tournament_id,addon_subscription_id,addon_hours,organization_name,contact_name,contact_phone,contact_email) values(e,auth.uid(),p,t,s,2,'Test','Test','123','test@example.test');
 if not exists(select 1 from public.rental_enquiries where id=e and quoted_price_cents=7900 and quoted_duration='hours') then raise exception 'Addon price snapshot failed';end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('scorio.admin'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('scorio.admin'),'role','authenticated')::text,true);
do $$ declare e uuid:=current_setting('scorio.ext')::uuid;s uuid:=current_setting('scorio.sid')::uuid;other uuid:=current_setting('scorio.other')::uuid; prior_end timestamptz;new_slot uuid;
begin
 select ends_at into prior_end from public.subscriptions where id=s;
 perform public.admin_confirm_rental_quote(e,7900,now(),null);
 perform public.admin_verify_rental_payment(e,7900,'UPI','TEST-'||e);
 perform public.admin_activate_rental_enquiry(e);
 if not exists(select 1 from public.subscriptions where id=s and ends_at=prior_end+interval '2 hours' and addon_used_hours=2) then raise exception 'Addon extension failed';end if;
 if not exists(select 1 from public.subscriptions where id=other and ends_at=prior_end and addon_used_hours=0) then raise exception 'Addon affected other slot';end if;
 new_slot:=public.admin_assign_rental_slot(other,current_setting('scorio.t3')::uuid,true,'Regression correction');
 if not exists(select 1 from public.subscriptions where id=new_slot and slot_no=2 and ends_at=prior_end) then raise exception 'Replacement failed';end if;
 if not exists(select 1 from public.tournaments where id=current_setting('scorio.t2')::uuid and status='archived') then raise exception 'Old archive lost';end if;
 if not exists(select 1 from public.tournaments where id=current_setting('scorio.t3')::uuid and subscription_id=new_slot and status='active') then raise exception 'New slot not active';end if;
end $$;
reset role;
rollback;
select 'PASS: Essential cap; Premium slots/snapshot; unauthorized override; shared period/single invoice; tournament-specific add-on; slot replacement and archive retention' result;
