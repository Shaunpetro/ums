# UMS Stage 08: Projects Pipeline & Calendar Polish

**Stage:** 08
**Slug:** projects-pipeline
**Date:** 2026-12-07
**Author:** Petro Malamule (Petro@ATG)
**Git branch:** `stage/02-installer-updates`
**Supersedes:** `07-task-calendar-polish.md`

## 1. Stage Metadata
- **Project:** Ubuveil Management System (UMS)
- **Developer:** Petro Malamule
- **Target platform:** Windows 10/11

## 2. Prior Handover Reference
- **Previous:** `07-task-calendar-polish.md`

## 3. Where the Project Started
Stage 07 delivered the Tasks Kanban with drag-drop, Calendar drag-to-create, and the hourly multi-user sync meta-fix.

## 4. Where the Project Is Now
Projects is live. Tasks link to Projects via a real dropdown. Calendar events have full meeting details (physical/online/tbd, platform, meeting link, access notes) with modal scroll, and the time format bug is fixed. All three pipelines (Tasks, Calendar, Projects) share the same S3-backed, local-first, hourly-sync pattern.

## 5. What Was Done This Stage
- `S08-T01`: Extended `lib.rs` with `Project`/`ProjectsData` structs, `read_projects`/`write_projects` commands, added `projects.json` to hourly poller.
- `S08-T02`: Fixed `flush_pending_json` to update `.meta` timestamps on upload, eliminating duplicate poller downloads.
- `S08-T03`: Fixed `read_tasks`/`read_calendar` to cache empty templates on `NoSuchKey`.
- `S08-T04`: Updated `Tasks.tsx` to populate a Project dropdown when creating a `project` category task.
- `S08-T05`: Built `Projects.tsx` Kanban with drag-drop, search, filter tabs (All/Active/High/Overdue), sort (Newest/Priority/Due/Name).
- `S08-T06`: Added linked-tasks panel in the project modal with inline quick-add.
- `S08-T07`: Added archive/unarchive action.
- `S08-T08`: Extended `CalendarEvent` struct with `location_type`, `meeting_link`, `meeting_notes` fields (serde defaults for backward compatibility).
- `S08-T09`: Rebuilt Calendar modal with meeting type toggle (Physical/Online/TBD), platform picker (Google Meet/Teams/Zoom/Other), meeting link field, access notes. Modal is now scrollable with pinned header/footer.
- `S08-T10`: Fixed `eventTimeFormat` to force 24-hour HH:MM (was showing `9a` instead of `09:00`).
- `S08-T11`: Default view changed to `timeGridWeek` (was month). Slot range 06:00-22:00.

## 6. Known Bugs Not Fixed
- Calendar is visually plain (FullCalendar default theme with color overrides). Design polish tracked as `DOC-025`.
- Project RBAC uses role-string checks instead of capability strings. Tracked as `DOC-023`.
- Project status enum is `todo/in_progress/review/done` (matches mockup) rather than `planning/active/on_hold/completed/cancelled` (matches design doc). Tracked as `DOC-024`.

## 7. Current Workings
- **Branch:** `stage/02-installer-updates`
- **Version:** `0.3.0`

## 8. Next Steps
- Stage 09: Tenders + Invoices + Clients live pipeline migration. Finishes mock elimination.
- Then: Dashboard refresh (removes mock Active Tenders / Invoice Tracker widgets once those pipelines are live).
- Defer to Stage 10: Calendar design polish (`DOC-025`), Tasks design polish.

## 9. Decision Log
- No new DEC-* decisions this stage. All work follows DEC-059 (Live Pipeline Pattern).
- Two backlog entries added: `DOC-023` (RBAC explicit capabilities), `DOC-024` (Project status enum reconciliation).
- Two design debt entries added: `DOC-025` (Calendar polish), `DOC-026` (Send Invite email action).

## 10. Dependency Inventory
- No new dependencies added this stage. Uses existing `@hello-pangea/dnd`, FullCalendar v6, `ics`.

## 11. Rollback Contract
`git reset --hard app-v0.2.9`

## 12. Fail-Safe Alignment
| Path | First line (SIG-1) | Approx lines |
| :--- | :--- | :--- |
| `ums-app/src-tauri/src/lib.rs` | `// Path: ums-app/src-tauri/src/lib.rs` | ~1550 |
| `ums-app/src/pages/Projects.tsx` | `// Path: ums-app/src/pages/Projects.tsx` | ~620 |
| `ums-app/src/pages/Tasks.tsx` | `// Path: ums-app/src/pages/Tasks.tsx` | ~530 |
| `ums-app/src/pages/Calendar.tsx` | `// Path: ums-app/src/pages/Calendar.tsx` | ~490 |