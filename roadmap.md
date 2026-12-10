# NEET Practice Platform — Roadmap

> Living delivery plan. Last updated: 2026-12-10.

## Product goal

Students already have a physical NEET question paper. They solve it on paper, record their selected options in this application's 180-question OMR response sheet, upload the answer-key PDF for that attempt, review the extracted key, calculate their result, and retain personal progress records.

**This is an OMR response-sheet and answer-key evaluation tool, not a digitized question-paper or question-bank platform.** It does not provide question statements or options.

## Delivery principles

1. Preserve the existing Vanilla JS workflow and scoring before adding new capabilities.
2. Never enable a real attempt until save, recovery, submission, and result paths work and are tested.
3. Use local-first persistence for resilience and cloud sync for account-based history and cross-device access.
4. Enforce student data isolation at the database layer with Supabase RLS.
5. Each student uploads the answer-key PDF for their own attempt. Do not replace this with a centrally distributed key unless product scope is explicitly changed.
6. Every code, schema, configuration, or workflow change must include relevant documentation updates in the same commit/PR.

## Current baseline

- [x] Migration work isolated on feat/react-vite-migration; main remains untouched.
- [x] React 19 + Vite + TypeScript scaffold committed.
- [x] Supabase client configuration and email/password auth UI scaffolded.
- [x] Protected student routes and dashboard shell scaffolded.
- [x] Original Vanilla JS app retained under legacy/ as the behaviour reference.
- [x] Initial React OMR workflow ported (full browser regression verification pending).
- [x] Initial versioned IndexedDB local attempt persistence and latest-attempt recovery implemented (failure/interruption testing pending).
- [ ] Supabase attempt schema, RLS, and cloud sync implemented.
- [x] Initial PDF.js extraction, manual key review, scoring, and result analysis ported (legacy fixture verification pending).
- [x] TypeScript check, 7 parser/scoring tests, and production build pass in GitHub Actions (2026-12-10).

## Phases

**Implementation status:** The first React OMR migration is implemented and CI-verified, but this is not yet a release sign-off. Manual browser testing, IndexedDB interruption/quota/corruption checks, lock lifecycle verification, cloud sync, and student history remain open.

### Phase 0 — Baseline audit and migration contract
- [x] Confirm physical-paper + digital OMR product scope.
- [x] Preserve the original implementation under legacy/.
- [x] Audit the legacy response grid, timer, markers, PDF parser formats, marking settings, scoring metrics, and print export; remaining browser-by-browser comparison is pending.
- [x] Add parser and scoring regression tests for supported formats, duplicate keys, missing keys, and subject totals.
- Exit: a written legacy behaviour checklist exists.

### Phase 1 — React OMR experience
- [x] Create feature modules for OMR constants/types, answer-key parsing, PDF extraction, scoring, and persistence.
- [x] Port 180 questions with four options each.
- [x] Preserve subject ranges: Physics 1–45, Chemistry 46–90, Botany 91–135, Zoology 136–180.
- [x] Preserve select/unselect, star/review markers, progress, theme, timer pause/resume, and submit/clear confirmations; browser navigation regression testing remains.
- [x] Preserve configurable correct, wrong, and unattempted marks.
- [ ] Keep exam start disabled until local persistence and recovery are ready.
- Exit: React behaviour matches the legacy checklist and scoring fixtures.

### Phase 2 — Local-first persistence and recovery
- [x] Implement IndexedDB attempt storage with a version-1 schema.
- [x] Persist answers, markers, marking settings, timer deadline/state, and attempt lifecycle stage.
- [x] Serialize writes and show saving/saved/error status.
- [x] Restore the latest saved attempt on the same browser profile after a reload; close/restart recovery still needs manual verification.
- [x] Use deadline-based timer accounting; pause/resume adjusts the deadline.
- [ ] Handle schema upgrades, quota, corruption, and unavailable storage without silently discarding data.
- [x] Enforce one active OMR editor per signed-in account and browser profile using the Web Locks API; second tabs fail closed with recovery guidance.
- [ ] Verify lock release after tab close/crash and browser restart in manual browser tests.
- [x] Request persistent browser storage where supported (best effort only).
- Exit: recovery tests pass and the UI never reports saved before the write succeeds.

### Phase 3 — Supabase accounts and cloud records
- [ ] Finalize PostgreSQL schema and versioned SQL migrations.
- [ ] Add profiles linked to Supabase Auth users.
- [ ] Add attempts, answers, markers/state, uploaded-key metadata, and results.
- [ ] Apply/test RLS so students access only their own records and files.
- [ ] Add an offline sync queue, idempotent writes, retries, and conflict rules.
- [ ] Keep service-role credentials server-side; browser uses only publishable/anon credentials.
- Exit: two student accounts cannot read or mutate each other's records; offline changes sync after reconnect.

### Phase 4 — PDF answer-key workflow and result engine
- [x] Port PDF.js text extraction; PDF.js is lazy-loaded on demand.
- [x] Preserve legacy answer formats and manual correction of missing/incorrectly extracted answers.
- [x] Validate parsed question numbers and answer options within 1–180 and 1–4.
- [ ] Store each uploaded PDF privately under its owner and attempt.
- [x] Preserve configurable marking and overall/subject/question calculations.
- [ ] Persist the response, answer-key, and marking-scheme snapshot used for each result.
- [x] Preserve result export through browser Print / Save as PDF.
- [ ] Make re-evaluation explicit and auditable.
- Exit: regression fixtures match legacy totals, subject breakdowns, accuracy, and question statuses.

### Phase 5 — Student history and progress
- [ ] Build attempt history with date, duration, score, and status.
- [ ] Build total attempts, best score, average score/accuracy, and recent activity.
- [ ] Add subject trends and attempt comparisons.
- [ ] Allow students to reopen their own results and question-level analysis.
- Exit: dashboard metrics derive only from the signed-in student's persisted attempts.

### Phase 6 — Quality, privacy, and release readiness
- [ ] Unit-test scoring, PDF parsing, timer calculations, state transitions, and persistence.
- [ ] Integration-test auth, attempt lifecycle, cloud sync, and RLS.
- [ ] Test offline mode, refresh/restart, duplicate tabs, quota errors, and interrupted uploads.
- [ ] Verify responsive layout and accessibility in browser/device testing.
- [x] Run npm audit --audit-level=high (0 vulnerabilities), npm run typecheck, 7 unit tests, and npm run build in GitHub Actions (2026-12-10).
- [ ] Document deployment environment and recovery/backup guidance.
- Exit: CI passes and no known data-loss path remains in the supported workflow.

### Phase 7 — Admin dashboard (deferred)
Start only after Phases 1–6 are stable.
- [ ] Add a server-controlled admin role; never trust a client-side flag or editable user metadata.
- [ ] Show registered users and aggregate usage.
- [ ] Provide authorized student progress views: attempts, scores, subject trends, and activity.
- [ ] Enforce admin access through RLS and/or trusted server-side authorization.
- [ ] Audit sensitive access and define privacy/retention rules.
- [ ] Add pagination, search, and privacy-safe aggregate analytics.
- Exit: student isolation remains intact; admin access is restricted and tested.

## Release gates

A phase is complete only when acceptance criteria and relevant tests pass, typecheck/build pass where applicable, documentation is updated in the same change, and no placeholder is represented as production-ready.

## Documentation update rule

For every code, database, configuration, or workflow change, update the relevant sections in this roadmap and docs/specification.md in the same PR/commit. Update docs/agents.md whenever engineering rules or workflows change. If no documentation change is needed, explain why in the PR description.
