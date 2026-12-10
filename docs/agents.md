# Agent & Contributor Engineering Rules

> Mandatory rules for AI coding agents and human contributors. Last updated: 2026-12-10.

## 1. Read before changing code

Before implementing a feature or fixing a bug, read:
1. README.md
2. roadmap.md
3. docs/specification.md
4. This file (docs/agents.md)
5. Relevant legacy files when migrating or changing existing behaviour.

Inspect actual code and tests for prior decisions or behaviour; do not rely only on assumptions or summaries.

## 2. Product guardrails

- This is an OMR response-sheet tool for physical question papers.
- Students record their paper answers and upload their own answer-key PDF after solving.
- Preserve the 180-question structure and subject boundaries unless the specification is deliberately revised.
- Preserve PDF extraction, manual key correction, configurable marking, result analysis, and result export.
- Do not replace per-attempt student-uploaded keys with a central key without explicit product approval and a specification update.
- Do not enable exam start or claim production readiness until persistence, recovery, submission, scoring, and error handling work end-to-end.
- Keep legacy/ intact as a reference until React passes regression checks.

## 3. Documentation is part of every change

**Every implementation change must include the corresponding documentation update in the same commit or pull request.**

For each change:
1. Update roadmap.md when phase status, milestone, or delivery sequence changes.
2. Update docs/specification.md when behaviour, requirements, data model, architecture, security, or acceptance criteria change.
3. Update docs/agents.md when contributor/agent rules, commands, testing policy, or workflow changes.
4. Update README.md when setup, run, deployment, or top-level project information changes.
5. Update SQL migration/schema documentation when database structures or RLS policies change.
6. Commit documentation with the implementation; do not defer required docs to a later cleanup.
7. If no documentation file needs changing, explain why in the PR description.

A task is incomplete if required documentation is stale or missing.

## 4. Branch and Git safety

- Work on the requested feature branch; current migration branch: feat/react-vite-migration.
- Do not push migration work directly to main unless explicitly asked.
- Never force-push or rewrite shared history.
- Keep commits focused and descriptive.
- Inspect the diff/compare view before committing.
- Preserve unrelated user changes; do not reset, overwrite, or delete files for convenience.
- Keep legacy/ unchanged unless explicitly required; document any legacy edits.

## 5. Architecture and code quality

- Use React + TypeScript with strict type checking.
- Keep src/main.tsx as bootstrap, not the home for all feature logic.
- Organise by domain (auth, exam, OMR, timer, answer-key, results, persistence, sync).
- Keep scoring and PDF parsing in testable pure modules where practical.
- Avoid duplicate sources of truth for answers, timer state, and attempt status.
- Validate user input and parsed PDF values.
- Use stable question numbers 1–180; convert indexing only at UI boundaries if needed.
- Handle loading, empty, offline, retry, and error states.
- Use accessible labels, keyboard controls, focus states, and semantic controls.

## 6. Data safety and persistence

- Persist meaningful OMR changes immediately; do not rely only on beforeunload or periodic autosave.
- Await/serialize IndexedDB writes and surface failures.
- Use versioned IndexedDB schemas and safe upgrade paths.
- Treat local and cloud persistence as separate states.
- Use idempotent cloud writes and retry-safe sync.
- Define multi-tab/device conflict behaviour before enabling concurrent editing.
- Never silently delete or replace attempts/results.
- Store answer-key and marking-scheme snapshots needed to reproduce historical results.

## 7. Security

- Never commit credentials, API keys, service-role keys, access tokens, or real student data.
- Browser code may use only the Supabase publishable/anon key and project URL.
- Privileged operations run only in trusted server-side code.
- Enable RLS on every user-owned table and private Storage bucket.
- Test ownership isolation with at least two student identities.
- Students cannot set their own admin role or access other students' records.
- Treat uploaded PDFs as untrusted files; validate type/size and handle parser failures safely.
- Do not log passwords, tokens, private key contents, or unnecessary personal information.

## 8. Testing and verification

Before marking work complete:
- Run npm install when dependencies change and commit/update the lockfile when the project adopts one.
- Run npm run typecheck, npm test, and npm run build.
- Review the npm audit summary from CI; do not apply breaking automatic fixes without checking the dependency tree and regression impact.
- CI enforces `npm audit --audit-level=high`; resolve high/critical advisories before merging.
- Do not enable setup-node npm caching unless a supported lockfile is committed; the current migration branch uses npm install without a lockfile.
- Run npm run build.
- Run relevant unit/integration tests; add tests for new logic and bug fixes.
- For OMR/scoring changes, compare outputs with legacy fixtures.
- For persistence, test reload/restart and storage failure paths.
- For database changes, apply migrations to a clean test project and verify RLS.
- For auth changes, test signup, verification, login, logout, and expired-session behaviour.
- Report exactly which commands passed or failed, including CI failures and their actual root cause. Never claim tests passed unless they were actually run.
- If credentials/environment are unavailable, state which verification is blocked.

## 9. Database and migration rules

- Commit SQL migrations; do not rely on manual dashboard-only schema edits.
- Keep migrations ordered, reviewable, and safe on a clean database.
- Add indexes, foreign keys, uniqueness, and check constraints for core invariants.
- Enable RLS and add explicit policies in the same migration that creates user-owned tables.
- Prefer additive migrations; destructive changes require an explicit plan and backup/rollback notes.
- Keep generated database types synchronized when adopted.

## 10. Definition of done

A feature is done only when requirements and edge cases match docs/specification.md; implementation is complete; relevant error/offline/recovery states work; tests cover important behaviour; typecheck/build pass; security/RLS checks pass for data work; documentation is updated in the same commit/PR; and the final report lists changed files, branch/commit, actual tests run, and remaining limitations.

## 11. Current implementation order

1. Audit legacy behaviour.
2. Port the OMR experience to React.
3. Implement IndexedDB autosave and recovery.
4. Implement Supabase schema, RLS, and student cloud records.
5. Port student-uploaded PDF answer-key extraction and result calculation.
6. Add student history and progress.
7. Stabilise and test the student workflow.
8. Only then begin the admin dashboard.

Do not jump to admin work while the core student workflow can still lose data.


## 12. OMR migration-specific checks

- Preserve the legacy parser's accepted patterns and first-match-wins rule unless a documented parser change is approved.
- Preserve the legacy rule that an attempted response with a blank answer-key cell is wrong; warn the student before evaluation when key cells are missing.
- Keep PDF extraction in the browser; do not send answer-key content to logs or third-party services.
- Save the entire local attempt snapshot, including the PDF Blob, through the serialized IndexedDB write queue.
- Do not call a local save a cloud backup. UI wording must distinguish device-local persistence from confirmed cloud sync.
- Use a deadline timestamp for the running timer; do not persist every one-second display tick.
- Add or update scoring and parser tests with every relevant behaviour change.


## 13. Multi-tab local editing

- Acquire an exclusive Web Lock scoped to the authenticated user before restoring or mutating local attempts.
- Keep the lock for the OMR editor lifetime and release it on unmount; browser termination must release it automatically.
- Fail closed if Web Locks are unavailable or another tab owns the lock. Do not implement an unverified localStorage lease as a safety substitute.
- Explain that the policy applies to tabs in the same browser profile only; cloud/device conflict resolution remains a separate requirement.
- Test two-tab contention, release after closing the owner tab, and recovery after browser restart before release sign-off.
