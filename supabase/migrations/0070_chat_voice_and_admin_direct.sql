-- Preserve existing organizer support conversations; add private admin-to-admin threads.
alter table public.organizer_chat_messages alter column organizer_id drop not null;
alter table public.organizer_chat_messages add column admin_recipient_id uuid references public.profiles(id) on delete cascade;
alter table public.organizer_chat_messages add column deleted_at timestamptz;
alter table public.organizer_chat_messages drop constraint organizer_chat_messages_check;
alter table public.organizer_chat_messages drop constraint organizer_chat_messages_check1;
alter table public.organizer_chat_messages add constraint chat_thread_kind check (
 (organizer_id is not null and admin_recipient_id is null) or
 (organizer_id is null and admin_recipient_id is not null and admin_recipient_id<>sender_id and sender_role='super_admin')
);
alter table public.organizer_chat_messages add constraint chat_content check (
 (deleted_at is null and (length(btrim(body))>0 or attachment_path is not null)) or
 (deleted_at is not null and body='' and attachment_path is null)
);
alter table public.organizer_chat_messages add constraint chat_attachment check (
 (attachment_path is null and attachment_name is null and attachment_type is null and attachment_size is null) or
 (attachment_path is not null and attachment_name is not null and char_length(attachment_name) between 1 and 255
 and attachment_type is not null and attachment_type in ('image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/csv','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','video/mp4','video/webm','audio/mpeg','audio/webm','audio/ogg','audio/mp4','audio/wav','audio/aac')
 and attachment_size is not null and attachment_size between 1 and 20971520
 and ((organizer_id is not null and split_part(attachment_path,'/',1)=organizer_id::text and split_part(attachment_path,'/',2)=sender_id::text)
 or (admin_recipient_id is not null and split_part(attachment_path,'/',1)='admin' and split_part(attachment_path,'/',2)=admin_recipient_id::text and split_part(attachment_path,'/',3)=sender_id::text)))
);
create index chat_admin_thread on public.organizer_chat_messages(admin_recipient_id,sender_id,created_at desc) where admin_recipient_id is not null;
grant insert(admin_recipient_id) on public.organizer_chat_messages to authenticated;
drop policy chat_read on public.organizer_chat_messages;
create policy chat_read on public.organizer_chat_messages for select to authenticated using (
 (organizer_id is not null and (public.is_super_admin() or (organizer_id=auth.uid() and public.current_role_name()='organizer')))
 or (admin_recipient_id is not null and public.is_super_admin() and auth.uid() in (sender_id,admin_recipient_id))
);
drop policy chat_send on public.organizer_chat_messages;
create policy chat_send on public.organizer_chat_messages for insert to authenticated with check (
 sender_id=auth.uid() and read_at is null and deleted_at is null and
 ((organizer_id=auth.uid() and sender_role='organizer' and public.current_role_name()='organizer') or
 (sender_role='super_admin' and public.is_super_admin() and exists(
 select 1 from public.profiles p join public.roles r on r.id=p.role_id where p.deleted_at is null
 and ((p.id=organizer_chat_messages.organizer_id and r.name='organizer') or (p.id=organizer_chat_messages.admin_recipient_id and r.name='super_admin' and p.status='active')))))
 and (attachment_path is null or exists(select 1 from storage.objects o where o.bucket_id='scorio-chat' and o.name=organizer_chat_messages.attachment_path))
);
drop policy chat_mark_read on public.organizer_chat_messages;
create policy chat_mark_read on public.organizer_chat_messages for update to authenticated
using (read_at is null and deleted_at is null and (
 (organizer_id is not null and ((sender_role='organizer' and public.is_super_admin()) or (sender_role='super_admin' and organizer_id=auth.uid() and public.current_role_name()='organizer')))
 or (admin_recipient_id=auth.uid() and public.is_super_admin())))
with check (read_at is not null and deleted_at is null and (
 (organizer_id is not null and ((sender_role='organizer' and public.is_super_admin()) or (sender_role='super_admin' and organizer_id=auth.uid() and public.current_role_name()='organizer')))
 or (admin_recipient_id=auth.uid() and public.is_super_admin())));
