-- Score-event mappings are shared reference data, not client-editable rows.
alter table public.event_stat_mappings enable row level security;
create policy event_stat_mappings_read on public.event_stat_mappings for select using (true);
create policy event_stat_mappings_admin_write on public.event_stat_mappings for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
