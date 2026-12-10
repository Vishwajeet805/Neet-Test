# NEET Practice Platform — React Migration

This branch introduces the React + Vite + TypeScript foundation while preserving the original Vanilla JS application under legacy/ as the migration reference.

## What this application does

Students already have their own physical NEET question paper. They solve it on paper, record selected options in this application's 180-question OMR response sheet, and upload the answer-key PDF for that attempt to calculate and save their result.

**This is not a digitized question-paper/question-bank application.** The app records OMR responses; it does not provide question statements or options.

## Documentation

- [Project roadmap](roadmap.md) — phases, status, release gates, and deferred admin scope.
- [Product & technical specification](docs/specification.md) — user journeys, OMR rules, scoring, persistence, architecture, data model, security, and acceptance criteria.
- [Agent & contributor rules](docs/agents.md) — mandatory engineering, testing, security, and documentation-update rules.

Documentation is part of implementation: update relevant docs in the same commit/PR as every code, schema, configuration, or workflow change.

## Current migration deliverable

- React 19 + Vite + TypeScript foundation.
- Supabase JS client configuration.
- Email/password signup and login scaffold.
- Session restoration and protected student routes.
- Student dashboard shell.
- Initial React OMR workflow with local IndexedDB attempt persistence, PDF answer-key extraction, manual key correction, scoring, analysis, and print-to-PDF.
- Original app retained under legacy/.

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

The React OMR workflow now has an initial local-first implementation. Cloud sync, cross-device recovery, persisted student history, and admin analytics remain pending. Automated parser/scoring tests and a GitHub Actions CI workflow are included. CI runs dependency audit, typecheck, tests, and production build. The 2026-12-10 run passed with 7 tests and zero high/critical npm audit findings; manual browser and persistence-failure testing is still required. Local IndexedDB is not a cloud backup and can be lost if browser site data is cleared. See roadmap.md for phase-level status.
