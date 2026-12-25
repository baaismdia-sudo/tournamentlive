insert into public.system_settings(key,value,description) values ('marketing_content','{}'::jsonb,'Marketing website studio content') on conflict(key) do nothing;
create policy marketing_content_public_read on public.system_settings for select to anon,authenticated using (key='marketing_content');
