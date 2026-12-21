# Architecture Decision Log

Path: docs/architecture/DECISIONS.md
Last updated: 2026-11-05

Each entry records a locked decision. Locked decisions require Pre-Change Discussion (rule 15) and Shaunpetro sign-off to alter. Entries are append-only; superseded decisions are marked SUPERSEDED with a reference to the newer decision.

---

## DEC-001: Primary storage = Gozunga
*(Content preserved - see git history for full text)*

## DEC-002: Authentication = Autentico
*(Content preserved - see git history for full text)*

## DEC-003: Email provider = Resend
*(Content preserved - see git history for full text)*

## DEC-004: Desktop notifications = Tauri plugin
*(Content preserved - see git history for full text)*

## DEC-005: File sync = rclone bisync
*(Content preserved - see git history for full text)*

## DEC-006: Collaborative editor = Diwan
*(Content preserved - see git history for full text)*

## DEC-007: Offline co-editing = Phase 4
*(Content preserved - see git history for full text)*

## DEC-008: Revocation = short-lived tokens + revocation list
*(Content preserved - see git history for full text)*

## DEC-009: Selective sync = exclude filters + pre-signed fetch
*(Content preserved - see git history for full text)*

## DEC-010: Device security = encrypted cache + device registry + soft wipe
*(Content preserved - see git history for full text)*

## DEC-011: Code signing = unsigned Phase 1, MSIX Store later
*(Content preserved - see git history for full text)*

## DEC-012: POPIA = retention.json + audit logs sufficient Phase 1
*(Content preserved - see git history for full text)*

## DEC-013: Windows-only Phase 1
*(Content preserved - see git history for full text)*

## DEC-014: Tenant model = single bucket, prefix-isolated
*(Content preserved - see git history for full text)*

## DEC-015: Capability tokens carry org, dept, and UI capabilities
*(Content preserved - see git history for full text)*

## DEC-016: Dashboard = tab-isolated pipelines
*(Content preserved - see git history for full text)*

## DEC-017: Audit trail = sidecar JSON on every write
*(Content preserved - see git history for full text)*

## DEC-018: Version restore = super-user only, logged as new version
*(Content preserved - see git history for full text)*

## DEC-019: Schema evolution = schema_version + migrate-on-read
*(Content preserved - see git history for full text)*

## DEC-020: Backup = versioning + independent nightly snapshot
*(Content preserved - see git history for full text)*

## DEC-021: Shortcut repair = in binary, Task Scheduler trigger
*(Content preserved - see git history for full text)*

## DEC-022: Update = Tauri updater, sign-after-Authenticode
*(Content preserved - see git history for full text)*

## DEC-023: Git model = main protected, squash merges, stage branches
*(Content preserved - see git history for full text)*

## DEC-024: Two doc sets
*(Content preserved - see git history for full text)*

## DEC-025: Handover = 12 fixed sections
*(Content preserved - see git history for full text)*

## DEC-026: Fail-safe alignment = 4-signature verification
*(Content preserved - see git history for full text)*

## DEC-027: Assets = source-first SVG
*(Content preserved - see git history for full text)*

## DEC-028: Placeholder keys in chat, real keys in DEV-GUIDE
*(Content preserved - see git history for full text)*

## DEC-030: Primary storage = FileLu S5 (100 GB, S3-compatible)
*(Content preserved - see git history for full text)*

## DEC-031: Routing = React Router DOM
*(Content preserved - see git history for full text)*

## DEC-032: Icons = Lucide React
*(Content preserved - see git history for full text)*

## DEC-033: Styling = Vanilla CSS + Custom Properties
*(Content preserved - see git history for full text)*

## DEC-034: Global Upload Context
*(Content preserved - see git history for full text)*

## DEC-035: Async Background Uploads
*(Content preserved - see git history for full text)*

## DEC-036: Native Downloads
*(Content preserved - see git history for full text)*

## DEC-037: Dynamic File Icons
*(Content preserved - see git history for full text)*

## DEC-038: Installer format = NSIS
*(Content preserved - see git history for full text)*

## DEC-039: Updater = Tauri plugin, GitHub Releases endpoint
*(Content preserved - see git history for full text)*

## DEC-040: Release pipeline = GitHub Actions
*(Content preserved - see git history for full text)*

## DEC-041: Runtime secret delivery = OS keyring
*(Content preserved - see git history for full text)*

## DEC-042: Version heartbeat deferred to Autentico
*(Content preserved - see git history for full text)*

## DEC-043: Multi-user sync config lifecycle
*(Content preserved - see git history for full text)*

---

## DEC-044: Hybrid "Ping IT" Support System

**Decision:** IT support pings write a JSON payload to `ums/orgs/{org-id}/it_alerts/` in S3, and trigger a stubbed email notification via Resend. 
**Reason:** Provides immediate in-app context (S3) while preparing for an asynchronous email fallback (Resend) without requiring third-party chat apps on the user's PC. Uses existing infrastructure.

