# Product & Technical Specification

> Source of truth for product behaviour and architecture. Last updated: 2026-12-10.

## 1. Product definition

A student brings their own physical NEET question paper, solves it on paper, and records selected options in this application's 180-question OMR response sheet. After finishing, the student uploads the answer-key PDF for that attempt. The application extracts answers, lets the student review/correct the key, calculates the result, and stores the attempt for progress tracking.

### In scope
- Fixed 180-question OMR response sheet; four options per question (1–4).
- 180-minute timed practice attempt.
- Select/unselect answers, leave blanks, star and review markers.
- Progress count, navigation, theme, pause/resume, and confirmation flows.
- Student-uploaded answer-key PDF, PDF text extraction, and manual key correction.
- Configurable correct/wrong/unattempted marks.
- Overall, subject-wise, and question-wise analysis.
- Result PDF export.
- Student accounts, durable attempt history, and progress tracking.

### Out of scope for this migration
- Digitized question statements/options or a question bank.
- Centrally supplied official answer key.
- Proctoring, invigilation, or live multiplayer.
- Admin dashboard during the student-workflow migration.

## 2. Core user journeys

### Student onboarding
1. Student registers with email/password and verifies email if required.
2. Student signs in to a personal dashboard.
3. Dashboard shows persisted history/progress when available.

### OMR attempt
1. Student starts a new attempt; a unique attempt ID and start/deadline are recorded.
2. Student solves their physical paper and marks responses in the OMR grid.
3. Tapping the selected option again clears it; blank questions remain unattempted.
4. Student can star or mark questions for review.
5. Changes save locally immediately and sync to cloud when connected.
6. Student can recover the in-progress attempt after interruption.
7. Student submits responses and proceeds to answer-key upload.

### Answer-key and result
1. Student uploads the answer-key PDF belonging to this attempt.
2. PDF.js extracts text.
3. Supported examples include: 1. (4), 1 - 4, 1) 4, Q1 = 4, and 1 4.
4. Extracted answers populate a 180-question key grid.
5. Missing or incorrect entries can be reviewed and manually corrected.
6. Student confirms marking scheme (defaults: +4 correct, -1 wrong, 0 unattempted).
7. The application calculates and persists a result snapshot.
8. Student views overall, subject-wise, and question-wise analysis and can export a result PDF.

## 3. Exam structure and scoring

| Subject | Question numbers | Count |
|---|---:|---:|
| Physics | 1–45 | 45 |
| Chemistry | 46–90 | 45 |
| Botany | 91–135 | 45 |
| Zoology | 136–180 | 45 |
| Total | 1–180 | 180 |

Question IDs remain 1–180 throughout persistence. Each question has four options. Default duration is 180 minutes (10,800 seconds). Default marking is +4, -1, 0; these remain configurable.

Per question:
- No selected response = unattempted.
- Selected response matching a valid key option = correct.
- Selected response not matching the key = wrong.

Totals:
- attempted = correct + wrong.
- score = correct × correctMarks + wrong × wrongMarks + unattempted × unattemptedMarks.
- accuracy = correct / attempted × 100; zero when attempted is zero.
- maximumMarks = 180 × correctMarks.

Subject summaries use the same rules and preserve star/review counts. Missing key cells must be visible before evaluation. If a student explicitly proceeds with missing key cells, preserve legacy behaviour: a response to a missing-key cell is not counted as correct.

## 4. Functional requirements

### OMR state
Persist selected answer for each question (nullable 1–4), starred IDs, review IDs, navigation position, timer start/deadline/pause state, marking scheme, attempt status/timestamps, and local schema version.

### Attempt lifecycle
Recommended lifecycle: created → in_progress → answers_submitted → key_review → evaluated.

An in-progress attempt may be resumed. Completed results are immutable by default. Any correction/re-evaluation must be explicit and create a new evaluation version or audit event.

### PDF handling
- Accept PDF files only; validate type and size.
- Keep original PDF private to its owner.
- Store path, original filename, size, checksum if available, upload time, and parse status.
- Support manual entry when a PDF is scanned or not machine-readable.
- Never silently trust extraction; student reviews/corrects the key before evaluation.

### History
Only show the signed-in student's attempts. Distinguish in-progress, submitted, and evaluated attempts. Dashboard metrics derive from persisted evaluated attempts. Retain the exact answer-key and marking-scheme snapshot used for each result.

## 5. Reliability and persistence

### Local-first
IndexedDB is the immediate persistence layer. Save every meaningful state change; do not rely only on beforeunload or periodic intervals.

Persist attempt ID/schema version, answers, markers, timer state/deadline, navigation, marking scheme, lifecycle status, and pending sync operations. Serialize writes or use transactions to avoid out-of-order saves. Show saving, saved, and save-failed states accurately.

### Recovery and timer
- Recover the most recent valid in-progress attempt for the current account/device.
- Use deadline-based time accounting so closing the browser does not accidentally pause the clock.
- Record pause intervals or adjusted deadlines so pause/resume does not double-count time.
- Continue local saving offline.
- Persistent browser storage is best effort. IndexedDB is scoped to the same browser profile/origin and is not a cloud backup.
- Clearing site data, losing the browser profile, or disk failure can still remove local data; communicate sync/backup status.

### Cloud sync
Supabase stores account-linked attempts and results. Sync is retryable and idempotent. Reconnection uploads pending changes without duplicating attempts. Define multi-tab/device conflict behaviour before enabling concurrent editing. A cloud write is complete only after Supabase confirms it.

