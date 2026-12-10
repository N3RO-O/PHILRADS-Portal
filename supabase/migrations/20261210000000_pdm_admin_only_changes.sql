-- PDM: only administrators correct or delete an interview (PHILRADS, 2026-12-10).
--
-- * New permission pdm.manage, given to the admin role only.
-- * Correcting (update) and deleting an interview need pdm.manage. Before this, coordinators
--   (pdm.read) could delete and correct any interview, and enumerators could correct their own.
-- * Seeing every interview, the summary and the Excel file stays with pdm.read (admins and
--   coordinators); enumerators still see their own.

insert into public.permissions (key, description) values
  ('pdm.manage', 'Correct and delete PDM interviews')
on conflict (key) do nothing;
update public.permissions set description = 'See every PDM interview, the summary and the Excel download' where key = 'pdm.read';
insert into public.role_permissions (role_key, permission_key) values ('admin', 'pdm.manage') on conflict do nothing;

drop policy if exists pdm_responses_update on public.pdm_responses;
create policy pdm_responses_update on public.pdm_responses for update to authenticated
  using ((select public.has_permission('pdm.manage')))
  with check ((select public.has_permission('pdm.manage')));

drop policy if exists pdm_responses_delete on public.pdm_responses;
create policy pdm_responses_delete on public.pdm_responses for delete to authenticated
  using ((select public.has_permission('pdm.manage')));