**Locked:** yes
**Date:** 2026-11-03

---

## DEC-045: System Tray & Background Sync

**Decision:** The app minimizes to the Windows System Tray on window close instead of terminating. The `notify` file watcher remains active in the background. Auto-start on boot is enabled.
**Reason:** To function as a backup and sync tool, the app must run continuously. Closing the window should not stop the sync engine. Tray icon provides a way to manually quit.

**Locked:** yes
**Date:** 2026-11-03

---

## DEC-046: Windows Installer Identity

**Decision:** `productName` is "Ubuveil Management System", `mainBinaryName` is "ums-app", and Publisher is "ATG (Pty) Ltd".
**Reason:** Decouples the user-facing display name (Start Menu, Windows Settings) from the underlying file paths and binary name. This allows existing installations to update seamlessly without changing the folder structure or breaking uninstallers.

**Locked:** yes
**Date:** 2026-11-03

---

## DEC-047: FileLu API Polling Limits

**Decision:** Storage usage polling is set to 1 hour (3,600,000ms). 
**Reason:** FileLu's free tier has a hard limit of 1,000 requests per day. Polling every 30 seconds (2,880 requests/day) caused immediate API lockouts. 1 hour allows 24 requests/day, leaving ample headroom for file uploads and downloads across multiple users.

**Locked:** yes
**Date:** 2026-11-04

---

## DEC-048: Local On-Premise Auth & Staged Revocation

**Decision:** Autentico will be hosted locally on a LAN machine (Windows/Raspberry Pi) to avoid cloud hosting costs and Oracle capacity issues. Authentication uses 30-day JWTs to allow offline work. Offboarding uses a 3-phase staged revocation protocol (Active -> Upload-Only -> Frozen).
**Reason:** Eliminates the need for a public-facing server and domain while ensuring company files are not downloaded by suspended users, though their last 48 hours of work is preserved to the cloud.

**Locked:** yes
**Date:** 2026-11-05

# Architecture Decision Log

Path: docs/architecture/DECISIONS.md
Last updated: 2026-11-05

Each entry records a locked decision. Locked decisions require Pre-Change Discussion (rule 15) and Shaunpetro sign-off to alter. Entries are append-only; superseded decisions are marked SUPERSEDED with a reference to the newer decision.

---

## DEC-001: Primary storage = Gozunga
*(Content preserved - see git history for full text)*

## DEC-002: Authentication = Autentico
*(Content preserved - see git history for full text)*

## DEC-003: Email provider = Resend
*(Content preserved - see git history for full text)*

## DEC-004: Desktop notifications = Tauri plugin
*(Content preserved - see git history for full text)*

## DEC-005: File sync = rclone bisync
*(Content preserved - see git history for full text)*

## DEC-006: Collaborative editor = Diwan
*(Content preserved - see git history for full text)*

## DEC-007: Offline co-editing = Phase 4
*(Content preserved - see git history for full text)*

## DEC-008: Revocation = short-lived tokens + revocation list
*(Content preserved - see git history for full text)*

## DEC-009: Selective sync = exclude filters + pre-signed fetch
*(Content preserved - see git history for full text)*

## DEC-010: Device security = encrypted cache + device registry + soft wipe
*(Content preserved - see git history for full text)*

## DEC-011: Code signing = unsigned Phase 1, MSIX Store later
*(Content preserved - see git history for full text)*

## DEC-012: POPIA = retention.json + audit logs sufficient Phase 1
*(Content preserved - see git history for full text)*

## DEC-013: Windows-only Phase 1
*(Content preserved - see git history for full text)*

## DEC-014: Tenant model = single bucket, prefix-isolated
*(Content preserved - see git history for full text)*

## DEC-015: Capability tokens carry org, dept, and UI capabilities
*(Content preserved - see git history for full text)*

## DEC-016: Dashboard = tab-isolated pipelines
*(Content preserved - see git history for full text)*

## DEC-017: Audit trail = sidecar JSON on every write
*(Content preserved - see git history for full text)*

## DEC-018: Version restore = super-user only, logged as new version
*(Content preserved - see git history for full text)*

## DEC-019: Schema evolution = schema_version + migrate-on-read
*(Content preserved - see git history for full text)*

## DEC-020: Backup = versioning + independent nightly snapshot
*(Content preserved - see git history for full text)*

## DEC-021: Shortcut repair = in binary, Task Scheduler trigger
*(Content preserved - see git history for full text)*

## DEC-022: Update = Tauri updater, sign-after-Authenticode
*(Content preserved - see git history for full text)*

## DEC-023: Git model = main protected, squash merges, stage branches
*(Content preserved - see git history for full text)*

## DEC-024: Two doc sets
*(Content preserved - see git history for full text)*

## DEC-025: Handover = 12 fixed sections
*(Content preserved - see git history for full text)*

