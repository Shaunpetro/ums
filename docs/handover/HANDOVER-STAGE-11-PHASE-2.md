
# Stage 11 Phase 2 Handover: Tenders Foundation

**Path:** docs/handovers/HANDOVER-STAGE-11-PHASE-2.md
**Version:** 1.0
**Date:** 2026-12-17
**Author:** Petro Malamule (Petro@ATG)
**Rules:** 14, 15, 25, 35, 39
**Status:** Draft - pending test gate

---

## 1. Stage Metadata

| Field | Value |
| :- | :--- |
| Stage | 11 |
| Phase | 2 |
| Name | Tenders Foundation |
| Baseline at start | 0.3.8 (Projects pipeline live) |
| Target version | 0.4.0 |
| Branch | stage/11-tenders-pipeline |
| Rules version | v2.0 |

---

## 2. Prior Handover Reference

No prior Stage 11 handover. Prior reference is Stage 10 Phase 1 hotfix (v0.3.8), which shipped the merge-on-write soft-delete fix, the failed-GET re-queue fix, and the token refresh on validate. See `CURRENT.md` at 2026-12-14 for state before this stage.

Pre-change discussion: `docs/architecture/TENDERS.md` (v2, closed). DEC-086 through DEC-089 signed at closure.

---

## 3. Where Project Started

- Projects pipeline live at 0.3.8 with soft delete, CSV import, merge-on-write with `deleted_at` / `restored_at`.
- `Tenders.tsx` was a mockup with hardcoded data. No persistence, no commands, no entities.
- Company Profile saved as full overwrite with no merge (C11/C31 open).
- Compliance profile fetched from S3 on every launch and every modal open. No local cache.
- `compileEmailTemplate` in `emailTemplate.ts` interpolated attribute values without escaping (C53).
- No tenders entities, no tenders commands, no tenders JSON files.
- No `admin:checklist` capability. No `read:money` capability. `pm` lacked `write:tenders`.

---

## 4. Where Project Is Now

- Tenders pipeline foundation live at 0.4.0: engagements, rounds (fluid), sub-projects, checklist from template, files (local until submit, S3 snapshot on submit), submit, unsubmit, outcome, bin, auto-expiry.
- Compliance profile cached locally. Compliance files cached locally. Daily check on first launch. Attach flows resolve from local manifest.
- Email template attribute values escaped. `safeUrl` rejects `javascript:`, `data:`, `vbscript:` schemes.
- Capabilities `admin:checklist` and `read:money` added. `write:tenders` on `pm`.
- Compliance cache status visible in Company Profile header. Force refresh button available.

Not started (Phase 3+): conversion to project (ConversionLink), compilation, Company Profile Awards/Completions/Referrals tabs, template editor UI, pack ingestion, self-assessment, activity feed, CSV import, restricted visibility, server-side API.

---

## 5. What Was Done

### Backend (`ums-app/src-tauri/`)

**New module `tenders.rs`.** Entities: TenderClient, TenderEngagement, TenderRound, SubProject, RoundChecklistItem, ChecklistTemplate, ChecklistTemplateItem, SubmissionReceipt, TenderFile. Commands: `read_tenders_file`, `write_tenders_file`, `upload_tenders_file`, `seed_checklist_template`, `submit_tender_round`, `unsubmit_tender_round`, `record_round_outcome`. File registry of 9 JSON files, each with its own array and S3 key under `{org}/shared/tenders/`.

**`rbac.rs`.** Added `admin:checklist` and `read:money` per DEC-088. Added `write:tenders` to `pm` (DEC-088 addendum).

**`lib.rs`.** Added `mod tenders;`. Made 8 helpers `pub(crate)` for tenders use. Extended `requeue_dirty_pipelines` with 9 tenders files. Extended `merge_payload_for_key` with 9 tenders keys. Extended poller loop with 5 tenders files (engagements, rounds, subprojects, checklist_items, files; the other 4 refresh on demand to keep Tenders bucket under 200/day). Routed both poller budget reservations through `bucket_for_key(&key)` with `continue` on exhaustion so one bucket's exhaustion does not block the others. Appended 7 tenders commands to `invoke_handler!`.

