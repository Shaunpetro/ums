# BACKLOG

## Phase 1 deferred items (Stage 10 hotfix)

### UMS-B-001: Flush failure test (Rust)
- **Description:** `flush_pending_json` in `lib.rs` re-queues on any GET error other than "no such key", but there is no automated test proving this. Phase 1 gate item. Testing requires either a wiremock dev-dependency (rule 19/40 sign-off) or refactoring the S3 call into a closure. `flush_pending_json` is removed in Phase 3 when the API replaces S3 for these writes, so a test here has a two-phase lifetime.
- **Blocking:** No. Code review confirms `is_no_such_key()` is the only write-without-merge path.
- **Owner:** Petro
- **Deferred to:** Phase 3 or Phase 1 follow-up commit, per sign-off

### UMS-B-002: Bin view separation in Projects.tsx
- **Description:** DEC-068 requires Bin and Archive to be separate concepts. `visibleProjects` in `Projects.tsx` filters on `p.archived` only, so binned and archived records appear together. A third view toggle (Board / List / Bin) is needed, with Bin filtering on `deleted_at` and showing deleted-by and deleted-at. Delete reason field per DEC-068 also missing.
- **Blocking:** No for team testing. Blocking for DEC-068 compliance.
- **Owner:** Petro
- **Deferred to:** Phase 1 follow-up commit

### UMS-B-003: Task and Calendar recoverable delete
- **Description:** `Task` and `CalendarEvent` structs in `lib.rs` have no `deleted_at`, `deleted_by`, `restored_at` fields. The merge logic handles them via the "never deleted" fast path, so tasks and calendar use hard delete. DEC-068 requires all user-visible records to use Bin, not hard delete. Extend the fields and the frontend delete path, or explicitly scope DEC-068 to Projects only and record the decision.
- **Blocking:** No for Phase 1. Blocking for DEC-068 compliance at stage close.
- **Owner:** Petro + Shaunpetro (scope decision)

### UMS-B-004: Rule 6 translation pass
- **Description:** `Projects.tsx`, `AppShell.tsx`, `LoginScreen.tsx` contain hardcoded English strings. All user-facing strings must use `t()` with i18next keys per rule 6. Full pass needed across the app, not just these three.
- **Blocking:** No for team testing. Blocking for stage close (rule 17 test gate lists ESLint, and rule 6 is a rule).
- **Owner:** Petro
- **Deferred to:** Phase 1 follow-up or Phase 2

### UMS-B-005: Rule 9 em-dash cleanup
- **Description:** Em-dashes (U+2014) present in `Projects.tsx` (placeholders, fallback text, import table) and `LoginScreen.tsx`. `lib.rs` fixed in Phase 1 (format_auth_error, build_http_client comment). Remaining files: `AppShell.tsx` (check), `Projects.tsx`, `LoginScreen.tsx`, and any other TSX not audited yet.
- **Blocking:** No. Cheap to fix, just not done.
- **Owner:** Petro

### UMS-B-006: Rule 31 version headers
- **Description:** Version header missing on `Projects.tsx`, `AuthContext.tsx`, `AppShell.tsx`, `LoginScreen.tsx`, `merge.rs`. `lib.rs` got `Version: 0.3.8` in this hotfix.
- **Blocking:** No. Cheap.
- **Owner:** Petro

### UMS-B-007: Rule 8 ums_ prefix debt
- **Description:** Rust functions not `ums_` prefixed throughout `lib.rs` and `merge.rs`. TS components not `Ums*` prefixed (`Projects`, `AppShell`, `LoginScreen`, `AuthProvider`). CSS classes not `ubv-` prefixed. Pre-existing debt, not introduced by Phase 1.
- **Blocking:** No. Recorded for the next architectural sweep.
- **Owner:** Petro

### UMS-B-008: Rule 37 schema_version on local config JSON
- **Description:** `api_budget.json`, `sync_configs.json`, `storage_usage.json` have no `schema_version`. Rule 37 requires it on stored config JSON. Add version and migrate-on-read.
- **Blocking:** No. Local files, low blast radius.
- **Owner:** Petro