## DEC-026: Fail-safe alignment = 4-signature verification
*(Content preserved - see git history for full text)*

## DEC-027: Assets = source-first SVG
*(Content preserved - see git history for full text)*

## DEC-028: Placeholder keys in chat, real keys in DEV-GUIDE
*(Content preserved - see git history for full text)*

## DEC-030: Primary storage = FileLu S5 (100 GB, S3-compatible)
*(Content preserved - see git history for full text)*

## DEC-031: Routing = React Router DOM
*(Content preserved - see git history for full text)*

## DEC-032: Icons = Lucide React
*(Content preserved - see git history for full text)*

## DEC-033: Styling = Vanilla CSS + Custom Properties
*(Content preserved - see git history for full text)*

## DEC-034: Global Upload Context
*(Content preserved - see git history for full text)*

## DEC-035: Async Background Uploads
*(Content preserved - see git history for full text)*

## DEC-036: Native Downloads
*(Content preserved - see git history for full text)*

## DEC-037: Dynamic File Icons
*(Content preserved - see git history for full text)*

## DEC-038: Installer format = NSIS
*(Content preserved - see git history for full text)*

## DEC-039: Updater = Tauri plugin, GitHub Releases endpoint
*(Content preserved - see git history for full text)*

## DEC-040: Release pipeline = GitHub Actions
*(Content preserved - see git history for full text)*

## DEC-041: Runtime secret delivery = OS keyring
*(Content preserved - see git history for full text)*

## DEC-042: Version heartbeat deferred to Autentico
*(Content preserved - see git history for full text)*

## DEC-043: Multi-user sync config lifecycle
*(Content preserved - see git history for full text)*

## DEC-044: Hybrid "Ping IT" Support System
*(Content preserved - see git history for full text)*

## DEC-045: System Tray & Background Sync
*(Content preserved - see git history for full text)*

## DEC-046: Windows Installer Identity
*(Content preserved - see git history for full text)*

## DEC-047: FileLu API Polling Limits
*(Content preserved - see git history for full text)*

## DEC-048: Local On-Premise Auth & Staged Revocation
*(Content preserved - see git history for full text)*

---

## DEC-049: File Viewer & Metadata Cache

**Decision:** File previews and native file openings (Word, Excel, etc.) prioritize a local metadata cache (`%APPDATA%/com.petro-malamule.ums-app/file_cache/`) over Cloud API calls. Cache validity is strictly determined by matching the `last_modified` timestamp from S3, with a 500 MB LRU eviction limit.
**Reason:** To eliminate unnecessary FileLu API calls when users view files that have already been downloaded. Strict timestamp matching ensures users always see the latest version without relying on arbitrary TTLs.

**Locked:** yes
**Date:** 2026-11-05

---

## DEC-050: FileLu API Rate Limit Mitigation

**Decision:** 
1. Storage usage polling is set to 1 hour.
2. IT Alert polling is set to 1 hour.
3. If the Cloud `list_files` fails due to API limits, the UI falls back to reading the local sync directory (`list_local_files`).
4. Error messages are mapped from raw AWS XML to human-readable strings (e.g., "Daily API limit exceeded").
**Reason:** FileLu's free tier limits requests to 1000/day. 1-hour polling leaves ample headroom for actual file operations, while the local fallback ensures the app remains usable even when the API quota is exhausted.

**Locked:** yes
**Date:** 2026-11-05

---

## DEC-051: Local-First Native Opening

**Decision:** The `open_file_natively` Rust command checks the local sync folder, then the metadata cache, and only hits the S3 API as a last resort.
**Reason:** Opening a file in Microsoft Word should not consume API quota or fail if the user is offline. This ensures local files open instantly.

**Locked:** yes
**Date:** 2026-11-05

---

## DEC-052: Persistent UI State

**Decision:** User preferences for View Mode (Grid/List), Sort Mode (Name/Date), and last visited Route are saved to `localStorage`.
**Reason:** Prevents user frustration from reconfiguring the view every time the app restarts.

**Locked:** yes
**Date:** 2026-11-06

---

## DEC-053: Public GitHub Repository

**Decision:** The `shaunpetro/ums` repository is public.
**Reason:** Private repos on GitHub Free are billed for CI minutes after 2,000 minutes/month, which caused workflow failures. Public repos get unlimited free minutes. No secrets are committed (`.env` and `docs/dev/` are gitignored).

**Locked:** yes
**Date:** 2026-11-06

# Architecture Decision Log

Path: docs/architecture/DECISIONS.md
Last updated: 2026-11-11

*(Previous DEC-001 to DEC-053 preserved in git history)*

---

## DEC-054: Company > Users Hierarchy

**Decision:** The Company (Tenant) is the root container. Users exist within the Company. 
**Reason:** Company-level compliance, branding, and financial settings dictate the user experience. Users cannot exist outside a company context.

**Locked:** yes
**Date:** 2026-11-11

