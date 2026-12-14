# Documentation Debt Register

Path: docs/backlog/BACKLOG.md
Last updated: 2026-12-14
Rule: 18

All TODOs, deferred items, and known gaps live here. Never in code comments. Each entry has ID, description, blocking-status, owner.

---

## Format

`[ID] - [description] - [blocking: yes/no] - [owner] - [date added]`

---

## Open items

### DOC-004: Handover Section 12 omissions for shared infrastructure

- **Description:** Stage 04 handover Section 12 lists only `AuthContext.tsx` and `CompanyProfile.tsx`. Missing: `AppShell.tsx` (touched per S04-T04), `AppShell.css`, and `ums-app/src/styles/globals.css` — which every component imports and which defines all `--ubv-*` tokens plus `.glass-panel`, `.modal-overlay`, `.modal-content`, `.modal-header`, `.modal-title`, `.modal-close`, `.form-group`, `.form-input`, `.action-btn`, `.outline-btn`, `.text-btn`, `.badge`, `.marker`, `.flex-between`, `.spin`. `globals.css` has been missing from every handover back to Stage 01. Stage 04's SIG-2 for `CompanyProfile.tsx` is stale (declared 180, actual ~745). Every `*Modal*.tsx` file was also missing from Section 12.
- **Blocking:** yes — any future modal, token, or theme work will repeat the bug class fixed in this pass until base stylesheet and modal files are in Section 12.
- **Owner:** Petro@ATG
- **Date added:** 2026-11-xx (Stage 04 close)

### DOC-005: Modal z-index inconsistency

- **Description:** `SyncSetupModal.tsx` uses `zIndex: 9999` on its overlay. All other modals (`AddCompanyModal`, `CompanyProfile`, `FileLuSetupModal`, `HelpModal`, `FileViewerModal`, `Tasks` modal, `Projects` modal, `Calendar` modal) use `zIndex: 99999`. Currently invisible (modals do not render concurrently), but any future stacked-modal flow (help prompt from sync setup, for example) will render below. Consolidate to a shared rule on `.modal-overlay` at a stage boundary; drop the inline override everywhere.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-11-xx (Stage 04 close)

### DOC-006: DEC-002 superseded marker pending sign-off

- **Description:** DEC-002 ("Authentication = Autentico") was never marked SUPERSEDED, though `docs/architecture/LOCAL-AUTH-STRATEGY.md` and DEC-048 both superseded its cloud-VPS aspect. Marker appended to `docs/architecture/DECISIONS.md` at Stage 05a kickoff (2026-11-13). Pending sign-off.
- **Blocking:** no — marker shipped, only sign-off remains
- **Owner:** Shaunpetro
- **Date added:** 2026-11-13

### DOC-007: Section 12 SIG-3/SIG-4 partial

- **Description:** Rule 39 requires SIG-1 through SIG-4 on every Section 12 entry. Existing handovers use SIG-1 and SIG-2 only. SIG-3 (last commit) and SIG-4 (first + last line) can be added on next touch of each file. Handovers are not usable for post-merge file-identity verification until SIG-4 is populated.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-11-13

### DOC-009: Rotate Autentico dev credentials

