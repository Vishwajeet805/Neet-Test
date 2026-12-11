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
20. A failed pending snapshot must remain in the outbox, but must not block attempts later in the queue from syncing. Add tests for successful acknowledgement, failure retention, and continued processing.\n21. Admin roles must be stored in a non-exposed schema; never authorize from user-editable user_metadata or a frontend email check.\n22. Any admin RPC must verify auth.uid() against the private role table, use a fixed search_path when SECURITY DEFINER is required, revoke PUBLIC/anon execution, and return only the minimum required data.\n23. Never expose service-role credentials in browser code or return raw attempt payloads / private Storage paths from admin summary endpoints.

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


36. Keep selectable-text PDF extraction as the primary path; OCR is only a fallback when no meaningful text exists. Render scanned pages locally in the browser, never upload source result PDFs to an OCR provider, pin external OCR assets to explicit versions, enforce file/page limits, and always require human review before persisting OCR-derived values.
37. OCR confidence is advisory, not a validation substitute. Flag low-confidence output, preserve negative scores and date-only values, never invent missing fields, and test both the text-native bypass and OCR fallback/failure paths.
38. When OCR requires CDN-hosted workers or language assets, document the network dependency and privacy boundary; provide actionable errors when assets cannot load. Do not claim offline OCR support until all worker, WASM and language assets are bundled locally.


39. For known scanned report layouts, use bounded region-aware OCR rather than trusting one whole-page text stream. Use OCR word geometry to associate labels with values; preserve the generic OCR path for other layouts. Any inferred count must be mathematically constrained by explicit totals (for example, a 45-question subject card), and regression tests must cover the real observed layout.


40. For generated scanned result layouts, do not assume subject values sit within a fixed pixel distance of labels; use row alignment and right-of-label geometry that is resilient to render scale. A missing summary count may be derived only from explicit arithmetic invariants (total - correct - skipped), with non-negative integer validation and human review. Keep regression samples for more than one report and verify the actual PDFs in-browser before merge.