---

## DEC-055: VSC Mining Role-Based Access Control (RBAC) Matrix

**Decision:** 
- **Shadrack (CEO):** Super Admin (RW all).
- **Petro (DevOps):** Super Admin (RW all).
- **Palesa (PA):** RW Executive, RW Finance (Invoicing), RW Tenders.
- **Hector (PM):** Read (R) all departments, RW Management.
- **Edward (Tech):** RW Management, R DevOps.
- **Marshall (Finance):** RW Finance, RW Management, RW Executive (Assists CEO).
- **Angela (Accountant):** RW Finance.
- **Thapelo (HR):** RW HR.
- **Company Profile Access:** Hector, Petro, Marshall can edit. All others can read.

**Reason:** Reflects the operational reality of a small, high-trust family business while protecting sensitive HR/Finance data.

**Locked:** yes
**Date:** 2026-11-11

---

## DEC-056: Email Template & Sending Strategy

**Decision:** Company email templates (HTML Header/Footer) are stored in the Company Profile JSON (`ums/orgs/{org-id}/company_profile.json`). Emails are composed in the frontend UI and dispatched via the Rust backend to Resend.
**Reason:** Allows the company to maintain marketing-style branding without hardcoding HTML in the binary.

**Locked:** yes
**Date:** 2026-11-11

---

## DEC-002 (marker): SUPERSEDED

**Superseded by:** DEC-048 (Local On-Premise Auth & Staged Revocation) and `docs/architecture/LOCAL-AUTH-STRATEGY.md`.

**Reason:** The original DEC-002 assumed a cloud-VPS Autentico deployment. DEC-048 and LOCAL-AUTH-STRATEGY.md replaced that with LAN-hosted Autentico to eliminate cloud costs and Oracle capacity issues. The authentication provider decision (Autentico) is unchanged; only the deployment topology was superseded.

**Locked:** yes
**Date:** 2026-11-13
**Signed off by:** Shaunpetro (pending)

---

## DEC-058: Offline-Trust Auth Strategy and Accepted Risks

**Decision:**

Existing user sessions remain valid offline for the full JWT TTL (30 days) without requiring server validation on boot. Server `validate` is advisory: its success updates `sync_mode` and reports suspension/revocation status, but its failure (Autentico unreachable) does not force logout. Only new logins and expired-token users require Autentico reachable.

RS256 signature verification against a client-pinned public key is required on every local JWT check in Stage 05a (pulled forward from original 05c scope). Forged tokens are rejected at boot. This closes loophole L2 (JWT payload tampering for capability escalation).

Suspension and revocation (Stage 05b) use quarantine uploads: files with `mtime >= suspended_at` upload to `{org}/suspended_uploads/{user}/{date}/` for admin review. Files with `mtime < suspended_at` upload to the user's normal S3 path. Downloads during the blind window (post-suspension, pre-detection) are logged to audit.

Deployment to non-developer users occurs after Stage 05b. Stage 05c is hardening backlog, not blocking.

**Accepted, documented risks of the cooperative security model:**

1. **L1 - `sync_mode` tampering:** mitigated by holding `sync_mode` in Rust process memory, never on disk. Residual risk (binary patching) accepted.
2. **L3 - clock manipulation:** partial mitigation via `server_time` in validate responses, cached as `last_successful_validate_at`. If `now_local - last_successful_validate_at > 30 days`, boot refuses login. Full mitigation requires server-authoritative enforcement (not implemented). Accepted.
3. **L5 - shared S3 credentials:** all users have identical FileLu access. Prefix isolation is convention, not IAM. A suspended user with cached creds can upload directly to any S3 path for up to their JWT TTL. Mitigated operationally by revoking FileLu credentials on termination (manual step in offboarding runbook). Accepted for the 8-user trusted environment.
4. **L6 - suspension learned via validate only:** a suspended user may work up to 6 hours after suspension without learning status (6-hour validate cadence). Accepted.
5. **L8 - file mtime forgeable:** quarantine sorting is cooperative. A user can backdate post-suspension files. Accepted.

**Rejected alternative:** enforcing server-authoritative validation on every boot was rejected because it reintroduces the "must be on LAN every launch" constraint this strategy specifically avoids.

**Related mitigations folded into this decision:**
- Banking details visible only to `admin:finance` holders (loophole L9). Company Profile banking section is hidden entirely for users without this capability.
- Admin CLI requires bootstrap token (loophole L7). `autentico seed` and `autentico user` refuse to run without `--bootstrap-token` matching `AUTENTICO_BOOTSTRAP_TOKEN`.
- API version header (`X-Autentico-API-Version: 1`) prevents silent breakage when Autentico evolves (loophole L4).

**Locked:** yes
**Date:** 2026-11-13
**Signed off by:** Shaunpetro (accepted 2026-11-13)


**DEC-057 clarifications (appended 2026-11-13):**