**`lib.rs` compliance cache.** Added `ComplianceCacheFileEntry`, `ComplianceCacheManifest`, `ComplianceCacheStatus`. Commands `get_compliance_cache_status`, `refresh_compliance_cache`, `resolve_compliance_file`, `clear_compliance_cache`. `get_company_profile` now reads cache first, falls back to S3. `save_company_profile` PUTs S3 first then updates cache. `check_compliance_alerts` reads cache first. Daily check triggers on `AppShell` mount when `needs_refresh` is true.

**Rule 9 cleanup.** Replaced two em-dashes in `lib.rs` with hyphens (`format_auth_error` message, `format_s3_error` fallback). Existing `—` in comments removed.

### Frontend (`ums-app/src/`)

**New `utils/uuid.ts`.** `umsUuidv7()` generator using `crypto.getRandomValues` and the standard UUIDv7 timestamp/version layout.

**New `utils/tendersApi.ts`.** Typed invoke wrappers for the 7 tenders commands. Full TypeScript interfaces for all 9 tenders entities.

**`utils/emailTemplate.ts`.** Added single-quote escape to `escapeHtml`. Added `safeUrl()` that rejects `javascript:`, `data:`, `vbscript:`. Wrapped all attribute interpolations in `escapeHtml` (background_color, text_color, logo_url, image_url, button_url, unsubscribe_url).

**`components/Layout/AppShell.tsx`.** Added daily compliance cache check effect on user org change; runs `get_compliance_cache_status` and calls `refresh_compliance_cache` if `needs_refresh`. Polls every hour to pick up midnight rollover. Nothing else changed.

**`components/Company/CompanyProfile.tsx`.** Added `CacheStatus` interface, cache status indicator in modal header (file count + last checked time), and `Refresh Cache` button (gated by `admin:profile`). `handleRefreshCache` calls `refresh_compliance_cache` with `force: true`. Save path unchanged (still full-overwrite to `company_profile.json`; C11/C31 remain open).

**`pages/Tenders.tsx` (full replacement).** Phase 2 foundation:
- Engagement list with search + bin toggle
- Engagement detail with round list
- Round detail with 3 tabs: checklist, sub-projects, files
- Create engagement, create round (auto-applies template items filtered by round type), add/edit sub-project, add checklist item, add manual checklist item, upload file to round or checklist item
- Submit round (checks verification_check items, warns on pending), unsubmit within 24h, record outcome
- Bin engagement / round / sub-project / item
- Auto-expiry effect: submitted rounds past `submitted_at + validity_period_days` (default 180) get `record_round_outcome` with `expired` on load. Idempotent via state guard.
- Capability gating: `write:tenders` for all mutations
- Version header 0.4.0

### Files touched

| File | Change | New/Modified |
| :- | :--- | :--- |
| `ums-app/src-tauri/src/rbac.rs` | 2 capabilities, `write:tenders` on pm | Modified |
| `ums-app/src-tauri/src/tenders.rs` | New module | New |
| `ums-app/src-tauri/src/lib.rs` | Module, visibility, merge, poller, compliance cache, invoke_handler | Modified |
| `ums-app/src/utils/uuid.ts` | UUIDv7 generator | New |
| `ums-app/src/utils/tendersApi.ts` | Typed invoke wrappers, entity types | New |
| `ums-app/src/utils/emailTemplate.ts` | Escaping, `safeUrl` | Modified |
| `ums-app/src/components/Layout/AppShell.tsx` | Daily compliance cache check | Modified |
| `ums-app/src/components/Company/CompanyProfile.tsx` | Cache status + refresh button | Modified |
| `ums-app/src/pages/Tenders.tsx` | Full replacement | Modified |

### Files NOT touched (for clarity)

`merge.rs` (no change needed; one array per file), `App.tsx` (Tenders route already existed), `AuthContext.tsx`, `Projects.tsx`, `ToastContext.tsx`, `utils/compliance.ts`, `types/company.ts`, `globals.css` (tender CSS classes already defined), `AppShell.css`.

---

## 6. Known Bugs

None introduced by this stage that I am aware of. Pre-existing bugs from the backlog are unchanged and remain documented in BACKLOG.md. Test-gate verification pending; see section 7.

