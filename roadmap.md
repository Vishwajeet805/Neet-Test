# NEET Practice Platform — Roadmap

> Living delivery plan. Last updated: 2026-12-12 (multi-sample scanned PDF OCR correction).

## Product goal

Students solve their own physical NEET paper, record options in the 180-question OMR sheet, upload the answer-key PDF for that attempt, review extracted answers, calculate results, and retain personal records. This is not a digitized question bank.

## Delivery principles

- Preserve legacy OMR, PDF parsing, marking and result behaviour.
- Local IndexedDB is the immediate recovery source; Supabase is cloud backup/history.
- Students can access only their own attempts and private answer-key PDFs.
- Never place service-role credentials in browser code.
- Update relevant docs in the same commit as every code, schema, configuration, or workflow change.
- Admin remains deferred until student workflows are reliable.

## Completed baseline

- [x] React/Vite/TypeScript scaffold and Supabase Auth UI.
- [x] Legacy app retained in legacy/.
- [x] React OMR, PDF.js extraction, manual key correction, scoring and result analysis.
- [x] IndexedDB serialized local saves and restore.
- [x] Single active OMR editor per account/browser using Web Locks.
- [x] Supabase attempt table and private answer-key bucket migration applied to the live project.
- [x] Live database inspection confirms RLS, four attempt policies, private PDF bucket and four Storage ownership policies.

## Phase 3 — Supabase cloud records

- [x] Add SQL migration for student-owned OMR attempt snapshots.
- [x] Enable RLS for attempt rows and private answer-key PDF storage.
- [x] Add idempotent cloud upsert and authenticated owner check.
- [x] Upload answer-key PDF to private per-user/per-attempt storage.
- [x] Keep IndexedDB as primary save; cloud sync runs only after local save succeeds.
- [x] Add cloud attempt listing API.
- [x] Add restart-safe IndexedDB outbox atomically with local attempt writes.
- [x] Upgrade existing IndexedDB databases to version 2 and create the pending-sync store without deleting existing attempts.
- [x] Expose local history and pending-sync acknowledgement APIs used by the history and retry queue.
- [x] Retry pending cloud snapshots on workspace restore and network reconnect.
- [x] Grant minimum Data API table privileges to authenticated for public.omr_attempts; anon remains denied and RLS remains the row-level boundary.
- [ ] Verify two-user RLS isolation and private PDF download using two real student accounts.
- [ ] Add cross-device simultaneous-edit conflict resolution.
- [x] Make queue flushing continue with independent attempts when one upload fails.

## Phase 4 — Student history and result persistence

- [x] Build student history from authenticated cloud records plus local attempts.
- [x] Show attempt date, status, score, accuracy and answer counts.
- [x] Build dashboard totals, best score and average accuracy.
- [x] Add subject-level accuracy summary.
- [x] Add attempt detail view with subject-wise and question-wise result review.
- [x] Add explicit restore/continue for a selected attempt from history; selected cloud snapshots are owner-checked, private answer-key files are downloaded through authenticated Storage access, and the selected snapshot is saved locally before editing.
- [x] Add side-by-side comparison for two selected attempts (score, accuracy, response counts and subject accuracy).
- [x] Add History backup health panel with pending outbox count and manual refresh/retry action.

## Phase 5 — Quality and release readiness

- [x] Resolve Vercel TypeScript build errors by implementing the missing IndexedDB persistence APIs and removing an unused import.
- [x] Make history ordering deterministic by latest updatedAt, with an ID tie-breaker; add regression coverage where createdAt conflicts with updatedAt.
- [x] Diagnose cloud history access failure: authenticated table privileges were missing even though owner-scoped RLS policies existed.
- [x] Apply and verify SELECT/INSERT/UPDATE/DELETE grants for authenticated and confirm anon has no SELECT privilege.
- [x] Add automated tests for queue success, per-attempt failure isolation, and acknowledgement safety.
- [ ] Verify manual retry and cloud history refresh in the deployed app.
- [ ] Test offline, reconnect, interrupted upload, storage quota and browser restart in real browsers.
- [ ] Test RLS with two independent student identities.
- [ ] Test answer-key PDF privacy and download permissions.
- [ ] Document deployment and recovery guidance.

## Phase 6 — Admin dashboard (deferred)

- [ ] Add server-controlled admin role and audited authorization.
- [ ] Add registered student list, attempt counts and progress analytics.
- [ ] Enforce admin permissions at database/server layer.

## Release gates