- Banking details within Company Profile are visible only to users with `admin:finance`. Users with only `admin:profile` can edit identity, compliance, and email templates but cannot see or edit banking. This is enforced in `CompanyProfile.tsx` by gating the banking section on `admin:finance`. No new `read:banking` capability is introduced; `admin:finance` alone gates both view and edit of banking.
- Per DEC-058, this gating is part of loophole L9 mitigation (bank account details are sensitive financial data; read visibility should not be granted implicitly to all profile viewers).

## DEC-060: UI-Based User Management & Provisioning

**Decision:**
User management will be moved from the CLI into the Company Settings UI.
- **New Capability:** `admin:users` is introduced.
- **Who has it:** `super_admin` (Shadrack), `devops_admin` (Petro), `pm` (Hector), and `finance_manager` (Marshall).
- **Functionality:** Users with `admin:users` can view the team roster, create new users, assign roles, and suspend/revoke users directly from the UMS UI.
- **Future Provisioning:** For Phase 1, adding a user will generate a temporary password (or direct database insert). Phase 2 will transition to email invites, allowing the user to set their own password on first login.

**Reason:** To remove the bottleneck of developer-only user provisioning. Management needs the ability to onboard staff independently of DevOps.

**Locked:** yes
**Date:** 2026-11-30
**Signed off by:** Shaunpetro (Approved)

## DEC-061: Per-Feature API Budget Allocation and Graceful Degradation (final)

**Decision:** UMS allocates the FileLu free-tier daily quota (1,000 calls/day, org-wide) across four buckets with per-bucket thresholds, spill rules, and a non-negotiable reserve:

| Bucket | Allocation | Daily calls | Contents |
| :--- | :--- | :--- | :--- |
| Active | 45% | 450 | Tasks, Projects, Calendar, Dashboard, storage usage poll, IT alerts poll, file operations for those pipelines |
| Tenders | 20% | 200 | Tenders pipeline + tender file uploads/downloads |
| Invoicing | 20% | 200 | Invoicing pipeline + invoice file uploads/downloads + Resend API calls (tracked in parallel counter, see DOC-042) |
| Reserve | 15% | 150 | Write-flush overflow, emergency user override, merge-recovery |

**Per-bucket thresholds and behavior:**

| Level | Polls | User reads | User refresh | Writes |
| :--- | :--- | :--- | :--- | :--- |
| 0-70% | Normal | Cloud | Cloud | Own bucket |
| 70-85% | Slowed (2h) | Cloud | Cloud | Own bucket |
| 85-95% | Paused | Cloud | Cloud | Own bucket, then spill |
| 95-100% | Off | Local only | Reserve only | Spill (capped) |
| 100%+ | Off | Local only | Blocked | Queue for tomorrow |

**Spill rules:**
- A bucket may spill into Reserve only when its own allocation is fully exhausted.
- A single bucket may consume at most **40% of Reserve (60 calls)** per day before its writes are queued for tomorrow.
- Reserve never allocates to polls, background reads, or any non-user-initiated action.
- When Reserve is exhausted, all new writes queue to `pending_json_writes` (persisted) and flush at 23:55 if capacity recovers, or at 00:00 next day.

**Priority order within any bucket:** background polls → optional polls (storage, IT alerts) → user refresh → user navigation reads → writes. Writes are the last thing cut.

**Auto-flush at 23:55 SAST:** Any queued writes flush using whatever reserve remains, ensuring the queue does not carry across the day boundary.

**Prerequisites (verified from code audit 2026-12-08 — must ship before DEC-061 activates):**

1. **P1 fix — dirty flag persistence.** `write_tasks`/`write_projects`/`write_calendar` must write a `{pipeline}.dirty` flag file. `flush_pending_json` clears on success. Startup reads flag and re-queues. Poller MUST skip overwrite when dirty flag is present (currently silently overwrites — see DOC-046). ~60 LOC Rust.
2. **P3 fix — single-instance.** Add `tauri-plugin-single-instance`. Two windows currently share the same local files with independent state → corruption and double-spend.
3. **Budget counter persistence.** `api_budget.json` on disk, loaded on startup, reset at 00:00 SAST when `date != today`. Process-memory Atomic counters alone would allow restart bypass.

**Pre-optimization requirements (ship first or together — reduce baseline before adding guard):**

- **O1 — ETag instead of last_modified for `.meta`.** `put_object` response includes `e_tag`; use it instead of doing a redundant HEAD afterward. Saves ~3 calls per flush cycle (~30-50 calls/user/day).
- **O2 — IT alerts poll consolidation.** Fold into the pipeline poller (or into the consolidated manifest per DEC-062). Removes 64 calls/day org-wide. Also fix hardcoded `"VSC Mining/"` prefix (org-scoping bug).
- **O3 — Storage usage cache.** Serve from `%APPDATA%/.../storage_usage.json` (TTL 4h). Never poll if cache fresh. Never poll from background.

