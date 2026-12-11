# Product Specification — NEET OMR Practice

> Last updated: 2026-12-12 (scanned historical result OCR).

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

Historical result PDFs are parsed in the browser using the existing PDF.js text extraction dependency. The PDF is not uploaded or retained. The import screen presents extracted values for manual correction and confirmation before account storage. If no selectable text is present, the importer explains that this version does not OCR scanned PDFs. Imported records contain only the summary fields explicitly available in the report; they do not invent per-question responses or answer-key data.

Imported summaries are stored separately in public.omr_imported_results, protected by forced RLS and owner-scoped SELECT/INSERT/DELETE policies. They appear in account history under a distinct Historical results section and are not treated as live OMR attempts for restore, compare, or question-level analytics. Only authenticated users receive the minimum table grants; anon and PUBLIC remain denied. The original PDF is discarded after parsing. Scores must be within the inclusive range -max_marks through +max_marks; the database constraint must match the import form validation so negative totals are persisted rather than rejected.

## 9. Correctness and submission invariants

- Answer-key PDF extraction accepts only structured question/option pairs from otherwise answer-only lines. Headings, prose, page labels, and unrelated numbers must not be interpreted as answers. Unrecognized entries remain blank and are shown for manual review; automatic extraction must never silently invent a key.
- OMR responses may be edited only while an attempt is in the answering stage, the timer is running, and the deadline has not passed. Pausing disables response controls. Submitting transitions the attempt to key review and permanently locks the submitted response array; there is no navigation back to editable OMR for that attempt.
- Historical score imports support negative totals within the allowed range and preserve the sign. Calendar dates are stored as YYYY-MM-DD date-only values; do not convert date-only values through UTC serialization or timezone-shifting display logic.
- Vercel must rewrite SPA paths to index.html so refreshing /history, /history/:attemptId, /performance, and other client-side routes loads the application.
- Mobile navigation must expose the account sign-out action.

These invariants are regression-tested. Production release still requires browser verification of all affected flows and validation against real PDF layouts.


## 10. Scanned historical PDF OCR

Historical import keeps selectable-text extraction as the primary path. If PDF.js returns no meaningful text, the browser renders each PDF page to a canvas and runs OCR using a pinned Tesseract.js browser worker with the English language model. OCR is a fallback only; it does not replace the existing text parser.

- PDF page rendering and recognition run in the user's browser. The source PDF is not uploaded to an OCR service, saved to Storage, or retained after parsing.
- The app fetches the pinned OCR JavaScript/WASM worker and English language data from public CDNs on first use; the browser may cache language data for later imports. An internet connection is required for the first OCR load.
- Files remain subject to the 20 MB PDF limit. OCR is limited to 8 pages per import to control browser memory and processing time. Larger reports must be split into smaller PDFs.
- The UI reports page/stage progress and average OCR confidence. Confidence below 70% is explicitly flagged for careful review; confidence is guidance, not proof of correctness.
- OCR output is parsed using the same conservative summary parser as selectable text. Missing or uncertain fields are not fabricated; the student must review and correct the editable preview before confirming the import.
- OCR failure or unreadable scans stop the import and do not create a database record. Handwriting is not supported by the initial printed-text OCR model.
- Initial OCR language is English. Additional language models require measured evidence from real result layouts because they increase download size and may alter recognition quality.


### Generated NEET Answer Checker report layout

For scanned PDFs produced by this application, OCR performs a targeted first-page pass when the page is identified as a Subject-wise Analysis report. It recognizes the summary-card region and the four 45-question subject-card regions independently, then normalizes the results into the same parser used by other PDFs. Subject skipped counts may be derived only when the 45-question total makes the result unambiguous; no unknown summary score or answer count is fabricated. The editable review remains mandatory.


### Generated report layout OCR — second sample correction

The app's generated scanned report layout uses right-aligned subject-card values; OCR word association must use same-row geometry and direction rather than a fixed horizontal pixel distance. If the red WRONG summary-card number is not recognized, the importer may derive it only when the explicit total, correct and skipped counts are all recognized and the remainder is a non-negative integer. OCR confidence remains advisory; every value stays editable for human review. The MS1 and MS8 report samples are regression references, but browser-level validation against both original PDFs is still required before merge.
