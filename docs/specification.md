# Product Specification — NEET OMR Practice

> Last updated: 2026-12-12 (post-test mistake analysis).

## 1. Product scope

Students already have physical question papers. They solve on paper, record their selected options in a digital OMR response sheet, upload their own answer-key PDF, review extracted answers, and calculate their result. The app does not contain question statements/options.

## 2. Exam model

- 180 questions, four options each.
- Physics 1–45, Chemistry 46–90, Botany 91–135, Zoology 136–180.
- Default 180-minute deadline and +4/-1/0 marking.
- Preserve legacy PDF extraction, manual correction, question/subject analysis and print-to-PDF.

## 3. Persistence model

### Local-first and durable outbox

IndexedDB schema version 2 is the immediate recovery source. Upgrading from version 1 adds the pending-sync object store while preserving existing attempt records. The attempts and pending-sync stores are updated in one read-write transaction. Every meaningful attempt snapshot is saved locally before cloud sync is attempted. The attempt and its pending-sync outbox entry are written in one IndexedDB transaction. The outbox is keyed by attempt ID and retains the newest unsynced snapshot, including the answer-key Blob. Browser restart does not discard queued work. Cloud sync removes only the exact snapshot version acknowledged by Supabase; a newer edit queued during an upload remains pending. Local history reads are scoped by user ID, and pending snapshots are read from the outbox by owner.

### Cloud

Supabase PostgreSQL table public.omr_attempts stores one JSON snapshot per attempt, keyed by stable UUID, with authenticated user_id, stage, timestamps, schema version, and private answer-key object path. Upsert on attempt ID makes retries idempotent. The browser verifies that the active Supabase user matches the attempt owner before upload/write.

Answer-key PDFs are stored in the private omr-answer-keys bucket under a per-user/per-attempt path. PDFs are never public. The JSON snapshot excludes the binary Blob; it retains filename, size, and private storage path. The storage path is deterministic per attempt and filename, allowing safe retry after an interrupted upload.

The sync queue processes each owner's pending snapshots sequentially. A failed upload remains in IndexedDB and is reported, but does not prevent independent attempts later in the queue from being uploaded. Acknowledgement removes only the exact snapshot version that succeeded.

### History, attempt detail, restore and comparison

History provides a detail route for each attempt. Evaluated attempts expose the saved result, subject-wise metrics and all 180 question-level response/key/status/flag records. In-progress attempts show response progress and their stage. A student can explicitly restore a selected attempt from history rather than being limited to the most recently updated attempt. The selected attempt is resolved from the signed-in owner's local IndexedDB record and cloud history; cloud lookup filters by both authenticated user ID and attempt ID. If the cloud snapshot is newer or is the only copy, any associated answer-key PDF is downloaded from the private bucket under the same authenticated session, then the complete selected snapshot is persisted to IndexedDB before it is loaded into the editable workspace.

Students can select two history records for side-by-side comparison of score, accuracy, correct/wrong/blank counts and subject accuracy. Comparison is read-only and does not mutate either attempt.

### History and dashboard

History merges all local attempts with rows returned by the authenticated cloud query. The newest snapshot by updatedAt wins for a given attempt ID. Merged history is ordered by updatedAt descending (most recently changed attempt first), with attempt ID as a deterministic tie-breaker for equal timestamps. Creation time does not control recent-activity ordering. Dashboard and performance views calculate totals, best score, average accuracy and subject-level accuracy from evaluated attempts. Cloud read failures leave local history visible with a warning.

History also displays cloud backup readiness: whether cloud backup is configured, how many snapshots remain in the local outbox, and whether a refresh/retry is available. A signed-in student can manually refresh cloud history and flush pending backups. The action is disabled while offline or already running. Successful local attempts are never deleted when cloud backup fails.

## 4. Security and authorization

- Supabase Auth identifies each student.
- RLS is enabled and forced on public.omr_attempts; select/insert/update/delete policies require auth.uid() = user_id.
- PostgreSQL table grants allow SELECT/INSERT/UPDATE/DELETE to authenticated only; anon has no table access. RLS continues to restrict every authenticated operation to rows where auth.uid() = user_id.
- Private Storage policies require the first object path segment to equal auth.uid().
- Students cannot access other students' rows or answer-key PDFs.
- Never ship service-role credentials to the browser; use only project URL and publishable/anon key.
- Admin role and dashboard are deferred; no student-controlled metadata can grant admin access.

### Administrator access\n\nAdministrator roles are stored in the non-exposed private.user_roles table. Browser clients have no table privileges and cannot self-assign roles. The public is_admin() RPC is executable only by authenticated users and returns a boolean from the private role table. The get_admin_dashboard() RPC verifies the caller is an administrator before returning aggregate platform counts and student account activity. The RPC runs with a fixed search_path and returns only required summary fields, not full attempt payloads or answer-key paths. An additional SELECT policy permits administrators to read attempt rows at the database layer; existing student ownership policies remain in place. The initial administrator is seeded by exact email match to an existing auth.users record in the migration.\n\n## 5. Failure behaviour

