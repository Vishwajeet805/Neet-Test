# Product Specification — NEET OMR Practice

> Last updated: 2026-12-10.

## 1. Product scope

Students already have physical question papers. They solve on paper, record their selected options in a digital OMR response sheet, upload their own answer-key PDF, review extracted answers, and calculate their result. The app does not contain question statements/options.

## 2. Exam model

- 180 questions, four options each.
- Physics 1–45, Chemistry 46–90, Botany 91–135, Zoology 136–180.
- Default 180-minute deadline and +4/-1/0 marking.
- Preserve legacy PDF extraction, manual correction, question/subject analysis and print-to-PDF.

## 3. Persistence model

### Local-first

IndexedDB is the immediate source for recovery. Every meaningful attempt snapshot is saved locally before cloud sync is attempted. Local save status and cloud sync status must never be conflated. Browser storage is device/profile/origin scoped and may be cleared by the user or browser.

### Cloud

Supabase PostgreSQL table `public.omr_attempts` stores one JSON snapshot per attempt, keyed by stable UUID, with authenticated `user_id`, stage, timestamps, schema version, and private answer-key object path. Upsert on attempt ID makes retries idempotent. The browser must verify that the active Supabase user matches the attempt owner before upload/write.

Answer-key PDFs are stored in the private `omr-answer-keys` bucket under `{auth.uid()}/{attempt_id}/{unique-file-name}`. PDFs are never public. The JSON snapshot excludes the binary Blob; it retains filename, size, and private storage path.

The initial implementation syncs after a successful IndexedDB write and exposes a cloud attempt listing function. A durable IndexedDB outbox, automatic retry across browser restarts, remote restore/merge and cross-device conflict resolution remain incomplete. Therefore this is an initial cloud backup, not yet a complete cross-device recovery guarantee.

## 4. Security and authorization

- Supabase Auth identifies each student.
- RLS is enabled and forced on `public.omr_attempts`; select/insert/update/delete policies require `auth.uid() = user_id`.
- Private Storage policies require the first object path segment to equal `auth.uid()`.
- Students cannot access other students' rows or answer-key PDFs.
- Never ship service-role credentials to the browser; use only project URL and publishable/anon key.
- Admin role and dashboard are deferred; no student-controlled metadata can grant admin access.

## 5. Failure behaviour

- IndexedDB save failure is surfaced; do not claim local save succeeded.
- Cloud failure must not discard a successfully saved local attempt.
- UI must show local-save and cloud-sync states independently.
- Do not delete a local attempt after cloud upload.
- If PDF upload succeeds but row upsert fails, retry may leave an orphaned private object; cleanup/retention job is future work.

## 6. Migration and verification

Apply `supabase/migrations/202612100001_omr_cloud_attempts.sql` to the target Supabase project. Verify two separate student accounts cannot read, update, or delete one another's attempts or files. Test PDF upload and owner-only download. Cloud features are not considered production-ready until project-level RLS verification and durable retry/recovery are complete.

## 7. Documentation contract

Update this specification and roadmap in the same commit as any schema, behaviour, security, or architecture change. Update docs/agents.md when contributor rules change.


## 8. Cloud sync implementation status

The migration `supabase/migrations/202612100001_omr_cloud_attempts.sql` creates the owner-scoped attempt table and private answer-key bucket with row/object policies. The frontend syncs a snapshot only after the IndexedDB write resolves successfully, serializes cloud upserts, verifies the active auth user matches the attempt owner, and retries the current snapshot when the browser returns online. The latest cloud attempt can be restored on a new browser/device; its private PDF is downloaded under the same authenticated session.

Known limitations: there is not yet a durable IndexedDB outbox for queued snapshots across browser restarts, full history UI, explicit remote-vs-local conflict resolution, orphaned storage object cleanup, or verified two-user RLS tests against the real Supabase project. The application is not production-ready until those checks are completed. A local attempt remains the primary copy until cloud backup reports success.
