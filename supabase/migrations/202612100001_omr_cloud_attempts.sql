-- Student-owned cloud backup for OMR attempts.
-- Apply with Supabase CLI: supabase db push
create table if not exists public.omr_attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stage text not null check (stage in ('home','answering','key_review','result')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  payload jsonb not null,
  answer_key_storage_path text,
  schema_version integer not null default 1,
  constraint omr_attempts_owner_id_unique unique (user_id, id)
);

create index if not exists omr_attempts_user_updated_idx
  on public.omr_attempts (user_id, updated_at desc);

alter table public.omr_attempts enable row level security;
alter table public.omr_attempts force row level security;

create policy "Students read own OMR attempts"
  on public.omr_attempts for select
  to authenticated using ((select auth.uid()) = user_id);

create policy "Students create own OMR attempts"
  on public.omr_attempts for insert
  to authenticated with check ((select auth.uid()) = user_id);

create policy "Students update own OMR attempts"
  on public.omr_attempts for update
  to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Students delete own OMR attempts"
  on public.omr_attempts for delete
  to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('omr-answer-keys', 'omr-answer-keys', false, 20971520, array['application/pdf'])
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array['application/pdf'];

create policy "Students read own OMR answer keys"
  on storage.objects for select
  to authenticated using (
    bucket_id = 'omr-answer-keys'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Students upload own OMR answer keys"
  on storage.objects for insert
  to authenticated with check (
    bucket_id = 'omr-answer-keys'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Students update own OMR answer keys"
  on storage.objects for update
  to authenticated using (
    bucket_id = 'omr-answer-keys'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  ) with check (
    bucket_id = 'omr-answer-keys'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Students delete own OMR answer keys"
  on storage.objects for delete
  to authenticated using (
    bucket_id = 'omr-answer-keys'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
