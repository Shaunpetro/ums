# Stage 10 Pre-Change Discussion: Tenders, Projects and Sync

**Path:** docs/architecture/PROJECTS-UNIFIED.md
**Status:** Draft v2 - pending Shaunpetro sign-off
**Author:** Petro Malamule (Petro@ATG)
**Rules:** 15, 20
**Date:** 2026-12-14
**Replaces:** draft of 2026-12-11 (single Project record with phases)
**Baseline reviewed:** stage/02-installer-updates, v0.3.7 (bcb1f1f)

---

## 1. Why v1 is replaced

- One tender can produce several projects, so a tender and a project cannot be one record.
- Internal work (procedures, improvements, sales) has no tender.
- The current sync cannot keep this data safe (section 2).

## 2. What is broken today

| # | Fault | How confirmed |
| :- | :--- | :--- |
| F1 | A deleted record comes back, because the merge adds the cloud copy again | Ran merge_records |
| F2 | Two jobs with the same name and client are reduced to one | Ran dedup_projects_json |
| F3 | Project order changes between reads | Ran dedup_projects_json |
| F4 | If the GET before a flush fails, the local file overwrites the cloud copy | Code reading |
| F5 | An edit made during a flush can be overwritten and lose its dirty flag | Code reading |
| F6 | Two devices flushing together: the last PUT wins the whole file | Code reading |
| F7 | A valid cached token is never refreshed, so it expires after 30 days and the user must log in from the office | Code reading |

## 3. Decisions proposed

### DEC-066: A small cloud API is the source of truth

Requirement: sync from home and office. Autentico stays in the office.

| Option | Works from home | Can enforce privacy and Bin | Verdict |
| :--- | :--- | :--- | :--- |
| API on the office LAN | No | Yes | Rejected |
| One S3 object per record | Yes | No, every PC holds the storage keys | Fallback only |
| Cloud API with its own database | Yes | Yes | Proposed |

Proposed: Cloudflare Workers + D1. File storage stays on IDrive e2.

- The API verifies the Autentico RS256 token with the public key. It never needs to reach the office to do this.
- Autentico pushes the user list and suspensions and revocations outward to the API. No inbound connection to the office is needed.
- The desktop keeps a SQLite copy and a queue of unsent changes, so it still works offline.
- The desktop no longer needs the Autentico admin token.
- New dependency: needs sign-off (rules 19 and 40).

Free plan limits, read 2026-12-14: 100,000 requests per day, 10 ms CPU per request, 5 million rows read and 100,000 rows written per day, 5 GB storage, restore to any minute in the last 7 days. Sources:
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/reference/time-travel/

7 days is short, so the API also writes a nightly export to e2.

### DEC-067: Tender and Project are separate records

One tender has zero or more projects. A project has zero or one tender.

**Client** (minimal now, extended when the Clients pipeline is built): id, name, normalised name (unique).

**Tender**: id, number (TND-2026-0001), client_id, title, tracker_no, client_reference, type (rfi, rfp, rfq, eoi, tender), stage, closing_date, submitted_date, outcome_date, owner_id, visibility, version, deleted_at.

Stage: identified, preparing, submitted, awarded, lost, withdrawn, no_bid. The stage is the outcome. There is no second outcome field. Lost and no_bid stay visible so win rate can be reported.

**Project**: id, number (PRJ-2026-0001), kind, internal_type, tender_id, client_id, title, description, status, priority, pm_id, owner_id, start_date, target_end_date, actual_end_date, site_location, visibility, version, deleted_at.

- kind: client_work or internal
- internal_type: procedure, improvement, sales, other (internal only)
- tender_id: optional. Direct orders and old jobs may have none.
- status: not_started, in_progress, on_hold, review, delivered, closed, cancelled
- Internal projects do not use delivered.

**Commercial** (separate table, separate permission): bid_amount, bid_notes, competitors, budget, contract_value, retention_percent.

"Create project from tender" can be used more than once on an awarded tender. The tender lists all its projects.

### DEC-068: Nothing is destroyed by users

