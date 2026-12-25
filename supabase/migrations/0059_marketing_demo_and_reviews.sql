-- Separate marketing demo configuration from actual tournament records.
insert into public.system_settings(key,value,description)
values ('marketing_demo','{"title":"Indian Super League","shortTitle":"ISL","season":"2026–27","subtitle":"The beautiful game. Every match, every moment.","clubs":[{"name":"Kerala Blasters FC","short":"KBFC","color":"#FFD43B"},{"name":"Mohun Bagan SG","short":"MBSG","color":"#24B67A"},{"name":"Bengaluru FC","short":"BFC","color":"#4DA3FF"},{"name":"Mumbai City FC","short":"MCFC","color":"#72C7F1"},{"name":"FC Goa","short":"FCG","color":"#FF8D48"},{"name":"East Bengal FC","short":"EBFC","color":"#F96E60"}],"matches":[{"home":0,"away":1,"score":"2 – 1","detail":"Second half · 67′"},{"home":2,"away":3,"score":"17:30","detail":"Upcoming"},{"home":4,"away":5,"score":"19:30","detail":"Upcoming"}],"standings":[{"played":3,"points":7},{"played":3,"points":6},{"played":3,"points":4},{"played":3,"points":2},{"played":3,"points":3},{"played":3,"points":1}]}'::jsonb,'Public marketing demo content (illustrative, not live competition data)')
on conflict (key) do nothing;
create policy marketing_demo_public_read on public.system_settings for select to anon, authenticated using (key='marketing_demo');

create table public.marketing_reviews (
 id uuid primary key default gen_random_uuid(),
 submitted_by uuid unique default auth.uid() references auth.users(id) on delete cascade,
 author_name text not null check (char_length(btrim(author_name)) between 2 and 80),
 author_role text not null check (char_length(btrim(author_role)) between 2 and 120),
 message text not null check (char_length(btrim(message)) between 15 and 700),
 rating int not null check (rating between 1 and 5),
 status text not null default 'pending' check (status in ('pending','published','hidden','rejected')),
 created_at timestamptz not null default now()
);
alter table public.marketing_reviews enable row level security;
revoke all on public.marketing_reviews from public, anon, authenticated;
grant select (id,author_name,author_role,message,rating,status,created_at) on public.marketing_reviews to anon,authenticated;
grant insert (author_name,author_role,message,rating) on public.marketing_reviews to authenticated;
grant update (author_name,author_role,message,rating,status) on public.marketing_reviews to authenticated;
grant delete on public.marketing_reviews to authenticated;
create policy marketing_reviews_public_read on public.marketing_reviews for select to anon,authenticated using (status='published');
create policy marketing_reviews_own_read on public.marketing_reviews for select to authenticated using (submitted_by=(select auth.uid()));
create policy marketing_reviews_customer_submit on public.marketing_reviews for insert to authenticated with check (
 submitted_by=(select auth.uid()) and status='pending' and
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.status='active' and p.deleted_at is null)
);
create policy marketing_reviews_admin_read on public.marketing_reviews for select to authenticated using ((select public.is_super_admin()));
create policy marketing_reviews_admin_update on public.marketing_reviews for update to authenticated using ((select public.is_super_admin())) with check ((select public.is_super_admin()));
create policy marketing_reviews_admin_delete on public.marketing_reviews for delete to authenticated using ((select public.is_super_admin()));
create index marketing_reviews_status_created_idx on public.marketing_reviews(status,created_at desc);