### UMS-B-009: Rule 7 S3 key regex validation
- **Description:** `sanitize_prefix` only appends trailing slash. Rule 7 requires all S3 object keys validated against a regex before any write. Pre-existing.
- **Blocking:** No. Backlog for next sweep.
- **Owner:** Petro

### UMS-B-010: Rule 36 audit sidecar on S3 writes
- **Description:** No audit record companion on S3 writes from `flush_pending_json`, `upload_local_file`, `send_it_alert`, `upload_compliance_doc`, `create_folder`, `delete_object`. Phase 3+ per Stage 10 doc, but the write paths are the exact ones that will need it.
- **Blocking:** No for Phase 1. Blocking for Stage 10 Phase 3.
- **Owner:** Petro

### UMS-B-011: Autentico server hardening
- **Description:** (a) `adminUsers` uses `!=` string compare for admin token - switch to `subtle.ConstantTimeCompare`. (b) `adminUsers` does not call `withVersion` - inconsistent with other endpoints. (c) no rate limit on login. (d) `revoked_tokens` table grows unbounded, no cleanup job. (e) `AutoRevokeExpiredSuspensions` updates `users` directly without `logRevocation` - audit gap. (f) `ListUsers` in db.go is dead code, `adminUsers` runs its own query.
- **Blocking:** No.
- **Owner:** Petro

### UMS-B-012: get_storage_usage not budget-counted
- **Description:** `get_storage_usage` calls `list_objects_v2` but does not call `reserve_poll_budget`. 4-hour cache limits impact but hits bypass the budget. Pre-existing.
- **Blocking:** No.
- **Owner:** Petro

### UMS-B-013: AppShell roster poll too frequent
- **Description:** `fetch_autentico_users` polled every 60 seconds from `AppShell.tsx` - 1440 requests/day per desktop. Consider 5-minute interval or event-driven.
- **Blocking:** No.
- **Owner:** Petro

### UMS-B-014: Multi-company switcher is dead UI
- **Description:** `AppShell.tsx` company dropdown item for other orgs logs `Multi-company switching requires Autentico.` to console and does nothing. Either implement or hide. Currently a confusing UI.
- **Blocking:** No.
- **Owner:** Petro

### UMS-B-015: `ums-current-user` dead cleanup line
- **Description:** `AuthContext.tsx` calls `localStorage.removeItem('ums-current-user')` on every boot. Dead code from old auth model.
- **Blocking:** No. Cleanup.
- **Owner:** Petro

### UMS-B-016: Cold boot after 30+ days offline
- **Description:** If the app is closed for 30+ days, `get_cached_user` returns null (both `exp` check and `last_validate` 30-day gate), boot fallback calls `autentico_refresh` with expired token, server rejects. User must log in from office. This is the residual F7 pain. Fix requires either longer JWT TTL or refresh-token grant - Stage 10 DEC-066 territory, not Phase 1.
- **Blocking:** No for team testing. Documented as known limitation.
- **Owner:** Petro + Shaunpetro (Stage 10 design)

### UMS-B-017: Role set lacks editor/member for DEC-070
- **Description:** DEC-070 restricted visibility assumes "editor" and "member" roles. Current Autentico role set: super_admin, devops_admin, pa, pm, technical_manager, finance_manager, accountant, hr. Either add roles or use per-record membership tags independent of role. Decide before Phase 5.
- **Blocking:** No for Phase 1. Blocking for Stage 10 Phase 5.
- **Owner:** Petro + Shaunpetro

### UMS-B-018: VSC Mining PII/POPIA assessment
- **Description:** Stage 10 open question 3: is a cloud-hosted database acceptable for VSC Mining, including personal information held outside South Africa? Requires compliance sign-off before Phase 2 with real data.
- **Blocking:** Yes for Stage 10 Phase 2. Not blocking for Phase 1 team testing.
- **Owner:** Shaunpetro + external compliance

## Stage 10 open questions (recorded for tracking)

- **UMS-B-019:** Is sales funneling (a) internal project or (b) lead tracking? Affects Tender stages. Answer before Phase 4.
- **UMS-B-020:** Who sees money? Proposed list in DEC-070. Confirm before Phase 3.
- **UMS-B-021:** Do all tender rows have a tracker number? Affects Phase 4 import matching.
- **UMS-B-022:** Does "done" today mean delivered or closed? Affects migration mapping.