- Archive: finished work, hidden from the active view.
- Bin: removed. Records who, when and why. Restore brings everything back.
- Tasks stay linked to a binned project and show "project in Bin".
- No automatic purge. Permanent removal is super_admin only and is logged.

### DEC-069: One activity feed per tender and project

Comments and changes appear together, newest last, with a "comments only" filter.

- The server sets the author from the token and sets the time. The device cannot choose either.
- Each change stores field, old value and new value.
- Events: created, changed, comment, moved, binned, restored, visibility, member, converted, imported, conflict.
- Change entries cannot be edited or removed. An author can edit or remove a comment; the feed keeps a marker and the earlier text for super_admin.
- @mention notifies the person.
- Money values in the feed are hidden from users who cannot see money.
- History starts at migration. Earlier changes cannot be reconstructed.

### DEC-070: Visibility

Two levels: **company** (default, everyone in the org can see) and **restricted** (tagged members only).

| Action | Company record | Restricted record |
| :--- | :--- | :--- |
| See and comment | Everyone | Members |
| Edit | Owner, PM, editors, super_admin, devops_admin, pm | Members tagged editor, owner |
| Change members or visibility | Owner, super_admin | Owner |
| Bin and restore | Owner, PM, super_admin | Owner |
| Permanent removal | super_admin | super_admin |

- No silent admin access to restricted records. super_admin has an emergency open that needs a reason, is written to the feed and notifies members. Whoever administers the database can still technically read it. Encrypting content so that even they cannot is out of scope.
- If every member of a restricted record is revoked, super_admin reassigns it.
- Money (proposed, to confirm): super_admin, devops_admin, finance_manager, pa, pm.
- Restriction must also cover linked tasks, calendar entries, dashboard, search, notifications, exports, duplicate warnings and file downloads. Do not offer "restricted" until all of these are behind the API.

## 4. How sync works

1. Every change is an operation: operation id, record id, the version it was based on, only the fields that changed.
2. The operation is saved in the local queue first. The queue survives restart.
3. The server ignores an operation id it has already applied, so retries are safe.
4. A field nobody else changed since the base version is applied.
5. If someone else changed the same field, the server value stays. The other value is saved in the feed and the sender gets "Needs your attention" with both values.
6. Devices pull everything after their last server sequence number: on start, on focus and on a short timer.
7. Device clocks are never used to decide a winner.

## 5. Identity and duplicates

- id: UUIDv7 made on the device. A clash is practically impossible, and the database rejects one anyway.
- number: given by the server, never reused. Shows "pending" until first sync.
- Names may repeat. Show "a project with this name exists" and let the user continue.
- Tender uniqueness: tracker_no, and client + client_reference, when present. A match in the Bin offers restore.
- Nothing is ever merged or removed automatically.

### Import

1. The server runs a preview: new, identical (skip), differs (choose update or skip per row), possible duplicate (choose), invalid.
2. Match key: tracker_no, then client + reference. Rows with neither are matched on client + title + submission date and only ever flagged.
3. Commit is one transaction and checks again, so two people importing together cannot both create a row.
4. Each import has a batch id. Undo bins the untouched rows and lists any edited since.
5. The CSV reader must handle line breaks inside quotes and Excel encodings.

## 6. What-if scenarios

These are the acceptance tests.

