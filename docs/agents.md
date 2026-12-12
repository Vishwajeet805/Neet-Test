# Agent & Contributor Rules

> Mandatory for AI agents and contributors. Last updated: 2026-12-12.

1. Read README.md, roadmap.md, docs/specification.md, this file, and relevant legacy code before changes.
2. Preserve the physical-paper + digital OMR product model; students upload their own answer-key PDF per attempt.
3. Keep legacy/ unchanged unless explicitly requested.
4. Every code, SQL, configuration, or workflow change must include relevant documentation updates in the same commit/PR.
5. Use React + strict TypeScript; keep scoring and parsing testable.
6. Save every meaningful OMR change to IndexedDB first. Cloud sync must never block or replace a successful local save.
7. Cloud writes must be authenticated, owner-checked, idempotent and retry-safe. Never sync a snapshot until its local IndexedDB write has succeeded.
8. Never put Supabase service-role secrets in frontend code. Browser code may use only project URL and publishable/anon key.
9. Enable RLS on every student-owned table and private Storage bucket. Include ownership policies in the same SQL migration.
10. Do not trust UI route protection as authorization. Verify ownership in RLS and trusted server-side code.
11. Never delete local attempts merely because cloud sync succeeded.
12. Report local-save and cloud-backup statuses separately. Do not claim cloud backup if the write failed or configuration is absent.
13. For database changes, commit ordered SQL migrations and test them on a clean Supabase project. Test with two student identities.
14. Run npm run typecheck, npm test, npm run build, and high/critical npm audit before completion. Report any checks that could not run.
15. When changing IndexedDB stores, increment the database version and migrate additively; never delete existing student attempts during an upgrade.
16. Keep attempt writes and outbox writes in the same transaction. Acknowledgement must delete only the exact snapshot version that was successfully synced.
17. Do not start admin work until student attempt persistence, history and privacy are stable.
18. Keep attempt detail, restore and comparison views owner-scoped; never trust a URL attempt ID without verifying both the authenticated user and the stored attempt owner. Restore a selected cloud snapshot into IndexedDB before opening it for editing. Keep comparisons read-only.
19. For every exposed Supabase table, grant only the minimum PostgreSQL privileges required by the intended client role, then enforce row ownership with RLS. RLS policies do not replace table grants. Keep anon access revoked for private student data.
20. A failed pending snapshot must remain in the outbox, but must not block attempts later in the queue from syncing. Add tests for successful acknowledgement, failure retention, and continued processing.
21. Admin roles must be stored in a non-exposed schema; never authorize from user-editable user_metadata or a frontend email check.
22. Any admin RPC must verify auth.uid() against the private role table, use a fixed search_path when SECURITY DEFINER is required, revoke PUBLIC/anon execution, and return only the minimum required data.
23. Never expose service-role credentials in browser code or return raw attempt payloads / private Storage paths from admin summary endpoints.

## Supabase cloud sync

- Atomically write attempt snapshots and pending-sync outbox entries in one IndexedDB transaction.
- Keep the outbox restart-safe and remove only the exact snapshot version acknowledged by Supabase.
- Verify the active Supabase user matches the attempt owner before every cloud read/write.
- Use idempotent upsert by stable attempt UUID and serialize writes so older snapshots cannot overwrite newer ones.
- Keep answer-key PDFs in a private Storage bucket; never generate public URLs.
- Restore only records selected under the authenticated user's RLS context.
- Test RLS isolation and private Storage access with two independent student accounts before calling the feature production-ready.
- Provide a student-visible manual retry path for pending backups; never imply a local-only attempt is backed up.

24. Every new OMR attempt must have a non-empty, trimmed test name (maximum 100 characters); keep older snapshots without testName readable with a legacy display fallback.
25. Never fabricate question-level answers when importing a historical score report. Keep summary-only imports in a separate model/table and label them clearly in history.
26. Parse historical PDFs client-side with PDF.js where selectable text exists. Do not silently switch to OCR or upload source PDFs; scanned files must be identified as unsupported until an explicit OCR workflow is added.
27. Present extracted historical values for user review and correction before saving. Validate score/max marks and preserve unknown values as null rather than guessing.
28. Imported result rows must have owner-scoped RLS, explicit minimum authenticated table grants, and no anon/PUBLIC access. Verify the signed-in owner before every import read/write.
29. Update roadmap.md, docs/specification.md and docs/agents.md in the same PR for feature changes.