Known limitations accepted per DEC-089:
- Device-clock merge with tie to local
- In-memory write queue; local file is durable copy
- Local auto-expiry transitions converge on next sync
- Restricted visibility (`visibility` field exists, not exposed in UI)
- Server-side authorship/timestamps not enforced
- Number reconciliation deferred to Phase 5 (number_tender and number_project stay null)

Known limitations new to this stage:
- Compliance cache size is unbounded (current-version-per-family only; no hard cap yet). UMS-B-035 tracks.
- `resolve_compliance_file` is implemented but not called from UI yet. Phase 3 compilation.
- Compliance cache runs from `AppShell`, not from a background task. If AppShell does not mount (login screen stuck), cache does not refresh.
- Auto-expiry runs from `Tenders.tsx` effect, so it fires only when someone opens Tenders. If nobody opens Tenders for a week, rounds past validity stay in `submitted` state until someone does.
- Full 86-item seed data not included. 12 starter items shipped. UMS-B-033 tracks.
- `save_company_profile` is still full-overwrite (C11/C31). Compliance cache does not fix that bug; it only reduces reads. Field-scoped save is UMS-B-034.

---

## 7. Current Workings

### Test gate (rule 17)

- [ ] Build succeeds (`cargo build`, `npm run build`) - verify after apply
- [ ] Tests pass (existing tests, no new tests added; UMS-B-001 open)
- [ ] Clippy clean (`cargo clippy -- -D warnings`) - verify after apply
- [ ] ESLint clean - verify after apply
- [ ] TypeScript compiles - verify after apply
- [ ] No secrets committed - verified, no secrets in this delivery
- [ ] Handover complete - this document
- [ ] Rollback tested - not yet tested (see section 11)
- [ ] CURRENT.md updated - yes, this delivery

### Test checklist (manual)

See the test checklist from the previous conversation turn. Summary:

**Email escaping:** set banner background to a value containing `"` (attribute break attempt), set button URL to `javascript:alert(1)`, save, open preview. Both should render normally with escaped/blocked values.

**Compliance cache:** first launch triggers refresh; second launch same day does not; Company Profile header shows cache status; Refresh Cache button forces a refresh; delete a family, refresh, files are GC'd.

**Auto-expiry:** create round, set `submitted_at` in JSON to 200 days ago with 180-day validity, refresh Tenders page, round auto-expires.

**Regression:** engagement create, round create, sub-project CRUD, checklist CRUD, file upload, submit, unsubmit, outcome, bin, restore, `pipeline-updated` event.

### How to run

1. Apply the 9 files.
2. `cd ums-app && npm run build`.
3. `cd ums-app/src-tauri && cargo build`.
4. `cargo clippy -- -D warnings` - should be clean; check for unused imports (see note below).
5. Run `npm run tauri dev`, log in.
6. Execute test checklist.
7. After all tests pass, commit and update SIG-3 values (see section 12).

### Known issue to check on build

`tenders.rs` has `use crate::{check_read_allowed, clear_dirty, format_s3_error, get_json_meta_path, get_s3_client, get_shared_json_path, is_dirty, mark_dirty, reserve_write_budget, sanitize_prefix, ApiBucket, AppState};`

If `clear_dirty` or `sanitize_prefix` are not used inside `tenders.rs`, clippy will flag unused imports. If so, remove those two from the use list. I intended to remove them; double check during build.

Also: `AppState` is used only as a type in `State<'_, AppState>` parameters. That's fine, no warning.

---

## 8. Next Steps

**Stage 11 Phase 3: conversion and compilation.** Scope from TENDERS.md v2:
- ConversionLink entity (tender to project)
- CompilationTemplate, CompilationSection, CompilationSnapshot
- Company Profile Awards, Completions, Referrals tabs (aggregate over TenderDocument)
- `TenderDocument` formal flow (award letter, completion certificate, referral)
- Project setup checklist (mobilisation)
- Reverse conversion (project to tender)
- `resolve_compliance_file` wiring in compilation for `attach_from_profile` items
- Template editor UI under Company Profile → Compliance with `admin:checklist` gate (populates the 86-item checklist; replaces 12-item starter)