- IndexedDB save failure is surfaced; do not claim local save succeeded.
- Cloud failure must not discard a successfully saved local attempt.
- UI must show local-save and cloud-sync statuses separately.
- Do not delete a local attempt after cloud upload.
- Pending sync snapshots survive browser restarts and are retried on next workspace restore or network reconnect.
- A newer snapshot queued during an upload is never removed when an older snapshot succeeds.
- One failed snapshot must not stop the queue from attempting other independent snapshots.
- Manual retry is available from History when cloud is configured and the browser is online.
- Data API access requires both PostgreSQL table grants and RLS policies. A correct RLS policy alone does not grant access to a table through PostgREST.

## 6. Migration and verification

The cloud attempt migration has been applied to the configured Supabase project. Database inspection confirmed the attempt table, RLS, four owner policies, private PDF bucket and four Storage owner policies. A later live diagnosis found that the authenticated role lacked table DML grants, so the browser's history query could not reach the table. The additive grant migration has now been applied. Verification confirmed authenticated has SELECT/INSERT/UPDATE/DELETE, anon has no SELECT, and the table contained zero cloud attempt rows at the time of inspection. The user subsequently confirmed the deployed history screen was loading. Two-user isolation and PDF privacy still require live authenticated testing.

## 7. Documentation contract

Update this specification and roadmap in the same commit as any schema, behaviour, security, or architecture change. Update docs/agents.md when contributor rules change.

## 8. Cloud sync implementation status

Cloud writes are authenticated, owner-checked, idempotent and serialized. A restart-safe IndexedDB outbox atomically stores the latest unsynced snapshot alongside each local attempt. The app flushes pending snapshots when the OMR workspace restores and when connectivity returns. History offers manual refresh/retry and reports pending backups. Dashboard and performance views use evaluated attempt results.

Known limitations: simultaneous edits on separate devices are not conflict-resolved; real two-user RLS and private PDF tests are pending; end-to-end interrupted upload and browser restart tests are pending. The application is not production-ready until those checks are completed.


## 7. Named tests and historical result imports

New OMR attempts require a student-entered test name (1–100 characters) before the timer starts. The name is persisted in the attempt snapshot, appears in the result heading, history card and attempt detail, and is used as the browser document title while printing so the suggested Save as PDF filename matches the test name. Existing snapshots without a name display the legacy fallback label and remain restorable.

Historical result import is JSON-first. A versioned NEET.practice JSON contract is the canonical source of truth. The older selectable-text PDF summary parser is retained only as a legacy compatibility path and is not the primary import workflow. Scanned PDF OCR is not part of the primary architecture. JSON is validated and previewed before confirmation; the original JSON file is processed in the browser and is not uploaded to Supabase Storage.

Imported summaries are stored separately in public.omr_imported_results, protected by forced RLS and owner-scoped policies. They appear inline in the same Test history list as live OMR attempts, using the same card layout and a clear Imported label. The UI merges the two sources for display only; it does not copy imported rows into omr_attempts or create duplicate database records. Imported tests support detailed report viewing, JSON export and print-to-PDF, but never expose live-attempt actions such as restore/continue or attempt comparison. Imported records remain excluded from live OMR attempt analytics unless a future product decision explicitly defines a combined metric. Only authenticated users receive the minimum table grants; anon and PUBLIC remain denied. The original PDF is discarded after parsing. Scores must be within the inclusive range -max_marks through +max_marks; the database constraint must match the import form validation so negative totals are persisted rather than rejected.

## 9. Correctness and submission invariants

- Answer-key PDF extraction accepts only structured question/option pairs from otherwise answer-only lines. Headings, prose, page labels, and unrelated numbers must not be interpreted as answers. Unrecognized entries remain blank and are shown for manual review; automatic extraction must never silently invent a key.
- OMR responses may be edited only while an attempt is in the answering stage, the timer is running, and the deadline has not passed. Pausing disables response controls. Submitting transitions the attempt to key review and permanently locks the submitted response array; there is no navigation back to editable OMR for that attempt.
- Historical score imports support negative totals within the allowed range and preserve the sign. Calendar dates are stored as YYYY-MM-DD date-only values; do not convert date-only values through UTC serialization or timezone-shifting display logic.
- Vercel must rewrite SPA paths to index.html so refreshing /history, /history/:attemptId, /performance, and other client-side routes loads the application.
- Mobile navigation must expose the account sign-out action.

These invariants are regression-tested. Production release still requires browser verification of all affected flows and validation against real PDF layouts.


## 10. Canonical historical result JSON

### Export envelope

