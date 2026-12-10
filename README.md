# NEET Practice Platform — React Migration

This branch introduces a React + Vite + TypeScript foundation while keeping the stable Vanilla JS files on the branch for regression reference.

## Important scope clarification

The current application is an **OMR response-sheet answer checker**. It has 180 answer bubbles, a timer, markers, PDF.js answer-key extraction and browser-side result analysis. It does not currently contain the actual 180 question statements/options. The new exam flow must continue to describe itself as an OMR sheet until a digitized paper is supplied.

## Current migration deliverable

- React 19 + Vite + TypeScript foundation
- Supabase JS client configuration
- Supabase email/password registration and login
- Session restoration and protected student routes
- Student dashboard shell
- Exam information screen with start disabled until attempt persistence/scoring is implemented
- Existing style.css and script.js retained for the legacy implementation

## Run locally

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
cp .env.example .env.local
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

PowerShell: `Copy-Item .env.example .env.local`

Build: `npm run build`

## Supabase configuration

Create a Supabase project, copy its Project URL and publishable/anon key into `.env.local`, enable email/password auth and configure local/production redirect URLs. Do not place a service-role key in browser code.

## Migration phases

1. Port OMR interactions and preserve current scoring/PDF behaviour; add regression tests.
2. Implement IndexedDB save-on-change and deadline-based timer recovery.
3. Add PostgreSQL schema, RLS, attempt lifecycle and secure server-side scoring.
4. Add central answer-key administration/import.
5. Add attempt history, subject analytics and PDF reports.
6. Run multi-account, offline, recovery and deployment tests.

The exam start button intentionally remains disabled until the attempt API and persistence are implemented. This prevents students from mistaking a UI scaffold for a fully recoverable, scored examination.
