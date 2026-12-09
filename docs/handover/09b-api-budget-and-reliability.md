# UMS Stage 09b: API Budget & Reliability Foundation

**Stage:** 09b (Turn 1 of 2 for the API efficiency arc; 09c completes the manifest + UI polish)
**Date:** 2026-12-08
**Author:** Petro Malamule
**Git branch:** `stage/02-installer-updates`
**Supersedes:** none

## 1. Stage Metadata
- **Project:** Ubuveil Management System
- **Developer:** Petro Malamule
- **Target platform:** Windows 10/11
- **Status:** Implementation complete. Untagged — pending compile + behavior tests.

## 2. Prior Handover Reference
- **Previous:** `09a-cross-entity-linking.md`

## 3. Where the Project Started
Stage 09a delivered cross-entity linking and dashboard live widgets. Filesystem audit surfaced:
- In-memory `pending_json_writes` queue was lossy on restart
- Poller silently overwrote local unsynced edits when remote changed
- Redundant HEAD after every PUT (~30-50 calls/user/day)
- IT alerts poll fired on every app hourly with hardcoded "VSC Mining/" prefix
- No budget tracking → no graceful degradation path
- No single-instance enforcement

## 4. Where the Project Is Now
Backend has restart-safe write queue (dirty flags), merge-on-write conflict resolution (per-record `updated_at`), per-feature API budget tracker with persistence, and single-instance enforcement. Passive API budget reduced from ~40 to ~15 calls/user/day (estimated 50-60% overall).

## 5. What Was Done This Stage
- `S09b-T01`: Added `tauri-plugin-single-instance` — second launch focuses existing window
- `S09b-T02`: Dirty flag pattern — `{pipeline}.dirty` marker written by `write_*`, cleared on flush, re-queued on startup
- `S09b-T03`: Poller respects dirty flag — skips overwrite when local edits pending
- `S09b-T04`: Merge-on-write per DEC-065 — GET remote before PUT, merge by `id` + `updated_at`
- `S09b-T05`: ETag optimization — PUT response `e_tag` written to `.meta`, poller uses HEAD `e_tag` for comparison (removes redundant HEAD after flush)
- `S09b-T06`: BudgetTracker with per-bucket counters (Active 450, Tenders 200, Invoicing 200, Reserve 150), persisted to `api_budget.json`, resets at date change
- `S09b-T07`: Poll suppression at Paused/LocalOnly/Blocked levels; poll interval doubled at Slowed
- `S09b-T08`: Write-spill-to-Reserve when own bucket exhausted
- `S09b-T09`: Storage usage cached to `storage_usage.json` with 4-hour TTL
- `S09b-T10`: IT alerts interval reduced to 4 hours (from 1); hardcoded `"VSC Mining/"` prefix replaced with `org_id` from JWT; cursor persisted to `it_alerts_cursor.txt`
- `S09b-T11`: `CalendarEvent` gains `#[serde(default)] updated_at: Option<String>` for merge compatibility

## 6. Known Bugs / Deferred
- Consolidated manifest (DEC-062) deferred to 09c — saves further ~128 calls/day
- Frontend sync status indicator (DOC-046) — backend tracks state but no UI yet
- Calendar `updated_at` backfill for pre-0.3.1 events (DOC-047)
- `send_it_alert` command signature updated to accept `AppHandle` — frontend invoke call sites must not pass it (Tauri handles automatically); verify no breakage
- Error boundary (DOC-039) still missing

## 7. Current Workings
- **Branch:** `stage/02-installer-updates`
- **Version:** 0.3.1 (staged in Cargo.toml, tauri.conf.json, package.json)

## 8. Next Steps
- Stage 09c: consolidated manifest, frontend sync indicator, error boundary, tag any deferred items
- After 09c: Stage 10 (Tenders/Invoicing/Clients) on budget-safe foundation

## 9. Decision Log
Six new DECs locked: DEC-059 (retroactive), DEC-061, DEC-061a, DEC-062 (deferred), DEC-063, DEC-064, DEC-065.

## 10. Dependency Inventory
- New: `tauri-plugin-single-instance = "2"`

## 11. Rollback Contract
`git reset --hard app-v0.3.0`

## 12. Fail-Safe Alignment
| Path | First line (SIG-1) | Approx lines |
| :--- | :--- | :--- |
| `ums-app/src-tauri/Cargo.toml` | `[package]` | ~35 |
| `ums-app/src-tauri/src/lib.rs` | `// Path: ums-app/src-tauri/src/lib.rs` | ~1800 |
| `docs/architecture/DECISIONS.md` | `# Architecture Decision Log` | grows per DEC addition |
| `docs/backlog/BACKLOG.md` | `# Documentation Debt Register` | grows per DOC addition |

## 5b. Reliability v1 Toggle (0.3.1 addendum)

All behavior-changing reliability fixes in 0.3.1 are gated behind the env var `UMS_RELIABILITY_V1`:

| Fix | v0 (rollback) | v1 (default) |
| :--- | :--- | :--- |
| HTTP client timeout (auth) | No timeout (can hang) | 15s timeout + 5s connect |
| Upload queue on failure | Drain-all (drops failures) | Preserve-on-fail (retries 60s) |
| Initial sync budget abort | Uploads all files | Aborts at Paused budget |

**Rollback procedure:**
1. Add `UMS_RELIABILITY_V1=off` to `.env`
2. Restart app (tray → Quit, then relaunch)
3. Verify log line: `Reliability v1: DISABLED`

**Budget charging is always on** regardless of toggle — this is a safety fix, not a behavior change.

**Full removal of toggle:** planned for Stage 09c once v1 behavior is validated in production.