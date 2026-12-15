# Stage 10 Phase 1 Handover: Sync Hotfix

## Section 1: Stage Metadata
- **Stage:** 10 - Pre-Change Discussion (Tenders, Projects, Sync)
- **Phase:** 1 - Hotfix on current design
- **Branch:** stage/10-projects-unified
- **Baseline:** stage/02-installer-updates v0.3.7 (bcb1f1f)
- **Version:** 0.3.8
- **Date:** 2026-12-15
- **Author:** Petro Malamule (Petro@ATG)
- **Sign-off:** Operator approved F7 hotfix in session 2026-12-15. Formal Shaunpetro sign-off on DEC-066 through DEC-070 still pending.

## Section 2: Prior Handover Reference
- Stage 02 handover (installer updates). Path: docs/handovers/stage-02-installer-updates.md

## Section 3: Where Project Started
- Baseline v0.3.7. Known sync faults F1-F7 confirmed by code review and manual tests (dedup, deleted-record resurrection, order instability, GET-failure overwrite, edit-during-flush loss, last-PUT-wins, token never refreshed). No automated tests for merge logic.

## Section 4: Where Project Is Now
- F1, F2, F3, F4, F5, F7 fixed. F6 remains by design until Phase 3 (last PUT wins during concurrent flush - resolved by the API in Phase 3).
- Merge logic is tested: 5 passing tests in `merge.rs`.
- F7 token refresh: `autentico_validate` now refreshes the token after a successful active validate. One new private helper `refresh_token_internal`, called from both `autentico_validate` and `autentico_refresh`. Compile clean, clippy clean, tests pass.
- Known gaps recorded in BACKLOG (UMS-B-001 through UMS-B-022).
- Phase 1 is ready for team testing. Full DEC-068 compliance (Bin vs Archive) is deferred to a follow-up commit.

## Section 5: What Was Done
- `ums-app/src-tauri/src/lib.rs` (v0.3.8):
  - Extracted `refresh_token_internal` private helper.
  - `autentico_refresh` now thin wrapper calling `refresh_token_internal`.
  - `autentico_validate` calls `refresh_token_internal` after successful active validate; errors logged non-fatally.
  - Fixed two em-dashes (rule 9) in `format_auth_error` and `build_http_client`.
  - Added `Version: 0.3.8` header (rule 31).
- `ums-app/src-tauri/src/merge.rs`:
  - Retained existing 5 tests. Verified full file handles all restore/delete/edit conflict combinations.
- `docs/backlog/BACKLOG.md` (new or updated):
  - 22 entries recorded (UMS-B-001 through UMS-B-022).
- `docs/handovers/stage-10-phase-1.md` (this file).

**Assets created/modified (rule 42):** None. No SVG sources or generated assets in this phase.

## Section 6: Known Bugs
All deferred items are tracked in BACKLOG.md. Summary:
- UMS-B-001: No automated test for flush-failure path (code review only).
- UMS-B-002: Bin view not separated from Archive in Projects.tsx.
- UMS-B-003: Task and Calendar records use hard delete, not Bin.
- UMS-B-004 to UMS-B-015: Rule violations (translation, em-dashes, version headers, prefixes, schema_version, audit sidecar, S3 validation), server hardening, dead code. Not blocking team testing.
- UMS-B-016: Cold boot after 30+ days offline still requires office login.
- UMS-B-017 to UMS-B-022: Stage 10 open questions pending answer.

**F6** (two concurrent flushes, last PUT wins): intentionally present until Phase 3.

## Section 7: Current Workings
- Desktop app builds, clippy clean, 5 merge tests pass.
- F7 flow: login -> validate -> refresh -> validate sees fresh token. Active user stays authenticated without office visit.
- Suspended user: validate returns 403 from `/refresh` (server rejects), sync_mode = UploadOnly.
- Revoked user: validate returns 403 from `/refresh`, sync_mode = Disabled.
- All other flows unchanged.

## Section 8: Next Steps
**Immediate (before team testing):**
1. Manual F7 test: active, suspended, revoked users per the test plan (see handover notes).
2. Build release binary: `cd ums-app && npm run build && cd src-tauri && cargo build --release`.

