-- Private, bidirectional support conversations independent of rental status.
create table public.organizer_chat_messages (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_role text not null check (sender_role in ('organizer','super_admin')),
  body text not null default '' check (char_length(body)<=4000),
  attachment_path text,
  attachment_name text,
  attachment_type text,
  attachment_size integer,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (length(btrim(body))>0 or attachment_path is not null),
  check (
    (attachment_path is null and attachment_name is null and attachment_type is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and char_length(attachment_name) between 1 and 255
        and attachment_type is not null and attachment_size is not null and attachment_type in ('image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/csv','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','video/mp4','video/webm','audio/mpeg')
        and attachment_size between 1 and 20971520
        and split_part(attachment_path,'/',1)=organizer_id::text
        and split_part(attachment_path,'/',2)=sender_id::text)
  )
);
create index organizer_chat_thread_time on public.organizer_chat_messages(organizer_id,created_at desc,id desc);
create index organizer_chat_unread on public.organizer_chat_messages(sender_role,organizer_id) where read_at is null;
alter table public.organizer_chat_messages enable row level security;
revoke all on public.organizer_chat_messages from public,anon,authenticated;
grant select on public.organizer_chat_messages to authenticated;
grant insert(organizer_id,sender_id,sender_role,body,attachment_path,attachment_name,attachment_type,attachment_size) on public.organizer_chat_messages to authenticated;
grant update(read_at) on public.organizer_chat_messages to authenticated;
create policy chat_read on public.organizer_chat_messages for select to authenticated using (
  public.is_super_admin() or (organizer_id=auth.uid() and public.current_role_name()='organizer')
);
create policy chat_send on public.organizer_chat_messages for insert to authenticated with check (
  sender_id=auth.uid() and read_at is null and
  ((sender_role='organizer' and organizer_id=auth.uid() and public.current_role_name()='organizer')
    or (sender_role='super_admin' and public.is_super_admin() and exists(
      select 1 from public.profiles p join public.roles r on r.id=p.role_id
      where p.id=organizer_chat_messages.organizer_id and p.deleted_at is null and r.name='organizer')))
  and (attachment_path is null or exists(select 1 from storage.objects o where o.bucket_id='scorio-chat' and o.name=organizer_chat_messages.attachment_path))
);
create policy chat_mark_read on public.organizer_chat_messages for update to authenticated
using (read_at is null and ((sender_role='organizer' and public.is_super_admin()) or (sender_role='super_admin' and organizer_id=auth.uid() and public.current_role_name()='organizer')))
with check (read_at is not null and ((sender_role='organizer' and public.is_super_admin()) or (sender_role='super_admin' and organizer_id=auth.uid() and public.current_role_name()='organizer')));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('scorio-chat','scorio-chat',false,20971520,array[
'image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/csv','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','video/mp4','video/webm','audio/mpeg'])
on conflict(id) do nothing;
create policy chat_storage_read on storage.objects for select to authenticated using (
  bucket_id='scorio-chat' and (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text))
);
create policy chat_storage_upload on storage.objects for insert to authenticated with check (
  bucket_id='scorio-chat' and split_part(name,'/',2)=auth.uid()::text and
  (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text))
);
-- Restrictive policies ensure older broad storage policies do not grant access to staff
-- or overwrite/delete attachments after delivery.
create policy chat_storage_select_guard on storage.objects as restrictive for select to authenticated,anon using (
 bucket_id<>'scorio-chat' or (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text))
);
create policy chat_storage_insert_guard on storage.objects as restrictive for insert to authenticated,anon with check (
 bucket_id<>'scorio-chat' or (split_part(name,'/',2)=auth.uid()::text and (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text)))
);
create policy chat_storage_no_overwrite on storage.objects as restrictive for update to authenticated,anon using (bucket_id<>'scorio-chat') with check (bucket_id<>'scorio-chat');
create policy chat_storage_delete_guard on storage.objects as restrictive for delete to authenticated,anon using (
 bucket_id<>'scorio-chat' or (split_part(name,'/',2)=auth.uid()::text
  and (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text))
  and not exists(select 1 from public.organizer_chat_messages m where m.attachment_path=name))
);
-- Realtime delivers only messages permitted by the chat_read policy.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.organizer_chat_messages;
  end if;
end $$;