30. Answer-key parsing must reject headings and prose; only complete structured question/option rows are eligible. Add regression tests for heading numbers and missing/duplicate question entries.
31. Once an OMR attempt is submitted or its timer is paused/expired, response options must not accept changes. Enforce this in event handlers/state transitions as well as disabled UI controls; never provide a route back to editable submitted responses.
32. Historical result imports must preserve negative scores and date-only calendar values. Avoid converting date-only strings through UTC timestamps; test India timezone cases.
33. Keep SPA deep-link refresh support configured for the production hosting provider and verify direct refresh on nested routes.
34. Ensure account sign-out remains reachable at mobile breakpoints.
35. Keep database CHECK constraints aligned with frontend validation and parser semantics; historical result scores may be negative down to -max_marks and must remain no greater than max_marks.


36. Historical results use the versioned JSON contract in `src/features/omr/historicalResults.ts` as the canonical source of truth. Do not add a new primary PDF/OCR import path.
37. Keep the result schema portable: never export user IDs, authentication data, local sync state, or private storage paths.
38. Validate the complete JSON batch before writing. Reject unsupported schema versions and malformed records; skip duplicate result IDs and never silently overwrite an existing result.
39. Save imported historical results to IndexedDB before attempting Supabase backup. Cloud failures must leave the local record intact and marked pending.
40. Store the canonical detailed payload in the existing owner-scoped `omr_imported_results.result_data` JSONB column. Keep summary columns for efficient history queries; do not upload duplicate JSON/PDF files to Supabase Storage.
41. Historical result records must preserve all four subject metrics (correct, wrong, skipped, marks, accuracy, starred, review) and 180 question records (selected answer, correct answer, status, marks awarded, starred, review) wherever the source provides them.
42. Unknown historical facts must remain null and display as Unavailable. Never fabricate answer selections, answer keys, dates, marks, starred or review flags.
43. IndexedDB upgrades must be additive. Version 3 adds the historical-results store without deleting or rewriting existing attempts or pending-sync records.
44. Legacy summary-only historical rows remain readable as summary_only; do not synthesize question-level data for them.
45. JSON import/export must round-trip the same schema version and result IDs. Test duplicate handling, invalid schema, malformed question arrays, and export privacy.
46. Render imported historical results inline in the unified Test history list with a clear Imported label. Keep their source table and owner-scoped RLS separate from live OMR attempts; do not fabricate attempts or expose restore/continue or live-attempt comparison actions for imported rows.


47. Overall Performance must aggregate live evaluated OMR attempts and imported historical results at the presentation/analytics layer only; never duplicate imported rows into the live attempts table.
48. Apply source filters consistently to every metric and visualization. Imported summary-only/partial records may contribute only verified fields; missing metrics stay unavailable and must never be replaced with zero.
49. Exclude blank starter templates without score evidence from performance totals. Do not infer question-level analytics from missing historical question data.
50. Preserve local-first historical reads and authenticated owner-scoped cloud reads; a cloud refresh failure must not hide locally saved historical results.


51. Post-test mistake analysis must remain owner-scoped and must not alter submitted answers, answer keys, score calculations, or original star/review flags. Store it in the existing LocalAttempt snapshot and outbox; preserve compatibility with older snapshots where the field is absent.
52. Mistake analysis must include wrong questions and questions explicitly starred or flagged for review, without duplicate entries. Keep the seven root-cause categories stable and test question eligibility/progress helpers.
53. Save analysis to IndexedDB before cloud sync. Report local persistence and cloud backup independently; never claim cloud success if sync failed or is offline.
54. Do not fabricate question-level mistake analysis for imported summary-only historical results. Extend imported JSON analysis only when verified question rows are available and the canonical schema/persistence path is updated consistently.
