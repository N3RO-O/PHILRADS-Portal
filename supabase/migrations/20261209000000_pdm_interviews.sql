-- PDM: post-distribution monitoring interviews (PHILRADS, 2026-12-09).
--
-- * Enumerators (staff and volunteers, pdm.record) interview beneficiaries on their phones and send
--   each finished interview here. Interviews made with no signal wait on the phone and arrive later;
--   the id is made on the phone, so an interview sent twice is stored once.
-- * The answers are kept as they were given (jsonb, one key per question of the form version);
--   the forms themselves live in the app (src/pdm).
-- * Administrators and coordinators (pdm.read) see every interview, the summary and the Excel file,
--   and can delete one (a test or a duplicate). Everyone else sees only their own.
-- * Interviews aren't edited after they're sent.

insert into public.permissions (key, description) values
  ('pdm.record', 'Fill in post-distribution monitoring (PDM) interviews'),
  ('pdm.read', 'See every PDM interview, the summary and the Excel download, and delete interviews')
on conflict (key) do nothing;
insert into public.role_permissions (role_key, permission_key) values
  ('admin', 'pdm.record'),
  ('admin', 'pdm.read'),
  ('coordinator', 'pdm.record'),
  ('coordinator', 'pdm.read'),
  ('staff', 'pdm.record'),
  ('volunteer', 'pdm.record')
on conflict do nothing;

create table public.pdm_responses (
  id uuid primary key,
  form text not null check (form in ('assistance', 'shelter')),
  form_version integer not null default 1 check (form_version between 1 and 1000),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 65536),
  place text check (place is null or length(place) <= 200),
  ended_early text check (ended_early is null or length(ended_early) <= 120),
  interviewed_at timestamptz not null check (interviewed_at >= timestamptz '2026-01-01'),
  enumerator_id uuid default auth.uid() references public.profiles (id) on delete set null,
  enumerator_name text not null default '' check (length(enumerator_name) <= 120),
  created_at timestamptz not null default now()
);

comment on table public.pdm_responses is 'PDM interviews: one row per interview, answers keyed by question id (src/pdm).';

create index pdm_responses_form_idx on public.pdm_responses (form, interviewed_at desc);
create index pdm_responses_enumerator_idx on public.pdm_responses (enumerator_id);

-- Who interviewed comes from the account, not from what the phone says.
create or replace function public.pdm_response_stamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  new.enumerator_id := auth.uid();
  select coalesce(nullif(trim(p.full_name), ''), nullif(trim(p.display_name), ''))
    into v_name
    from public.profiles p
    where p.id = auth.uid();
  new.enumerator_name := left(coalesce(v_name, nullif(trim(new.enumerator_name), ''), 'Unknown'), 120);
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function public.pdm_response_stamp() from public, anon, authenticated;

create trigger pdm_responses_stamp
  before insert on public.pdm_responses
  for each row execute function public.pdm_response_stamp();

alter table public.pdm_responses enable row level security;

create policy pdm_responses_read on public.pdm_responses for select to authenticated
  using ((select public.has_permission('pdm.read')) or (enumerator_id = (select auth.uid()) and (select public.is_active_staff())));

create policy pdm_responses_insert on public.pdm_responses for insert to authenticated
  with check ((select public.has_permission('pdm.record')) and enumerator_id = (select auth.uid()));

create policy pdm_responses_delete on public.pdm_responses for delete to authenticated
  using ((select public.has_permission('pdm.read')));

revoke all on public.pdm_responses from anon;
revoke all on public.pdm_responses from authenticated;
grant select, insert, delete on public.pdm_responses to authenticated;