- **Description:** During 05a development, bootstrap token and 8 seed passwords (`users.json` seeded output) are development placeholders committed to local `.env` and passed in chat. Before deploying Autentico to non-Petro users (Stage 05b close or earlier if rollout starts), rotate: (a) `AUTENTICO_ADMIN_TOKEN`, (b) `AUTENTICO_BOOTSTRAP_TOKEN`, (c) all 8 user passwords via `autentico hash-password` + manual `UPDATE users SET password_hash=...` in SQLite, (d) regenerate RS256 keypair at `C:\ProgramData\Autentico\keys\` and update `autentico-public.pem` in UMS repo. UMS must rebuild after keypair rotation (public key is embedded via `include_str!`). Document rotation in offboarding runbook.
- **Blocking:** no for dev, **yes** for any rollout beyond Petro's PC
- **Owner:** Petro@ATG
- **Date added:** 2026-11-13

### DOC-010: Autentico code quality cleanups

- **Description:** `handlers.go` has unused `AdminToken` field on the `Handlers` struct and a `jsonUnmarshal`/`jsonUnmarshalImpl` wrapper that should be inlined. Neither breaks the build. Clean up before Autentico v0.1.0 public release. Also: UMS `lib.rs` adds a `reqwest` dependency. Verify no version conflict with the `tauri-plugin-updater` transitive reqwest before the 05a merge; align if necessary.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-11-13

### DOC-014: Multi-Org Tenancy (Pipeline — Phase 2)

- **Description:** Currently, the UI uses `user.org` as the hardcoded primary workspace. To support users belonging to multiple workspaces (e.g., VSC Mining and VSC Aggregates), implement a dynamic `activeOrg` context in React. The Rust backend and S3 paths (`ums/orgs/{org-id}/`) are already multi-tenant ready, so this is purely a UI and sync-watcher refactor. Requires a UI to map local folders to specific workspaces when switching.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** Phase 2 backlog

### DOC-017: Task Manager Phase 2 Features

- **Description:** Phase 1 (maker-checker, task modals, list/board views, project filter, cross-module nav) is live as of Stage 09a. The following remain deferred:
  - **Comments:** Thread on Task Detail modal for blocker/requirement discussion.
  - **Attachments:** Upload from Task Detail modal to S3 (`{org_id}/shared/tasks/{task_id}/`).
  - **Subtasks:** parent_id → task_id relationships.
  - **Reminders:** Background Rust loop, 24h-before-due notification.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-11-xx

### DOC-018: Autentico Client-Side Key Rotation

- **Description:** Client currently relies on embedded `autentico-public.pem` for JWT verification. If Autentico rotates keypair, client rejects valid tokens until rebuilt. Implement background check to fetch latest public key from `GET /api/v1/public-key` and store in OS keyring, falling back to embedded key only if network unreachable.
- **Blocking:** no (deferred, but necessary for long-term maintenance)
- **Owner:** Petro@ATG
- **Date added:** 2026-11-13

### DOC-021: Consistent Auto-Archive Sync

- **Description:** The 48-hour auto-archive in `read_tasks` only updates the local cache. If no user creates or edits a task after the archive fires, S3 keeps the un-archived version indefinitely. Different users may briefly see different archive states. Fix: after archiving locally, also queue the change to `pending_json_writes` so it flushes to S3 within 60 seconds.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-11-xx

### DOC-023: RBAC Explicit Capabilities

- **Description:** Role-string checks are now embedded in three modules:
  - `Tasks.tsx`: `isManagement = ['super_admin','devops_admin','pm','pa'].includes(user.role)`
  - `Projects.tsx`: `canWrite`, `canEditProject`, `canDragProject`
  - `Calendar.tsx`: `canEdit` (`created_by === user.id || ['super_admin','devops_admin','pm','pa'].includes(user.role)`)
  
  This works but breaks the "capability-driven" pattern (AuthContext returns `capabilities`). Add `read:projects`/`write:projects`, `read:tasks`/`write:tasks`, `read:calendar`/`write:calendar` to `rbac.rs`, then replace role-string checks with `user.capabilities.includes(...)`. Audit all three files together so permission drift doesn't reintroduce per-file divergence.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-07 (scope expanded 2026-12-08)

### DOC-024: Project Status Enum Mismatch

- **Description:** `PROJECTS-DESIGN.md` specified `planning | active | on_hold | completed | cancelled`. Shipped implementation uses `todo | in_progress | review | done` to match the mockup Kanban columns. Reconcile one way or the other at a stage boundary (either update the doc or the code). The `on_hold` state in particular is meaningful for paused projects and has no equivalent in the current 4-status set.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-07

### DOC-025: Calendar Design Polish Pass (Stage 09b)

- **Description:** Partial resolution in Stage 09a Turn 1: pills are now priority-tinted, carry assignee/PM avatar initials, and the legend shows priority levels + project + dept colors. Remaining for Stage 09b:
  - Custom event rendering with full attendee avatars (not just initial) and duration visualization
  - Custom toolbar with brand typography (replacing FC's default button styles)
  - Meeting card hover previews (link, attendees, time)
  - Day/week grid polish: colored day headers, quarter-hour subtle gridlines, current-time indicator
  - Empty state illustration for days with no meetings
  - **All-day rollup for dense days** — 5+ all-day items currently push the time grid down; replace with a "3 tasks · 2 deadlines" rollup pill + custom popover
  - **Hide weekends** — Sat/Sun columns waste horizontal space for this org; make configurable
  - **Three-tier due-date coloring** — overdue (red) / due-this-week (amber) / later (neutral); currently binary today-vs-not-today
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-07 (updated 2026-12-08)

### DOC-026: Calendar Send Invite Email Action

- **Description:** Once a calendar event has attendees, provide a "Send Invite" button that opens the Mail composer (Resend) with event details, meeting link, and attendee list pre-filled. Uses `email_template` from `company_profile.json` for branding. Depends on Stage 09b mail composer UI existing.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-07

### DOC-027: Sticky project filter + back nav across modules

- **Description:** When arriving at Tasks via Project → View All, the `filterProjectId` is applied but not persisted. Navigating away and back loses it. Similarly, after Calendar → Task → close modal, no back-arrow or breadcrumb shows the user where they came from. Fix: encode project filter as URL param (`/tasks?project=prj-…`) so refresh/back-nav preserves it; add a small "← Back to Calendar" hint when `openTaskId` was reached cross-module (track in sessionStorage).
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-08

### DOC-028: Read-only event modal explanation

- **Description:** When a user clicks an event they cannot edit (not `created_by`, not management), the Calendar modal opens with all fields disabled but no explanation. Add a line under the title: "Only the creator or a manager can edit this event." Same pattern should be audited for the Tasks modal (currently `canUpdateStatus` silently hides Save for non-editors).
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-08

### DOC-029: Priority color semantics (cross-module)

- **Description:** `low` priority currently uses `success` (green) across Tasks list/board, Projects card, and Calendar pills. Green reads "good/complete", but low-priority is neutral, not positive. Also confusing when a low-priority task appears next to a "Done" badge (both green). Replace low → neutral (`var(--ubv-text-muted)` or a dedicated `--ubv-priority-low` token), keep medium → warning, high → danger. Audit all four surfaces in one pass.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-08

### DOC-030: Redundant refetch on any pipeline-updated event

- **Description:** Calendar.tsx listens for `calendar`/`tasks`/`projects` and calls full `fetchData(false)` on any of them. When the hourly poller fires all three in sequence, that's 3 sequential full refetches (each invokes 3-4 Tauri commands). Not broken (poller is hourly) but wasteful. Fix: debounce or use a single "any pipeline changed" event, or track which pipeline fired and refetch only that slice.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-08

### DOC-031: Unsaved-edit guard on cross-module navigation

- **Description:** In Projects modal, clicking "View All Tasks" or "View Project" while the project has unsaved edits closes the modal silently and discards the changes. Same in Tasks modal: "View Project" with unsaved task edits discards. Fix: compare `editProject !== selectedProject` (or `editTask !== selectedTask`); if dirty, `window.confirm('Discard unsaved changes?')` before navigating.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-08

### DOC-032: DEC-059 (Live Pipeline Pattern) missing from DECISIONS.md

- **Description:** Stage 08 handover references "DEC-059 (Live Pipeline Pattern)" as an existing locked decision. `docs/architecture/DECISIONS.md` has DEC-058 then jumps to DEC-060 — DEC-059 is absent. (DEC-029 is also absent; unclear if intentional gap.) Either the decision needs to be written into the log with retroactive sign-off, or the Stage 08 handover reference should be corrected. Until resolved, DECISIONS.md is not the source of truth for this pattern.
- **Blocking:** yes — Stage 09a and all future pipeline work are following a pattern that isn't actually locked
- **Owner:** Shaunpetro (author) + Petro@ATG (edit)
- **Date added:** 2026-12-08

---

## Resolved items

### DOC-019: Task Manager Real-Time Refresh — resolved Stage 09a

- **Description (original):** Task Manager wouldn't show tasks created by another user until manual refresh. Fix: lightweight background poll OR Tauri event listener.
- **Resolution:** Hourly Rust poller now emits `pipeline-updated` events for `tasks`, `projects`, and `calendar`. Tasks.tsx, Projects.tsx, Calendar.tsx, and (as of Stage 09a) Dashboard.tsx all listen and refetch. Hourly cadence chosen over the 5-minute alternative to respect FileLu free-tier request limits (DEC-047/DEC-050). If finer granularity is needed later, that's a separate tuning decision.
- **Resolved:** 2026-12-08 (Stage 09a)
- **Owner:** Petro@ATG

### DOC-020: Cached Empty Templates for Missing Pipelines — resolved Stage 08

- **Description (original):** When S3 returns `NoSuchKey` for `tasks.json` or `events.json`, `read_tasks` / `read_calendar` didn't persist the empty template to local disk. Every subsequent read made another S3 GET.
- **Resolution:** Stage 08 S08-T03: `read_tasks`/`read_calendar` now cache empty templates on `NoSuchKey`, eliminating duplicate GETs. Stage 09a confirms behavior extends correctly to `read_projects` (added in S08-T01, inherits the same branch).
- **Resolved:** 2026-12-07 (Stage 08 S08-T03)
- **Owner:** Petro@ATG

### DOC-045: Consolidated `.meta` manifest (DEC-062)

- **Description:** Currently 3 HEADs per hour per running app (tasks, calendar, projects). Consolidate into single `{org}/.meta` JSON file with per-pipeline etags. Saves ~128 calls/day org-wide with 8 users.
- **Blocking:** no — current per-file `.meta` works fine; this is further optimization
- **Owner:** Petro@ATG
- **Scope:** Stage 09c
- **Date added:** 2026-12-08

### DOC-046: Frontend sync status indicator

- **Description:** Backend emits `sync-status` events (pending/flushing/success/error) and budget-level state is queryable. Frontend needs a small header indicator: amber dot at >85% on any bucket, "Offline until midnight — N changes queued" at 100%, "Synced Xm ago" always.
- **Blocking:** no — backend still works without it, but users won't see degradation
- **Owner:** Petro@ATG
- **Scope:** Stage 09c
- **Date added:** 2026-12-08

### DOC-047: Calendar events lack `updated_at`

- **Description:** Merge-on-write relies on `updated_at` for conflict resolution. `CalendarEvent` now has `#[serde(default)] updated_at: Option<String>` in the struct — new events will set it. Old events (pre-0.3.1) will have `None`. Merge falls back to last-write-wins for those. Migration: on next read, backfill `updated_at = start_time` for any event missing it.
- **Blocking:** no — merge still works, degrades to LWW for old records
- **Owner:** Petro@ATG
- **Scope:** Stage 09c
- **Date added:** 2026-12-08

