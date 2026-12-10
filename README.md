# NEET Practice Platform — React Migration

This repository contains the React + Vite + TypeScript student application while preserving the original Vanilla JS application under legacy/ as the migration reference.

## What this application does

Students already have their own physical NEET question paper. They solve it on paper, record selected options in this application's 180-question OMR response sheet, and upload the answer-key PDF for that attempt to calculate and save their result.

**This is not a digitized question-paper/question-bank application.** The app records OMR responses; it does not provide question statements or options.

## Documentation

- [Project roadmap](roadmap.md) — phases, status, release gates, and deferred admin scope.
- [Product & technical specification](docs/specification.md) — user journeys, OMR rules, scoring, persistence, architecture, data model, security, and acceptance criteria.
- [Agent & contributor rules](docs/agents.md) — mandatory engineering, testing, security, and documentation-update rules.

Documentation is part of implementation: update relevant docs in the same commit/PR as every code, schema, configuration, or workflow change.

## Run locally

Requires Node.js 20.19+ or 22.12+.

    npm install
    cp .env.example .env.local
    # Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
    npm run dev

PowerShell:

    Copy-Item .env.example .env.local

Build and typecheck:

    npm run typecheck
    npm run build

## Supabase configuration

Create a Supabase project, copy its Project URL and publishable/anon key into .env.local, enable email/password auth, and configure local/production redirect URLs. Never place a service-role key in browser code.

## Current status

The React OMR workflow includes local-first IndexedDB persistence, PDF.js answer-key extraction, manual key correction, scoring, authenticated Supabase backup, a restart-safe local sync outbox, private answer-key PDF storage, student history, dashboard statistics, subject-level performance summaries, attempt detail review, selected-attempt recovery, two-attempt comparison, and a History backup health panel with manual refresh/retry. Cross-device simultaneous-edit conflict resolution, real two-user RLS verification, private PDF access tests, and browser-level recovery tests remain pending. CI runs dependency audit, typecheck, tests, and production build. Local IndexedDB is not a cloud backup and can be lost if browser site data is cleared. See roadmap.md for phase-level status.

## Supabase cloud persistence setup

1. Create a Supabase project and copy its Project URL and publishable (or anon) key into .env.local using .env.example.
2. In the Supabase Dashboard, open **SQL Editor**, paste and run `supabase/migrations/202612100001_omr_cloud_attempts.sql`.
3. Apply the additive table-grant migration `supabase/migrations/20261210182138_grant_authenticated_omr_attempt_access.sql` after the base table migration.
4. In Authentication settings, configure the allowed site URL and email confirmation settings for your deployment.
5. Restart the Vite dev server and sign in again.

The OMR editor atomically saves locally to IndexedDB and its pending-sync outbox first. The outbox survives browser restarts and retries when the workspace opens or connectivity returns. History shows the pending backup count and provides a manual refresh/retry action. A failed upload remains queued locally; other independent attempts continue syncing. Cloud sync errors do not delete or block the local copy.

The Data API needs PostgreSQL grants as well as RLS policies. The grant migration gives authenticated students the minimum CRUD privileges on public.omr_attempts, while anon remains denied and the existing auth.uid()-based RLS policies continue to isolate each student's rows.

Never put a service-role key in .env.local or any VITE_* variable. Use only the publishable/anon key in the browser.