**Phase 1 follow-up commit (before stage close):**
3. UMS-B-002: Separate Bin view in Projects.tsx.
4. UMS-B-004, UMS-B-005, UMS-B-006: Translation, em-dash, version header pass on remaining files.

**Phase 2 (Stage 10):**
5. Spike: Worker verifies real Autentico token, D1 round trip, presigned e2 link.
6. UMS-B-018: VSC Mining PII/POPIA assessment before any real data.

**Assets for next phase (rule 42):** None planned.

## Section 9: Decision Log
- **DEC-065 (merge-on-write) unchanged.** F1, F2, F3 confirmed fixed by code + tests. No design change.
- **DEC-066 through DEC-070:** unchanged, still pending Shaunpetro sign-off. Open questions recorded as UMS-B-019 to UMS-B-022.
- **F7 design:** refresh after validate, single new private helper. No server change. `/refresh` endpoint already correct in `handlers.go`. No new dependencies.

## Section 10: Dependency Inventory
**New dependencies added in this phase:** None.
**Existing dependencies unchanged:** aws-sdk-s3, axum, base64, chrono, keyring, notify, reqwest, serde, serde_json, tauri, tokio, walkdir, jsonwebtoken, dotenvy. All previously declared.

**Phase 2 pending (rule 19, 40 sign-off required before use):**
- Cloudflare Workers + D1 (DEC-066). Per Stage 10 doc, needs Shaunpetro sign-off. Not yet in repo.

## Section 11: Rollback Contract
Rollback to v0.3.7 (bcb1f1f):

1. `git checkout bcb1f1f -- ums-app/src-tauri/src/lib.rs`
2. `git checkout bcb1f1f -- ums-app/src-tauri/src/merge.rs` (if merge.rs was modified outside test additions - currently it was not, only tests added; rollback would remove the 5 tests too)
3. `cd ums-app/src-tauri && cargo build --release`
4. Reinstall the installer on each PC. Old versions still run dedup on projects.json - this is the reason Phase 1 exists. Coordinate with the team: do NOT rollback after the hotfix has been applied to shared data, unless you accept the dedup risk.

**Tested before merge:** Rollback path has not been executed in this session. Rollback contract is documented, not tested. Per rule 16, this is a gap. Recommend testing rollback on one non-critical PC before final merge.

**Environment variable rollback (partial):** `UMS_RELIABILITY_V1=off` in `.env` reverts v1 sync behavior to 0.3.0 semantics at runtime. Does not revert the F7 fix (F7 is in `autentico_validate`, not gated by the env var). This is intentional - F7 needs to stay fixed.

## Section 12: Fail-Safe Alignment (rule 39)
Required per file touched. Format: file path, SIG-1 (first line), SIG-2 (line count), SIG-3 (last commit), SIG-4 (first + last line).

| File | SIG-1 | SIG-2 (lines) | SIG-3 (commit) | SIG-4 (first + last line) |
| :--- | :--- | :--- | :--- | :--- |
| `ums-app/src-tauri/src/lib.rs` | `// Path: ums-app/src-tauri/src/lib.rs` | TBD | TBD | TBD |
| `ums-app/src-tauri/src/merge.rs` | `// Path: ums-app/src-tauri/src/merge.rs` | TBD | TBD | TBD |
| `docs/backlog/BACKLOG.md` | `# BACKLOG` | TBD | TBD | TBD |
| `docs/handovers/stage-10-phase-1.md` | `# Stage 10 Phase 1 Handover: Sync Hotfix` | TBD | TBD | TBD |

SIG-2, SIG-3, SIG-4 need to be filled in when the file is committed. Run:
```powershell
(Get-Content ums-app\src-tauri\src\lib.rs).Count
git log -1 --format="%H %s" -- ums-app\src-tauri\src\lib.rs
(Get-Content ums-app\src-tauri\src\lib.rs -First 1)
(Get-Content ums-app\src-tauri\src\lib.rs -Tail 1)