**Allocation tuning:** Percentages are subject to revision at any stage boundary. Adding a new pipeline requires either a new bucket (funded from Reserve) or explicit reassignment within Active. Adding a new pipeline without DEC amendment is prohibited.

**User visibility:** Only status indicators are shown — "Reduced sync" (amber dot at >85% anywhere), "Offline until midnight — N changes queued" (at 100%+), "Synced Xm ago" (always). No raw budget numbers. No per-bucket display.

**Reason:** The FileLu free tier allows 1,000 calls/day org-wide. Current code (audit 2026-12-08) already uses an estimated 500-800 calls/day with 8 users on tasks/projects/calendar only — 50-80% of ceiling before any real work. Tenders and Invoicing are planned to be "brutally used" when used, requiring guaranteed allocation. Per-feature buckets prevent cross-feature starvation. The 15% Reserve gives users a real safety margin for the "keep connected" requirement. Hard-stop-at-100% is safe ONLY after the dirty-flag (P1) and single-instance (P3) prerequisites ship, because without them, "queue locally and stop" leads to silent overwrites by concurrent poller activity.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (pending)
**Related DECs:** Supersedes DEC-047 (polling intervals only). Builds on DEC-050 (rate limit mitigation). Requires DEC-062 (manifest), DEC-065 (merge-on-write).

## DEC-061a: Dirty Flag and Restart-Safe Write Queue

**Decision:** All pipeline write commands (`write_tasks`, `write_projects`, `write_calendar`, and future pipelines) must implement the following pattern:

1. On write:
   - Write local JSON file
   - Write `{pipeline}.dirty` marker file containing `{ "queued_at": "<ISO8601>" }`
   - Insert into `pending_json_writes` (in memory)
2. On flush success:
   - Delete `{pipeline}.dirty` marker
3. On startup:
   - For each pipeline, if `{pipeline}.dirty` exists, re-populate `pending_json_writes` from local file
4. Poller overwrite rule:
   - Before overwriting local cache with remote, check for `{pipeline}.dirty`
   - If dirty flag present: do NOT overwrite. Log "skipped poll update: local unsynced changes pending". Trigger merge per DEC-065 on next flush.
   - If not dirty: current behavior (overwrite).
5. Same pattern for `pending_uploads`: `uploads.dirty` marker if any files pending.

**Reason:** Current in-memory queue is lost on app close. Local JSON persists but has no "unsynced" marker. Result: any remote change (from a teammate) causes the poller to silently overwrite the local unsynced edit on next open — user's work vanishes with no warning. This is a data-loss bug that exists in v0.3.0 today. The dirty flag closes it without requiring a full merge implementation.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (pending)
**Blocks:** DEC-061 activation (hard-stop not safe without this)

---

## DEC-059: Live Pipeline Pattern (retroactive)

**Decision:** All business data pipelines follow a uniform architecture:
1. Single JSON document per pipeline at `ums/orgs/{org-id}/shared/{pipeline}/{name}.json`
2. Paired `.meta` sidecar (now stores ETag)
3. Local-first reads: `read_{pipeline}` serves local cache unless `forceRefresh` explicit
4. Batched writes: mutations queue to `pending_json_writes`, flushed every 60s
5. Hourly poll: HEAD on remote, compare ETag against `.meta`, GET pipeline JSON only if differs
6. `pipeline-updated` Tauri event emitted on remote change
7. Empty-template caching on `NoSuchKey`

**Reason:** Uniformity means new pipelines cost less to build, share the same budget characteristics, and inherit the same reliability guarantees. Retroactively added per DOC-032.

**Locked:** yes
**Date:** 2026-12-08 (retroactive to Stage 06)
**Signed off by:** Shaunpetro (retroactive — approved 2026-12-08)

---

## DEC-061: Per-Feature API Budget Allocation and Graceful Degradation

**Decision:** UMS allocates FileLu free-tier daily quota (1,000 calls/day, org-wide) across four buckets:

| Bucket | Allocation | Contents |
| :--- | :--- | :--- |
| Active | 45% (450) | Tasks, Projects, Calendar, Dashboard, storage usage, IT alerts, file ops for those pipelines |
| Tenders | 20% (200) | Tenders pipeline + file ops |
| Invoicing | 20% (200) | Invoicing pipeline + file ops (Resend tracked separately, DOC-042) |
| Reserve | 15% (150) | Write-flush overflow, emergency override, merge-recovery |

**Per-bucket levels:** Normal (<70%), Slowed (70-85%), Paused (85-95%), LocalOnly (95-100%), Blocked (100%+).

**Behavior by level:**
- Polls: Normal→1h, Slowed→2h, Paused/LocalOnly/Blocked→suppressed
- User reads: allowed until LocalOnly, then serve from local cache with toast
- User refresh: allowed until Blocked, then shows lock indicator
- Writes: allowed until own bucket Blocked, then spill to Reserve (capped at 40% of Reserve = 60 calls), then queue for tomorrow