-- A sender can retract their own message; keep a content-free tombstone for sync.
create function public.delete_chat_message(p_message_id uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not (public.is_super_admin() or public.current_role_name()='organizer') then raise exception 'Not authorized' using errcode='42501'; end if;
 update public.organizer_chat_messages set deleted_at=now(),body='',attachment_path=null,attachment_name=null,attachment_type=null,attachment_size=null
 where id=p_message_id and sender_id=auth.uid() and deleted_at is null
 and ((organizer_id is not null and (public.is_super_admin() or organizer_id=auth.uid())) or (admin_recipient_id is not null and public.is_super_admin()));
 if not found then raise exception 'Message not found or already deleted' using errcode='42501'; end if;
end;
$$;
revoke all on function public.delete_chat_message(uuid) from public,anon;
grant execute on function public.delete_chat_message(uuid) to authenticated;
update storage.buckets set allowed_mime_types=ARRAY(select distinct unnest(allowed_mime_types||array['audio/webm','audio/ogg','audio/mp4','audio/wav','audio/aac'])) where id='scorio-chat';
-- Existing broad super-admin policies are narrowed by restrictive policies for direct files.
drop policy chat_storage_select_guard on storage.objects;
create policy chat_storage_select_guard on storage.objects as restrictive for select to authenticated,anon using (
 bucket_id<>'scorio-chat' or
 (split_part(name,'/',1)='admin' and public.is_super_admin() and auth.uid()::text in (split_part(name,'/',2),split_part(name,'/',3)) and (split_part(name,'/',3)=auth.uid()::text or exists(select 1 from public.organizer_chat_messages m where m.attachment_path=name and m.deleted_at is null)))
 or (split_part(name,'/',1)<>'admin' and (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text)))
);
-- A deleted attachment is immediately hidden from other users even before physical cleanup.
create policy chat_storage_active_attachment on storage.objects as restrictive for select to authenticated,anon using (
 bucket_id<>'scorio-chat' or
 (case when split_part(name,'/',1)='admin' then split_part(name,'/',3) else split_part(name,'/',2) end =auth.uid()::text)
 or exists(select 1 from public.organizer_chat_messages m where m.attachment_path=name and m.deleted_at is null)
);
drop policy chat_storage_insert_guard on storage.objects;
create policy chat_storage_insert_guard on storage.objects as restrictive for insert to authenticated,anon with check (
 bucket_id<>'scorio-chat' or
 (split_part(name,'/',1)='admin' and public.is_super_admin() and split_part(name,'/',3)=auth.uid()::text and split_part(name,'/',2)<>auth.uid()::text and exists(select 1 from public.profiles p join public.roles r on p.role_id=r.id where p.id::text=split_part(storage.objects.name,'/',2) and p.status='active' and p.deleted_at is null and r.name='super_admin'))
 or (split_part(name,'/',1)<>'admin' and split_part(name,'/',2)=auth.uid()::text and (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text)))
);
create policy chat_storage_admin_upload on storage.objects for insert to authenticated with check (bucket_id='scorio-chat' and split_part(name,'/',1)='admin' and public.is_super_admin() and split_part(name,'/',3)=auth.uid()::text);
drop policy chat_storage_delete_guard on storage.objects;
create policy chat_storage_delete_guard on storage.objects as restrictive for delete to authenticated,anon using (
 bucket_id<>'scorio-chat' or
 ((case when split_part(name,'/',1)='admin' then public.is_super_admin() and split_part(name,'/',3)=auth.uid()::text else split_part(name,'/',2)=auth.uid()::text and (public.is_super_admin() or (public.current_role_name()='organizer' and split_part(name,'/',1)=auth.uid()::text)) end)
 and not exists(select 1 from public.organizer_chat_messages m where m.attachment_path=name))
);
create policy chat_storage_sender_cleanup on storage.objects for delete to authenticated using (
 bucket_id='scorio-chat' and (case when split_part(name,'/',1)='admin' then split_part(name,'/',3)=auth.uid()::text else split_part(name,'/',2)=auth.uid()::text end)
);
