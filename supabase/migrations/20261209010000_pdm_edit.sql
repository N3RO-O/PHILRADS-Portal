-- PDM: interviews can be corrected after they're sent (PHILRADS, 2026-12-09).
--
-- * Who may correct one: the enumerator who did it (while they still have pdm.record), and anyone
--   with pdm.read (administrators and coordinators).
-- * Only the answers change (and what's read from them: the place, why it ended early, the form
--   version). Who interviewed, when, and the id stay as they were.
-- * The last correction is kept on the row: when, and by whom (from the account, not the phone).

alter table public.pdm_responses
  add column edited_at timestamptz,
  add column edited_by_name text check (edited_by_name is null or length(edited_by_name) <= 120);

create or replace function public.pdm_response_edit_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  new.id := old.id;
  new.form := old.form;
  new.interviewed_at := old.interviewed_at;
  new.enumerator_id := old.enumerator_id;
  new.enumerator_name := old.enumerator_name;
  new.created_at := old.created_at;
  select coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.display_name), ''))
    into v_name
    from public.profiles p
    where p.id = auth.uid();
  new.edited_at := now();
  new.edited_by_name := left(coalesce(v_name, 'Unknown'), 120);
  return new;
end;
$$;

revoke execute on function public.pdm_response_edit_stamp() from public, anon, authenticated;

create trigger pdm_responses_edit_stamp
  before update on public.pdm_responses
  for each row execute function public.pdm_response_edit_stamp();

create policy pdm_responses_update on public.pdm_responses for update to authenticated
  using (
    (select public.has_permission('pdm.read'))
    or (enumerator_id = (select auth.uid()) and (select public.has_permission('pdm.record')) and (select public.is_active_staff()))
  )
  with check (
    (select public.has_permission('pdm.read'))
    or (enumerator_id = (select auth.uid()) and (select public.has_permission('pdm.record')) and (select public.is_active_staff()))
  );

grant update (answers, place, ended_early, form_version) on public.pdm_responses to authenticated;