**Priority within bucket:** polls → optional polls → user refresh → user reads → writes.

**Reserve is never allocated to polls.**

**Auto-flush at 23:55:** queued writes flush using remaining Reserve.

**User visibility:** status indicators only ("Reduced sync" amber dot at >85% anywhere; "Offline until midnight — N changes queued" at 100%+; "Synced Xm ago" always). No raw numbers.

**Persistence:** `api_budget.json` in app config dir, loaded on startup, reset at date change.

**Reason:** Current architecture uses an estimated 400-500 calls/day with 8 users on tasks/projects/calendar only. Tenders/Invoicing planned for brutal-but-sporadic use. Per-feature buckets prevent cross-feature starvation and guarantee headroom for the "keep users connected" requirement.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (approved 2026-12-08)
**Related:** Supersedes DEC-047. Builds on DEC-050. Requires DEC-061a, DEC-062 (deferred to 09c), DEC-065.

---

## DEC-061a: Dirty Flag and Restart-Safe Write Queue

**Decision:** All pipeline write commands implement:
1. On write: write local JSON + `{pipeline}.dirty` marker file + insert into `pending_json_writes`
2. On flush success: delete dirty marker
3. On startup: for each dirty pipeline, re-populate queue from local file
4. Poller overwrite rule: if dirty flag present, skip overwrite entirely (log "skipped poll update: local unsynced changes pending")
5. Same pattern for `pending_uploads`

**Reason:** Current in-memory queue is lost on restart. Local JSON persists but has no unsynced marker. Result: any remote change (from teammate) causes the poller to silently overwrite local unsynced edits on next open. Data-loss bug in v0.3.0.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (approved 2026-12-08)
**Blocks:** DEC-061 activation (implements the safe-stop prerequisite)

---

## DEC-062: Consolidated Poll Manifest (DEFERRED to 09c)

**Status:** Deferred to Stage 09c. Current implementation uses per-pipeline `.meta` files (now storing ETag). Consolidation into a single `{org}/.meta` JSON will eliminate 2 of 3 HEADs per hour (saving ~128 calls/day org-wide). To be implemented after 09b stability is verified.

**Locked:** yes (design), not yet implemented
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (approved 2026-12-08)

---

## DEC-063: Local-First UI Reads with TTL Cache

**Decision:**
1. `read_*` commands default to `forceRefresh: false`. `true` only permitted from user-triggered refresh handlers.
2. Dashboard uses `list_local_files` (DEC-050 pattern). "Recent Uploads" may be up to 1 hour stale.
3. Global search queries local index only. No per-query S3 calls.
4. Hover previews and secondary metadata use local cache only.
5. `open_file_natively` follows DEC-051.
6. `get_storage_usage` served from `%APPDATA%/.../storage_usage.json` with 4-hour TTL.

**Reason:** Every cloud call avoided is a call freed for real work. Combined with DEC-061/062, brings passive budget down from ~40 to ~10 calls/user/day.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (approved 2026-12-08)

---

## DEC-064: No New Polling Timers

**Decision:** No feature may introduce a new timer that calls FileLu S3 independently of the hourly poller. New features that need remote-change awareness must extend the `.meta` manifest with their own `ts` field, emit `pipeline-updated`, and have frontend listeners refetch from local cache.

Examples:
- Notifications: derived from `pipeline-updated` events
- Comments/attachments: piggyback on tasks pipeline poll
- Real-time presence: deferred to Phase 2

Violation requires Pre-Change Discussion (rule 15) and supersedes this DEC.

**Reason:** Prevents forgotten background timers from consuming budget.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (approved 2026-12-08)

---

## DEC-065: Merge-on-Write Conflict Resolution

**Decision:** Before flushing `pending_json_writes` to S3, the flusher MUST:
1. GET latest remote version
2. If remote `last_modified > local_last_synced_at`, merge records by `id`, using per-record `updated_at` to resolve: highest `updated_at` wins for the record
3. Emit merge toast for any record where both sides had changed
4. PUT merged document
5. Update local cache + `.meta`

**Cost:** +1 GET per flush (~80 calls/day org-wide) but preserves all edits. Offset by DEC-061/063 savings.

**Reason:** Last-write-wins silently loses one user's work. Per-record files would solve it but multiply GET/LIST counts. Merge-on-write costs 1 GET and preserves everything.

**Locked:** yes
**Date:** 2026-12-08
**Signed off by:** Shaunpetro (approved 2026-12-08)

### DEC-090: Checklist item state model
**Date:** 2026-12-21
**Status:** Signed
**Supersedes:** none
**References:** DEC-074 (9 classifications), DEC-085 (Standard Checklist), DEC-091 (data preservation)

Checklist item states are: `pending | attached | done | blocked | not_required`.