Do not mark cloud persistence production-ready until two-user RLS isolation, offline retry/recovery and private PDF access are verified end-to-end.


## Phase 7 — Named tests and historical result import (in progress)

- [x] Require a test name before starting a new OMR attempt; retain backward compatibility for older snapshots.
- [x] Show the test name in result, attempt history and attempt detail.
- [x] Use a sanitized test name as the browser print document title so Save as PDF receives a useful default filename.
- [x] Add selectable-text historical PDF parsing with an editable review step; no OCR dependency is needed for text-based PDFs.
- [x] Store imported historical summaries separately from live OMR attempts so incomplete historical data cannot masquerade as 180 question-level responses.
- [x] Add an owner-scoped Supabase table and account history view for imported summaries.
- [ ] Validate parser against multiple historical PDF variants and verify all fields before relying on automatic extraction.
- [x] Apply and verify the imported-results migration in production; confirmed the table, owner-scoped RLS and authenticated grants.
- [ ] Verify print-to-PDF filename behaviour in Chrome and Edge.

## Critical correctness and release hardening — December 2026

- [x] Restrict answer-key extraction to complete answer-shaped rows; ignore headings and prose such as “Mock Test 12”.
- [x] Lock OMR responses immediately after submission and prevent response edits while the timer is paused.
- [x] Add Vercel SPA fallback so direct refreshes of /history and other client routes resolve to the app.
- [x] Keep the sign-out action visible in the mobile navigation.
- [x] Preserve negative imported scores and parse month-name dates as calendar dates without UTC day shifts.
- [x] Add regression tests for answer-key headings, negative scores, and month-name dates.
- [x] User verified the critical fixes in the preview before merging PR #8.
- [x] User confirmed the critical-fix preview flows were working before merging PR #8.
- [ ] Continue validating answer-key extraction against additional answer-key layouts; uncertain/unrecognized lines must remain blank for manual review.


## Phase 8 — Historical import integrity hardening

- [x] Verify the historical-results table migration is already applied in production and inspect its RLS/grants.
- [x] Align the database score constraint with the importer’s supported negative score range (`-max_marks` through `+max_marks`); PR #9 merged and migration applied/verified in production.
- [ ] Verify a negative historical score can be inserted and read back by its owner, while a second student cannot read it.
- [x] Keep subject-level imported marks editable across the valid negative-to-positive range.


## Phase 9 — Scanned historical result OCR

- [x] Preserve PDF.js selectable-text extraction as the first and fastest path.
- [x] Add browser-side OCR fallback for scanned/image-only PDFs using PDF.js page rendering and a pinned Tesseract.js worker.
- [x] Keep source PDF pages in the browser; do not upload or retain the original file.
- [x] Show page/stage progress and OCR confidence; require manual review and correction before saving.
- [x] Bound OCR work to 20 MB PDFs and a maximum of 8 pages per import.
- [x] Add automated tests for selectable-text bypass, scanned-PDF OCR fallback, negative score parsing from OCR text, and OCR failure handling.
- [ ] Verify actual generated/scanned result PDFs from the deployed preview across multiple layouts and scan qualities.
- [ ] Measure extraction accuracy for test name, date, total score, answer counts and subject-wise marks; tune OCR/render settings based on real samples.
- [ ] Add Hindi OCR only if real result PDFs require it; English OCR is the initial model to keep downloads smaller.


### PR #10 follow-up — generated report layout correction

- [x] Inspect the supplied 8-page MS1 scanned result PDF; confirm OCR confidence alone did not ensure summary fields were extracted.
- [x] Add a region-aware OCR pass for the app's own first-page summary cards and four subject cards.
- [x] Normalize recognized totals and subject cards into the existing conservative parser format.
- [x] Derive a missing subject skipped count only when the subject has exactly 45 questions and correct + wrong counts are present; infer zero correct/wrong only when all 45 are explicitly skipped.
- [x] Add a regression test using the MS1 report's observed summary values and subject breakdown.
- [x] Inspect the second supplied generated report (MS8.pdf) and identify missing wrong-count OCR plus subject-value horizontal-bound failures.
- [x] Recover a missing wrong count only from the explicit total minus recognized correct and skipped counts; reject negative/non-integer results.
- [x] Remove fixed horizontal-distance assumptions for right-aligned subject-card values while retaining same-row and right-of-label checks.
- [x] Add MS8 summary regression coverage alongside the MS1 sample.
- [ ] Validate both MS1.pdf and MS8.pdf in a real browser preview before merge.