### DOC-052: Systematic retry/backoff strategy missing

- **Description:** No exponential backoff anywhere. JSON flush retries at fixed 60s regardless of failure count. Sustained outage = 1 failed attempt/60s per item indefinitely. Design: per-pipeline failure counter, backoff 2min→5min→15min→60min, reset on success.
- **Blocking:** no
- **Scope:** Stage 09c
- **Date added:** 2026-12-08

### DOC-053: No user-visible sync/offline indicator

- **Description:** `sync-status` event fires but no UI surface consumes it persistently. Users can't tell if online, retrying, or offline. Need header pill: "Synced 2m ago" / "Offline — retrying in 30s" / "3 changes pending".
- **Blocking:** no
- **Scope:** Stage 09c
- **Date added:** 2026-12-08

### DOC-054: HTTP timeout via env toggle (0.3.1 partial fix)

- **Description:** Autentico auth calls now use `build_http_client()` with 15s timeout + 5s connect timeout (gated by `UMS_RELIABILITY_V1`). If toggle causes issues on slow LANs, set `UMS_RELIABILITY_V1=off`. Fully remove toggle after 09c validates stability.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Scope:** 0.3.1 (toggled) → remove toggle in 09c
- **Date added:** 2026-12-08

### DOC-055: Upload queue drops items on transient failure — FIXED (toggled)