- **pending**: not started, or file missing
- **attached**: at least one file attached, awaiting sign-off
- **done**: reviewed and signed off
- **blocked**: waiting on external input; hard-blocks submit
- **not_required**: skipped for this round; does not block submit

Rationale: `in_progress` (previous value) reads as "someone is typing". `done`
reads as "sign-off complete". Neither fits "the file is on the item, awaiting
review". Adding `attached` gives the natural middle state, an explicit
sign-off step, and unambiguous progress counting.

`not_required` replaces `not_applicable`. Reason is optional (via `notes`).
Round-scoped: the item is not required in this round; it may still be required
in a later round if the client re-issues.

**New fields:**
- `TenderFile.description: String` (default "") - user-facing label per file,
  e.g. "Procurement pricing", "Proof of account"
- `TenderFile.linked_compliance_id: Option<String>` (default None) - provenance
  when attached from Company Profile compliance
- `TenderFile.compliance_expires_at: Option<String>` (default None) - snapshot
  of the compliance family's current-version expiry at attach time
- `RoundChecklistItem.is_optional: bool` (default false) - optional item; does
  not block submit, not in "ready" numerator
- `RoundChecklistItem.file_id` - deprecated, still readable, no longer written
  (source of truth is `TenderFile.checklist_item_id`)
- `RoundChecklistItem.linked_compliance_id` - deprecated (source of truth is
  `TenderFile.linked_compliance_id`)

**Migration:** see DEC-091 and `docs/architecture/DATA-PRESERVATION.md`.
`in_progress` -> `attached` if a file is attached, else `pending`.
`not_applicable` -> `not_required`. Idempotent, runs on `loadAll`.

**Submit gate:**
- `blocked` items: hard block, list them
- `verification_check` items not `done`: hard block, list them
- `pending` items: warn, list them, allow override
- `attached` items: pass, counted as "ready but unsigned"
- `not_required` items: pass
- `is_optional` items: excluded from required counts

### DEC-091: Data preservation discipline
**Date:** 2026-12-21
**Status:** Signed
**References:** Rule 32 (read before replacing), Rule 37 (schema_version)

Schema changes to local JSON files must follow `docs/architecture/DATA-PRESERVATION.md`.
Summarised:

1. Additive changes only: new fields are `#[serde(default)]` / optional TS; new
   enum values are additive; renames need migration; removals deferred one stage.
2. Migrate on read (idempotent, in the loader, not a one-off script).
3. Never drop a JSON file without a DEC + sign-off + backup.
4. Back up pre-migration files to `{org}/backup/{filename}.{yyyy-mm-dd}.bak`.
5. Version every JSON file (`schema_version: N`). Refuse writes when file version
   is newer than the app.
6. State renames are migrations, not in-place edits. Preserve `state_changed_*`.
7. Orphans preserved, not deleted.
8. Migrations must be idempotent.
9. Cross-PC order: all PCs update before edits resume; mismatch blocks writes.
10. Test the migration (snapshot, apply, open, open again, compare) before merge.

Formal elevation to Rule 44 (mandatory across all future stages) can be
proposed at Stage 11 close, per rule 20. Until then DEC-091 governs.


---

## DEC-066: Startup and notification audio

**Decision:**

UMS plays a short WAV startup chime once per process on the first authentication
event (via AtomicBool guard), and a notification WAV on every OS toast. Both
are played from the Rust backend via windows-sys PlaySoundW (winmm), not the
webview. WAV bytes are embedded via include_bytes! from
ums-app/src-tauri/resources/audio/. Source copies live at assets/source/audio/
for provenance per Rule 41 spirit.

The startup chime fires from get_cached_user (returning Some) or autentico_login
(success), whichever first succeeds. The AtomicBool ensures once per process.
A boot-to-tray launch with no cached user does NOT chime until the user logs in,
avoiding noise at Windows login.

Sound is event-driven only (per DEC-064). No timer plays audio.

Settings toggle (sound_startup, sound_notifications) is deferred to Stage 12
under DEC-052's localStorage persistence pattern. Sound is always-on for the Stage 00a backfill.

windows-sys was chosen over rodio because DEC-013 restricts Phase 1 to
Windows-only, and PlaySoundW is one FFI call, WAV-only, no codec licensing.
Rodio was rejected as over-engineered for two short WAVs (DEC non-goal 5).

**Reason:** DEC-045 minimizes the window to tray; the webview cannot reliably
play audio while hidden or unfocused. Backend PlaySoundW survives tray-minimize.
WAV-only avoids codec licensing risk.

**Locked:** pending (needs Shaunpetro sign-off and Rule 40 entry in handover)
**Date:** 2026-12-21
**Signed off by:** Shaunpetro (pending)
**Related:** Builds on DEC-004 (notification plugin), DEC-045 (tray lifecycle),
DEC-052 (settings persistence pattern). Adds dependency windows-sys (Rule 19/40).
**Asset IDs:** S00-A01 (startup chime), S00-A02 (notification chime)