**Template editor scope (Phase 3):**
- Version the ChecklistTemplate with `version` bump on edit
- Audit log for template changes (DEC-085 governance)
- "Suggest addition" review queue (regular users, not `admin:checklist` holders)
- "Recently flagged items" section

**Post-Phase 2 cleanups (BACKLOG):**
- UMS-B-032 Template editor UI
- UMS-B-033 Full 86-item seed data
- UMS-B-034 Field-scoped Company Profile save
- UMS-B-035 Compliance cache size cap
- UMS-B-036 `resolve_compliance_file` UI wiring
- UMS-B-037 Email template engine decision (React Email spike)
- UMS-B-038 Old-version compliance cache GC
- UMS-B-039 Company Profile `schema_version`

**Backlog blockers to close in parallel (unrelated to code):**
- DOC-032 (DEC-059 missing from DECISIONS.md)
- DOC-062 (credential rotation)
- DOC-068 (Phase 0 backup)

**Phase 5 open items for Shaunpetro:**
- DEC-066 to DEC-070 sign-off
- UMS-B-018 (POPIA)
- UMS-B-017 (role set)
- UMS-B-019 through UMS-B-022 (Stage 10 questions)

---

## 9. Decision Log

DEC-086 through DEC-089 signed at Stage 11 pre-change closure (2026-12-15). Implemented in this phase per section 5. Summary:

| DEC | Title | Phase 2 status |
| :- | :--- | :--- |
| DEC-086 | Separate records, ConversionLink | Entity not built. ConversionLink is Phase 3. TenderEngagement, TenderRound, SubProject, ChecklistTemplate built. |
| DEC-087 | Hybrid round file storage | Local upload on preparing; S3 snapshot on submit; `archive_ref` set on terminal outcome. Actual archive (zip + delete) deferred to Phase 5. |
| DEC-088 | Capabilities | `admin:checklist` and `read:money` added to `rbac.rs`. |
| DEC-089 | Phase 2 to 4 local-first exceptions | Applied throughout. |

DEC-071 withdrawn (superseded by DEC-086). DEC-067 amended (Client and Commercial tables retained; Tender entity replaced by TenderEngagement + TenderRound).

Symbol preservation (rule 29): all exported commands from 0.3.8 preserved. `read_tenders_file`, `write_tenders_file`, `upload_tenders_file`, `seed_checklist_template`, `submit_tender_round`, `unsubmit_tender_round`, `record_round_outcome`, `get_compliance_cache_status`, `refresh_compliance_cache`, `resolve_compliance_file`, `clear_compliance_cache` are additions, not replacements.

---

## 10. Dependency Inventory

No new dependencies (Rust crates or npm packages) added in this phase. `Cargo.toml` and `package.json` unchanged.

Existing dependencies in use from this phase:
- `@tauri-apps/api/core` (invoke, listen) - already present
- `@tauri-apps/plugin-dialog` (open) - already present
- `lucide-react` (icons) - already present
- `aws_sdk_s3` (already used by compliance cache, upload, submit snapshot)
- `chrono` (already used)
- `serde`, `serde_json` (already used)
- `uuid` crate - NOT used; UUIDv7 generated in TS, no Rust UUID needed

Deferred dependencies (not in this phase):
- React Email (`@react-email/components`, `@react-email/render`) - UMS-B-037, needs spike + rule 19/40 sign-off
- `pdf-extract`, `docx-rs`, `calamine` - Phase 4 pack ingestion, needs rule 19/40 sign-off

---

## 11. Rollback Contract

### Rollback from 0.4.0 to 0.3.8

Data safety: no destructive schema change. The 9 new tenders JSON files under `{org}/shared/tenders/` can be deleted after rollback without data loss; they are not read by 0.3.8.

Compliance cache directory `{org}/shared/{org_id}/compliance_cache/` is new. Safe to delete after rollback. 0.3.8 will re-fetch from S3 on next launch.

`company_profile.json` S3 key unchanged. `save_company_profile` in 0.3.8 writes the same key as 0.4.0. No data loss.

`rbac.rs` capabilities are additive. 0.3.8 will ignore `admin:checklist` and `read:money` if present in a JWT.

### Steps