## 6. Proposed architecture

Frontend:
- React 19, Vite, strict TypeScript, React Router.
- Supabase JavaScript client.
- PDF.js for local PDF text extraction.
- IndexedDB for local attempt persistence.
- Organise by feature/domain; keep the app entry point thin.

Platform:
- Supabase Auth for student identity.
- Supabase PostgreSQL for profiles, attempts, responses, and results.
- Supabase private Storage for student answer-key PDFs and exported artifacts if cloud storage is enabled.
- SQL migrations committed to the repository.
- PostgreSQL RLS for user-owned records.

Never put a Supabase service-role key or privileged secret in browser code. The frontend may use only the publishable/anon key and project URL.

## 7. Proposed logical data model

Exact columns/constraints must be finalized in SQL migrations before implementation.

### profiles
- id references auth.users.id; full_name and timestamps.

### exams
- Exam name, question count, duration, default marking values, active status. Initially one configured NEET OMR exam may be enough.

### exam_questions
- Stable question number 1–180, subject, display order.
- OMR metadata only; no question statements/options.

### exam_attempts
- Unique attempt ID, user_id, exam ID, status, started/deadline/submitted/evaluated timestamps.
- Marking-scheme snapshot and result summary.

### attempt_answers
- Unique attempt ID + question number.
- Nullable selected option (1–4), star/review flags, updated timestamp.

### answer_key_uploads
- Attempt ID, owner ID, private storage path, filename, size, checksum, upload/parse status.
- Each upload belongs to the student's own attempt; it is not a central key.

### attempt_answer_keys
- Attempt ID + question number, nullable parsed/corrected option (1–4), optional source/review state.
- Access limited to the owner and trusted evaluation path.

### attempt_results
- Attempt ID and evaluation version, correct/wrong/unattempted counts, score, maximum marks, accuracy, marking snapshot, evaluated timestamp.

### subject_results
- Attempt ID + subject, correct/wrong/unattempted, score, maximum marks, accuracy, star/review counts.

## 8. Authorization and privacy

- Supabase Auth identifies the student.
- Enable RLS on all user-owned tables.
- Student policies scope reads/writes to auth.uid() = user_id or an equivalent ownership join through the attempt.
- Storage policies scope objects to the authenticated owner and attempt.
- Hidden UI routes are not authorization.
- Users cannot grant themselves admin privileges.
- Admin access is deferred; future roles must be granted by trusted server-side controls and enforced in RLS/server authorization.
- Admin access to individual student progress must be authorized and auditable.
- Avoid collecting unnecessary personal data.

## 9. Testing and acceptance

Test:
- all subject boundaries and question IDs 1–180;
- answer select/unselect and blank responses;
- star/review toggles;
- timer expiry, pause, resume, and reload recovery;
- supported PDF formats and malformed/ambiguous input;
- missing key cells and manual correction;
- positive, negative, and unattempted scoring;
- zero attempted questions and accuracy division-by-zero;
- subject totals matching overall totals;
- IndexedDB save/reload/recovery/schema upgrades;
- offline queue replay and idempotent sync;
- RLS isolation between two student accounts;
- PDF export and historical result reproducibility.

## 10. Documentation contract

Update this specification in the same commit/PR whenever behaviour, architecture, schema, security, or acceptance criteria change. Update roadmap.md for phase/status changes and docs/agents.md for engineering-rule changes.


## 11. React OMR migration implementation note

The first React OMR implementation is available on the migration branch. PDF.js is lazy-loaded only when a PDF is selected to reduce initial application bundle weight. It provides the 180-question subject-grouped response grid, answer toggle/clear, star/review markers, 180-minute deadline timer with pause/resume and automatic transition at expiry, manual response submission confirmation, student-uploaded PDF text extraction using PDF.js, manual answer-key correction, configurable marking, overall/subject/question analysis, and print-to-PDF output.

Attempts are stored locally in IndexedDB with serialized writes and per-user latest-attempt recovery. The uploaded PDF Blob is retained in the local attempt record. This is not cloud backup: local records are confined to the same browser profile and origin, and may be lost if site data is cleared or the browser profile/storage is lost. The UI explicitly discloses this limitation. Cloud sync, cross-device recovery, student history, and admin reporting are not part of this implementation.

The parser intentionally preserves the legacy regular-expression formats and first-match-wins behaviour. An attempted response with a missing answer-key entry remains wrong, matching the legacy scorer. The parser/scoring unit tests, strict TypeScript check, production build, and high/critical dependency audit passed in GitHub Actions on 2026-12-10 (7 tests; 0 high/critical audit findings). Manual browser testing, IndexedDB quota/corruption/interruption testing, multi-tab handling, cloud sync, and cross-device recovery remain pending.


## 12. Single-active-tab editing policy

The local OMR attempt store is shared by tabs within the same browser profile and origin. To prevent concurrent editors from racing and overwriting one another, the application acquires an exclusive Web Lock named for the authenticated user before restoring or editing an attempt. The lock is held for the lifetime of the OMR workspace and is released by the browser when the tab closes or its execution context is terminated. A second tab for the same account must not restore or mutate the local attempt while the lock is held; it shows a clear message directing the student to the existing tab. Different signed-in users use different lock names. If the Web Locks API is unavailable or acquisition fails, the OMR editor fails closed rather than silently allowing unsafe concurrent writes. This is a same-browser coordination mechanism, not a cross-device lock; cross-device conflicts must be handled by the future cloud-sync layer.
