# Agent & Contributor Rules

> Mandatory for AI agents and contributors. Last updated: 2026-12-10.

1. Read README.md, roadmap.md, docs/specification.md, this file, and relevant legacy code before changes.
2. Preserve the physical-paper + digital OMR product model; students upload their own answer-key PDF per attempt.
3. Keep `legacy/` unchanged unless explicitly requested.
4. Every code, SQL, configuration, or workflow change must include relevant documentation updates in the same commit/PR.
5. Use React + strict TypeScript; keep scoring and parsing testable.
6. Save every meaningful OMR change to IndexedDB first. Cloud sync must never block or replace a successful local save.
7. Cloud writes must be authenticated, owner-checked, idempotent and retry-safe. Never sync a snapshot until its local IndexedDB write has succeeded.
8. Never put Supabase service-role secrets in frontend code. Browser code may use only project URL and publishable/anon key.
9. Enable RLS on every student-owned table and private Storage bucket. Include ownership policies in the same SQL migration.
10. Do not trust UI route protection as authorization. Verify ownership in RLS and trusted server-side code.
11. Never delete local attempts merely because cloud sync succeeded.
12. Report local save and cloud sync status separately. Do not claim cloud backup if the write failed or configuration is absent.
13. For database changes, commit ordered SQL migrations and test them on a clean Supabase project. Test with two student identities.
14. Run npm run typecheck, npm test, npm run build, and high/critical npm audit before completion. Report any checks that could not run.
15. Do not start admin work until student attempt persistence, history and privacy are stable.


## 14. Supabase cloud sync

- Keep local IndexedDB as the first acknowledged save; start cloud sync only after that write succeeds.
- Keep local-save and cloud-backup statuses separate in the UI.
- Verify the active Supabase user matches the attempt owner before every cloud read/write.
- Use idempotent upsert by stable attempt UUID and serialize writes so older snapshots cannot overwrite newer ones.
- Keep answer-key PDFs in a private Storage bucket; never generate public URLs.
- Restore only records selected under the authenticated user's RLS context.
- Do not describe online-event retry as a durable offline outbox. Document any missing restart-safe retry or conflict-resolution behaviour.
- Apply SQL migrations to a real Supabase test project and verify isolation using two student accounts before calling the feature production-ready.