- **Description:** v1 of `flush_upload_queue` preserves uploads on failure (retries next 60s cycle). Rolled back by `UMS_RELIABILITY_V1=off`. Retry-forever risk logged as DOC-052 for proper backoff implementation.
- **Blocking:** no — fixed in 0.3.1
- **Scope:** 0.3.1
- **Resolved:** 2026-12-08

### DOC-056: `perform_initial_sync` can take 30+ min on slow network

- **Description:** Now aborts at Paused budget level via v1 toggle. Still uploads every file on every login (no ETag skip). Full fix requires local sync-state manifest — see DOC-049.
- **Blocking:** no — partial fix in 0.3.1, full fix in 09c
- **Scope:** 09c (combined with DOC-049)
- **Date added:** 2026-12-08

### DOC-057: No circuit breaker for Autentico validate retries

- **Description:** If AuthContext polls validate periodically and calls hang, concurrent hanging calls may stack. HTTP timeout (via `build_http_client`) caps individual call duration but doesn't prevent stacking. Needs: single-flight enforcement + 3-strike circuit breaker.
- **Blocking:** no — mitigated by HTTP timeout
- **Scope:** Stage 09c
- **Date added:** 2026-12-08

### DOC-058: AUTENTICO_ADMIN_TOKEN not loaded from root .env