| # | What if | Expected behaviour |
| :- | :--- | :--- |
| 1 | Two users import the same file at once | First commit creates. Second sees "already imported by X". No copies |
| 2 | A file is re-imported with updated values | Preview shows differences. Nothing changes without a choice |
| 3 | An import stops half way | Nothing is created. Run it again |
| 4 | I bin a record while another user has an unsent edit | It stays in the Bin. Their edit is applied to it and logged. They are told and can ask for restore |
| 5 | I edit a record someone already binned | Same as 4 |
| 6 | Two users bin the same record | One bin event. The second is a no-op |
| 7 | Two users change different fields | Both kept |
| 8 | Two users change the same field | First to reach the server stays. Second is asked to choose |
| 9 | Two users drag one card to different columns | Same as 8 |
| 10 | Same name as an existing project | Warned, allowed, separate number |
| 11 | Same ID | Same operation resent: ignored. Different content with a used id: rejected and logged |
| 12 | Same tender reference entered twice | Blocked, with a link to the existing tender |
| 13 | Two users convert one awarded tender together | Both allowed, because one tender can have many projects. Warn if the titles match |
| 14 | A tender with projects is binned or set to lost | Blocked until the projects are dealt with |
| 15 | A user is offline for a week | Queue kept. Sent on return. Clashes follow rule 8 |
| 16 | The app is closed or the PC loses power with unsent changes | Queue is on disk and sends at next start |
| 17 | The connection drops after the server saved but before the reply | Retry is ignored by operation id |
| 18 | The device clock is wrong | No effect. Server time is used |
| 19 | The token expires while offline | Editing continues locally, sending pauses, queue kept until login |
| 20 | A suspended user has unsent changes | Held for admin review, as in DEC-058 |
| 21 | A revoked user is at home | API rejects them as soon as Autentico has pushed the revocation |
| 22 | The office or Autentico is down | Signed-in users keep syncing. New logins wait |
| 23 | The cloud API is down | Work continues locally with a visible "not synced" state |
| 24 | A user is removed from a restricted record while offline | Their queued edits are rejected, their local copy is removed, the text is kept for them to export |
| 25 | A record changes from company to restricted | Other devices remove it at next pull. Copies already seen cannot be taken back |
| 26 | A PM leaves | Records show "PM inactive" and appear in a reassign list |
| 27 | Someone restores a record whose tender reference was reused | Cannot happen: the Bin still holds the reference |
| 28 | An old app version is still installed | API refuses its writes and asks it to update |
| 29 | The database is damaged or a bad change is made | Restore from Time Travel or the nightly export |
| 30 | The daily free limit is reached | Changes queue and send after 00:00 UTC. The app says so |

## 7. Delivery order

| Phase | Work | Done when |
| :- | :--- | :--- |
| 0 | Back up the cloud projects.json and the shared folder on every PC. Look for records that dedup removed | Copies held off the PCs |
| 1 | Hotfix on the current design (below) | Tests pass, every PC updated |
| 2 | Spike: Worker verifies a real Autentico token, D1 round trip, presigned e2 link | Results written up, DEC-066 signed |
| 3 | API, local queue, Projects, Bin, activity feed | Scenarios 4 to 11, 15 to 19, 23 pass |
| 4 | Tenders, convert to project, import | Scenarios 1 to 3, 12 to 14 pass |
| 5 | Tasks and calendar move to the API, then restricted visibility | Scenarios 21, 24, 25 pass |
| 6 | Remove storage keys from the desktop | No secret ships in the installer |

### Phase 1 hotfix scope

- Remove all four dedup_projects_json calls.
- Delete sets archived = true, deleted_at and deleted_by. The record is never removed from the file.
- Add a Bin view (records with deleted_at) with restore.
- Stop unlinking tasks on delete.
- Abort a flush when the GET fails for any reason except "no such key".
- Do not write the merged result over a local file that changed after it was queued, and keep it dirty.
- Refresh the token after a successful validate.
- Add Rust tests for merge, delete and flush failure.
- The merge is shared with tasks and calendar. Check their delete paths too.

Old versions still run dedup and can destroy records. Stop editing until every PC has the hotfix. F6 stays until Phase 3.

## 8. Migration

1. Take projects.json as the source after the hotfix.
2. Map status: todo to not_started, in_progress and review unchanged, done to delivered (to confirm).
3. Read "[Imported metadata]" blocks into draft tenders, one per distinct client and reference.
4. Show a review screen. A person confirms which projects share a tender. Nothing is committed before that.
5. Keep the old JSON read-only as a backup.

## 9. Open questions

1. Is sales funneling (a) an internal project about the sales process, or (b) tracking leads that may become tenders? If (b), leads need their own stages before "identified".
2. Who sees money? Proposed list is in DEC-070.
3. Is a cloud-hosted database acceptable for VSC Mining, including personal information held outside South Africa?
4. Do all tender rows have a tracker number?
5. Does "done" today mean delivered or closed?