1. Revert to 0.3.8 tag (`git checkout 0.3.8` on the deployment branch, or re-deploy the 0.3.8 installer).
2. `ums-app/src-tauri/target/` - delete (rule 27, rebuild).
3. `ums-app/node_modules/` - delete and `npm install` if package.json changed (it did not).
4. On each PC, optionally delete:
   - `%APPDATA%\com.ubuveil.ums-app\shared\{org}\compliance_cache\`
   - `%APPDATA%\com.ubuveil.ums-app\shared\{org}\tenders_*.json`
   - `%APPDATA%\com.ubuveil.ums-app\shared\{org}\checklist_templates.json`
   - `%APPDATA%\com.ubuveil.ums-app\shared\{org}\checklist_template_items.json`
   - `%APPDATA%\com.ubuveil.ums-app\shared\{org}\tender_files\`
   - Any file under `{org}/shared/tenders/` in the IDrive e2 bucket (optional; the data will be ignored by 0.3.8, but old files remain in S3)
5. Restart app. 0.3.8 will fetch Company Profile from S3 as before (no cache read).

### Rollback tested?

No. Test on a dev PC before merge: apply 0.4.0, verify, revert to 0.3.8, verify Company Profile still loads and Projects still work.

---

## 12. Fail-Safe Alignment

Rule 39. SIG-1 (first line), SIG-2 (line count), SIG-3 (last commit), SIG-4 (first + last line). Line counts are estimates from the delivery; verify with `wc -l` after applying. SIG-3 values are pending until commit.

### Files touched in this stage

| File | SIG-1 | SIG-2 (approx) | SIG-3 | SIG-4 (first / last) |
| :- | :--- | :--- | :--- | :--- |
| `ums-app/src-tauri/src/rbac.rs` | `// Path: ums-app/src-tauri/src/rbac.rs` | ~120 | pending commit | `// Path: ...` / `}` |
| `ums-app/src-tauri/src/tenders.rs` | `// Path: ums-app/src-tauri/src/tenders.rs` | ~800 | n/a - new file | `// Path: ...` / `}` |
| `ums-app/src-tauri/src/lib.rs` | `// Path: ums-app/src-tauri/src/lib.rs` | ~2000 | pending commit | `// Path: ...` / `}` |
| `ums-app/src/utils/uuid.ts` | `// Path: ums-app/src/utils/uuid.ts` | ~22 | n/a - new file | `// Path: ...` / `}` |
| `ums-app/src/utils/tendersApi.ts` | `// Path: ums-app/src/utils/tendersApi.ts` | ~230 | n/a - new file | `// Path: ...` / `}` |
| `ums-app/src/utils/emailTemplate.ts` | `// Path: ums-app/src/utils/emailTemplate.ts` | ~155 | pending commit | `// Path: ...` / `}` |
| `ums-app/src/components/Layout/AppShell.tsx` | `// Path: ums-app/src/components/Layout/AppShell.tsx` | ~430 | pending commit | `// Path: ...` / `}` |
| `ums-app/src/components/Company/CompanyProfile.tsx` | `// Path: ums-app/src/components/Company/CompanyProfile.tsx` | ~660 | pending commit | `// Path: ...` / `}` |
| `ums-app/src/pages/Tenders.tsx` | `// Path: ums-app/src/pages/Tenders.tsx` | ~950 | pending commit | `// Path: ...` / `}` |

### Verification commands (run after apply)

```bash
wc -l ums-app/src-tauri/src/rbac.rs \
      ums-app/src-tauri/src/tenders.rs \
      ums-app/src-tauri/src/lib.rs \
      ums-app/src/utils/uuid.ts \
      ums-app/src/utils/tendersApi.ts \
      ums-app/src/utils/emailTemplate.ts \
      ums-app/src/components/Layout/AppShell.tsx \
      ums-app/src/components/Company/CompanyProfile.tsx \
      ums-app/src/pages/Tenders.tsx
```

Update SIG-2 values with actual output. Update SIG-3 with `git log -1 --format='%h' <file>` after commit.

### Assets created / modified / consumed (rule 42)

None. No SVGs, no icons, no images. Uses existing lucide-react icons and existing CSS classes from `globals.css`. No `SXX-AYY` asset IDs assigned.

---

## Sign-off checklist

