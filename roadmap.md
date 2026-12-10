# NEET Practice Platform — Roadmap

> Living delivery plan. Last updated: 2026-12-10.

## Product goal

Students solve their own physical NEET paper, record options in the 180-question OMR sheet, upload the answer-key PDF for that attempt, review extracted answers, calculate results, and retain personal records. This is not a digitized question bank.

## Delivery principles

- Preserve legacy OMR, PDF parsing, marking and result behaviour.
- Local IndexedDB is the immediate recovery source; Supabase is cloud backup/history.
- Students can access only their own attempts and private answer-key PDFs.
- Never place service-role credentials in browser code.
- Update relevant docs in the same commit as every code/schema/config change.
- Admin remains deferred until student workflows are reliable.

## Completed baseline

- [x] React/Vite/TypeScript scaffold and Supabase Auth UI.
- [x] Legacy app retained in `legacy/`.
- [x] React OMR, PDF.js extraction, manual key correction, scoring and result analysis.
- [x] IndexedDB serialized local saves and restore.
- [x] Single active OMR editor per account/browser using Web Locks.
- [x] CI typecheck, tests and production build passed on the preceding implementation.

## Phase 3 — Supabase cloud records

- [x] Add versioned SQL migration for student-owned OMR attempt snapshots.
- [x] Enable RLS for attempt rows and private answer-key PDF storage.
- [x] Add idempotent cloud upsert and authenticated owner check.
- [x] Upload answer-key PDF to private per-user/per-attempt storage.
- [x] Keep IndexedDB as primary save; cloud sync runs only after local save succeeds.
- [x] Add cloud attempt listing API for history/dashboard integration.
- [ ] Apply migration to the actual Supabase project and verify policies with two student accounts.
- [ ] Add durable offline outbox/retry across browser restarts and cross-device conflict resolution.
- [ ] Add cloud restore/merge UI and end-to-end browser tests.

## Phase 4 — Student history and result persistence

- [ ] Build history page from authenticated cloud records.
- [ ] Build dashboard totals, best score and average accuracy from evaluated attempts.
- [ ] Add subject trends and attempt comparisons.
- [ ] Confirm evaluated attempt snapshots remain reproducible.

## Phase 5 — Quality and release readiness

- [ ] Test offline, reconnect, interrupted upload, storage quota and browser restart.
- [ ] Test RLS with two independent student identities.
- [ ] Test answer-key PDF privacy and download permissions.
- [ ] Document deployment and recovery guidance.

## Phase 6 — Admin dashboard (deferred)

- [ ] Add server-controlled admin role and audited authorization.
- [ ] Add registered student list, attempt counts and progress analytics.
- [ ] Enforce admin permissions at database/server layer.

## Release gates

Do not mark cloud persistence production-ready until the migration is applied to the configured Supabase project, two-user RLS isolation is verified, offline retry is durable, and end-to-end recovery is tested.

