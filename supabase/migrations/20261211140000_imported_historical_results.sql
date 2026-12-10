-- Historical result summaries are separate from live OMR attempt snapshots.
create table if not exists public.omr_imported_results (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  test_name text not null check (char_length(btrim(test_name)) between 1 and 100),
  exam_date date,
  imported_at timestamptz not null default now(),
  source_file_name text not null,
  score numeric not null check (score >= 0),
  max_marks numeric not null check (max_marks > 0 and score <= max_marks),
  correct integer check (correct is null or correct >= 0),
  wrong integer check (wrong is null or wrong >= 0),
  skipped integer check (skipped is null or skipped >= 0),
  accuracy numeric check (accuracy is null or (accuracy >= 0 and accuracy <= 100)),
  subject_stats jsonb not null default '[]'::jsonb,
  constraint omr_imported_results_owner_id_unique unique (user_id, id)
);

create index if not exists omr_imported_results_user_imported_idx
  on public.omr_imported_results (user_id, imported_at desc);

alter table public.omr_imported_results enable row level security;
alter table public.omr_imported_results force row level security;

revoke all on table public.omr_imported_results from public, anon;
grant select, insert, delete on table public.omr_imported_results to authenticated;

create policy "Students read own imported OMR results"
  on public.omr_imported_results for select
  to authenticated using ((select auth.uid()) = user_id);

create policy "Students import own historical OMR results"
  on public.omr_imported_results for insert
  to authenticated with check ((select auth.uid()) = user_id);

create policy "Students delete own imported OMR results"
  on public.omr_imported_results for delete
  to authenticated using ((select auth.uid()) = user_id);