- `schemaVersion` is required and currently `1.0`.
- `exportedAt` is an ISO timestamp.
- `results` is an array of independently identified historical result objects.
- Each result has a stable UUID `resultId`; the account owner ID and local/cloud sync state are excluded from portable exports.
- Import rejects unsupported schema versions, invalid result IDs, invalid dates, invalid metrics, duplicate IDs within a file, and question arrays that do not contain exactly 180 ordered entries.
- If an imported result ID already exists in the account, it is skipped. Imports never overwrite existing results implicitly.

### Per-result data

- `test`: name, date-only YYYY-MM-DD value or null, totalQuestions (180), and maxMarks.
- `summary`: correct, wrong, skipped, attempted, marks, accuracy, starred and review totals.
- `subjects`: Physics, Chemistry, Botany and Zoology, each with correct, wrong, skipped, marks, maxMarks, accuracy, starred and review.
- `questions`: 180 records with question number, subject, selected answer, correct answer, status, marks awarded, starred and review.
- Missing historical facts are represented as null and displayed as Unavailable. Never infer a student's selected answer, answer key, starred flag or review flag.
- `dataCompleteness` distinguishes full, partial and summary_only records. Legacy PDF summary rows remain readable and are never upgraded by fabricating question data.

### Persistence and cost controls

- IndexedDB is the first durable write. Historical results use a dedicated object store added by an additive database version 3 upgrade; existing attempt and pending-sync stores are preserved.
- Supabase `public.omr_imported_results` keeps indexed summary columns for inexpensive history queries and an optional `result_data jsonb` column for the canonical detailed payload.
- Existing summary-only rows keep `result_data = NULL`; the migration does not rewrite or delete them.
- The canonical JSON payload is stored in PostgreSQL JSONB, not duplicated in Supabase Storage. JSON downloads and print-to-PDF are generated client-side.
- Cloud backup happens only after IndexedDB succeeds. Failed cloud writes leave the local result marked pending for retry.
- Every cloud operation verifies the authenticated owner; existing forced RLS and owner policies remain the access boundary.
- The result-data migration is additive and must be applied to production only after its PR is reviewed and merged.

### Detailed report

Opening a historical result displays the overall summary, all four subject summaries (including starred/review counts), and the 180-question table. Each question preserves selected answer, correct answer, status, awarded marks, starred and review values when present. Null values are explicitly displayed as unavailable. Individual and complete-history JSON exports use the same versioned schema; print-to-PDF renders the displayed report from that JSON-backed data.


## 11. Combined overall performance

The Performance view aggregates evaluated live OMR attempts from \`public.omr_attempts\` and imported historical results from \`public.omr_imported_results\` plus the local IndexedDB historical-results store. The two persistence models remain separate; aggregation occurs only in the client view and must never create duplicate attempt rows.

Students can filter the overview to All tests, Imported results, or New OMR tests. Summary metrics include evaluated test count, average score, best score and average available accuracy. A chronological score trend normalizes each test against its own maximum marks. The included-tests list identifies each record's source.

Subject-wise aggregation covers Physics, Chemistry, Botany and Zoology. It displays marks/max marks, correct, wrong, skipped, accuracy, starred and review totals only when those fields are available. When correct and wrong counts exist, accuracy is pooled from those counts; otherwise available per-test accuracy values are averaged. Missing values remain unavailable rather than being converted to zero.

An imported starter template with no verified summary or subject score evidence is excluded from score totals, even if its schema contains a placeholder numeric marks field. Summary-only historical records contribute only known summary/subject metrics. Partial records contribute only populated fields. No question-level performance is inferred from missing question data. Live OMR analytics continue to include only attempts whose stage is result and whose result payload exists.

Historical results are loaded from local IndexedDB first and refreshed from the authenticated owner's cloud query when configured. A cloud read failure leaves locally available records visible and displays a warning. The view refreshes after a successful historical import event. Source filtering applies consistently to all summary cards, charts, subject metrics and included-test rows.


## 12. Post-test mistake analysis

After an evaluated live OMR attempt, the owner-scoped attempt detail view lists every incorrect question and every question explicitly starred or marked for review. A question meeting more than one condition appears once. Correct unflagged questions are not included by default.

For each listed question, the student can select one root-cause category: conceptual error, factual error, formula error, calculation error, question-reading error, guessing error, or time-pressure error. The student can also write an optional explanation and a concrete next-time correction/action plan. The view shows progress based on questions with a selected reason; notes alone do not count as a completed classification.

Mistake analysis is stored as an optional per-question field in the existing LocalAttempt snapshot. Existing attempts without this field remain compatible. Saving uses the existing IndexedDB attempt + pending-sync outbox transaction and the existing authenticated owner-checked cloud snapshot payload; no new table, bucket, RLS policy or production database migration is introduced. The UI reports local save separately from cloud backup and must never claim backup success when the cloud queue reports an error or the app is offline. Analysis must not modify submitted answers, answer keys, scores, or starred/review flags.

Imported historical results are not changed by this first iteration. Question-level analysis can be added to imported JSON only where question-level data exists; summary_only historical records must never be given fabricated questions or mistake reasons.