- [ ] All 9 files applied, build succeeds
- [ ] Test checklist from Turn 3 passes
- [ ] SIG-2 line counts verified with `wc -l`
- [ ] SIG-3 commit hashes recorded after commit
- [ ] CURRENT.md updated (already delivered, verify)
- [ ] DECISIONS.md updated (already delivered, verify)
- [ ] Rollback tested (apply 0.4.0, revert, verify)
- [ ] Sign-off from Shaunpetro (rule 15)

---

*Handover complete. Stage 11 Phase 2 ready for test gate.*
```

---

## File 2: DECISIONS.md additions

Append to `docs/architecture/DECISIONS.md` (do not replace the whole file):

```markdown
### DEC-086: Tender and Project are separate records, linked by conversion
**Date:** 2026-12-15
**Status:** Signed
**Supersedes:** DEC-071 (single-record pipeline flip, withdrawn)
**Amends:** DEC-067 (separate records, adds ConversionLink)

Tenders and Projects are separate pipelines with separate records and numbers. Conversion links them.

- TenderEngagement carries number_tender; Project carries number_project (both null until Phase 5).
- ConversionLink (tender_id, project_id, created_from, converted_at, converted_by, snapshot) links them bidirectionally. Phase 3.
- A tender can have 0..N projects; a project can have 0..N tenders.
- Fluid rounds (DEC-072) apply to TenderEngagement.
- No pipeline field on any record. TND and PRJ numbers retained and cross-referenced via ConversionLink.

Rationale: separate lifecycles, separate visibility needs, separate reporting. Matches the existing codebase (Projects is a live pipeline) and avoids a migration of existing Projects. Conversion is an event with a link, not a field flip.

### DEC-087: Round file storage lifecycle
**Date:** 2026-12-15
**Status:** Signed

Files follow round state:
- preparing: local disk only, no S3, no API budget.
- submitted: S3 snapshot on submit (immutable submission record), local working copy retained.
- closed awarded_to_project / awarded_to_next: snapshot retained, linkable from ConversionLink.
- closed rejected / withdrawn / expired / no_bid / superseded: `archive_ref` set to snapshot prefix. Full archive (zip + delete) deferred to Phase 5.
- Scrape option (no archive) configurable per company, deferred to Phase 5.

Rationale: hybrid keeps API budget clear while work is in progress (Tenders bucket 200/day), gives an immutable submission record, and preserves audit.

### DEC-088: Capability additions
**Date:** 2026-12-15
**Status:** Signed
**Addendum:** 2026-12-17

Added to rbac.rs:
- admin:checklist: super_admin, devops_admin, pm, pa
- read:money: super_admin, devops_admin, finance_manager, pa, pm
- write:tenders added to pm (addendum 2026-12-17; PM works tenders per DEC-070 edit row; original omitted write:tenders from pm)

Tenders permission checks use capabilities.includes(...) throughout. No role strings.

Rationale: existing capability set cannot express "pm or higher" for checklist governance or hide money from non-finance roles. DEC-070 money list is now enforceable.

### DEC-089: Phase 2 to Phase 4 local-first exceptions
**Date:** 2026-12-15
**Status:** Signed

Phase 2 to Phase 4 proceed local-first. The following Stage 10 / Tenders decisions are deferred to Phase 5 with the API, with known limitations documented in handover section 6:
- DEC-066 API source of truth
- DEC-069 server authorship and timestamps
- DEC-070 restricted visibility enforcement
- Device-clock merge
- In-memory write queue
- Local auto-expiry transitions
- CSV import with server-side preview
- Number reconciliation with server sequence

Rationale: unblocks Phase 2 without waiting for the API build. All migrations are additive because the entity shapes and activity feed shape match DEC-069.

### DEC-071: WITHDAWN
**Date withdrawn:** 2026-12-15
**Superseded by:** DEC-086

DEC-071 (single-record pipeline flip) was withdrawn at Stage 11 pre-change closure. Tender and Project remain separate records, linked by ConversionLink per DEC-086.
```

Also add a status update note to the DEC-059 entry if it exists in DECISIONS.md (DOC-032 says it is missing). Since we cannot add a decision that was never written, just note DOC-032 remains open.

---