- **Description:** `dotenvy` only checked `../.env` (ums-app/.env) and `.env` (ums-app/src-tauri/.env), never `../../.env` (project root). When run from `src-tauri/` via `cargo tauri dev`, the admin token arrived empty → `X-Autentico-Admin-Token:` header was blank → Autentico returned 401 on `/api/v1/admin/users` → roster never loaded → assignee/attendee/PM dropdowns empty. Users saw misleading "Failed to fetch users: 401 Unauthorized" toast.
- **Fix:** Added `../../.env` to dotenv lookup chain in `get_s3_client()` and `get_autentico_url()`. Added startup log confirming token status. Improved 401 error message to distinguish missing vs. rejected token.
- **Blocking:** yes — roster-dependent features unusable without manual .env copy to `ums-app/`
- **Owner:** Petro@ATG
- **Scope:** 0.3.1
- **Resolved:** 2026-12-09

### DOC-061: Migrate from FileLu to IDrive e2 for S3 storage — RESOLVED

- **Description:** FileLu free tier was 1 GB (not 100 GB as originally assumed). Current usage at 521 MB → 99% full → uploads failing with `StorageLimitExceeded`. 
- **Resolution:** Migrated to IDrive e2 (10 GB free tier). Updated `FileLuSetupModal` to accept the new endpoint. Added `get_storage_quota` backend command to dynamically read the quota from `.env` (`UMS_STORAGE_QUOTA_GB=10`) instead of hardcoding 100 GB in `AppShell.tsx`.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Resolved:** 2026-12-09 (Stage 09b)

### DOC-062: Rotate and remove credentials

- **Description:** All storage, signing and admin credentials must be rotated, removed from tracked files and history, and no longer built into the installer. Locations are held by the owner.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-063: Deleted records come back after sync

- **Description:** merge_records adds the remote copy of a locally deleted record. Affects every pipeline using the merge. See PROJECTS-UNIFIED.md Phase 1.
- **Update 2026-12-14:** Fixed for projects in 0.3.8 (soft delete), pending Windows test. Tasks and calendar not changed.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-064: Project dedup destroys distinct records

- **Description:** dedup_projects_json keeps one record per name and client, and reorders the list on every read. Remove all four calls.
- **Update 2026-12-14:** Fixed in 0.3.8, pending Windows test.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-065: Flush can overwrite newer data

- **Description:** A failed GET still leads to PUT; an edit made during a flush can be overwritten and lose its dirty flag; concurrent PUTs are last-writer-wins.
- **Update 2026-12-14:** Failed GET and edit-during-flush fixed in 0.3.8. Concurrent PUTs remain.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-066: Token is not refreshed while valid

- **Description:** AuthContext only calls autentico_refresh when no cached user exists, so sessions end after 30 days and need the office network.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-067: No automated tests

- **Description:** No Rust or TypeScript tests found, and CI runs only the TypeScript check before release.
- **Update 2026-12-14:** 5 merge tests added in 0.3.8. Flush and UI have no committed tests.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-068: Recover records removed by dedup

- **Description:** Back up cloud and local projects.json on every PC and compare with the imported CSV files before the hotfix ships.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-069: Restricted visibility would leak through tasks and calendar

- **Description:** Tasks and calendar files are readable by everyone. Restricted records cannot be offered until these move behind the API.
- **Blocking:** yes
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-070: Autentico must push users and revocations to the API

- **Description:** Needed by the proposed DEC-066. Requires a change in the Autentico repository.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14

### DOC-071: Decision log and references are inconsistent

- **Description:** Most headings from DEC-001 to DEC-048, plus DEC-061 and 061a, appear more than once. PROJECTS-DESIGN.md (DOC-024) is not in docs/architecture. project.sop.json says stage 06.
- **Blocking:** no
- **Owner:** Petro@ATG
- **Date added:** 2026-12-14
