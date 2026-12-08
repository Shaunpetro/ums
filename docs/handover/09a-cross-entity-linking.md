# UMS Stage 09a: Cross-Entity Linking & Dashboard Alignment

**Stage:** 09a (Turn 1 of 2)
**Slug:** cross-entity-linking
**Date:** 2026-12-08
**Author:** Petro Malamule (Petro@ATG)
**Git branch:** `stage/02-installer-updates`
**Supersedes:** none (Stage 08 handover remains canonical for S08 deliverables)

## 1. Stage Metadata
- **Project:** Ubuveil Management System (UMS)
- **Developer:** Petro Malamule
- **Target platform:** Windows 10/11
- **Status:** Turn 1 complete. Untagged — tag held pending Dashboard verification and doc-hygiene pass.

## 2. Prior Handover Reference
- **Previous:** `08-projects-pipeline.md`
- **Scope split:** Stage 09 split into 09a (cross-entity linking) and 09b (design polish). This handover covers 09a only. 09b will be its own handover.

## 3. Where the Project Started
Stage 08 delivered live Projects with linked-task panels, Calendar meeting-type toggles (physical/online/tbd), 24h time format fix, and `timeGridWeek` default. Tasks, Projects, and Calendar existed as independent pipelines with no cross-navigation. Dashboard still showed two mock widgets (Active Tenders, Invoice Tracker).

## 4. Where the Project Is Now
The three pipelines navigate to each other via React Router state. Calendar renders task due dates and project deadlines as read-only shadow events that jump to their source on click. Task modal deep-links to Project, Project modal deep-links to Tasks (with filter banner) and to individual tasks. Dashboard reflects the live state: mock widgets removed, Today's Meetings and Active Projects widgets added, My Tasks clickable, pipeline-updated listener wired.

## 5. What Was Done This Stage (09a)
- `S09a-T01`: Cross-entity navigation via React Router `state` — no URL params (deferred as `DOC-027`).
- `S09a-T02`: Calendar renders task due dates as priority-tinted shadow events and project deadlines as purple shadow events.
- `S09a-T03`: Calendar shadow pills carry assignee/PM avatar initial for at-a-glance ownership.
- `S09a-T04`: Tasks accepts `openTaskId` and `filterProjectId` navigation state; project filter banner with Clear button.
- `S09a-T05`: Tasks modal shows "View Project" when `project_id` is set.
- `S09a-T06`: Projects accepts `openProjectId` navigation state; "View All Tasks" navigates with `filterProjectId`.
- `S09a-T07`: `completed_at` correctly set/cleared on modal save (D1 fix).
- `S09a-T08`: `blocked_reason` cleared on modal save when status leaves `blocked` (D6 fix).
- `S09a-T09`: Board view honors `showArchived` toggle (D2 fix).
- `S09a-T10`: Adaptive empty-state message — project filter / archived / mine / default (D4 fix).
- `S09a-T11`: All/Mine filter chip for management scopes stats and view (A1/A2 fix).
- `S09a-T12`: "Team Workload" renamed to "My Workload" for non-management or Mine filter (A5 fix).
- `S09a-T13`: Calendar legend shows 3 priority levels for tasks + purple project + 4 dept colors.
- `S09a-T14`: Dashboard — mock Active Tenders / Invoice Tracker removed; live stat row (My Due Today / Overdue / Meetings Today / Active Projects) added; My Tasks sorted by due date and clickable; Today's Meetings widget; My Active Projects widget; `pipeline-updated` listener added; `read_*` calls now pass `forceRefresh: false` explicitly.

## 6. Known Bugs Not Fixed
- Priority `low` still uses green (semantic issue) — `DOC-029`.
- Project status enum still `todo/in_progress/review/done` (design doc says `planning/active/on_hold/completed/cancelled`) — `DOC-024`.
- RBAC role-string checks in Tasks/Projects/Calendar — `DOC-023`.
- Calendar all-day density (5+ items push time grid down) — `DOC-025` (09b).
- Cross-module nav discards unsaved edits — `DOC-031`.

## 7. Current Workings
- **Branch:** `stage/02-installer-updates`
- **Version:** 0.3.1 staged (bumped in package.json / Cargo.toml / tauri.conf.json), tag **not created** pending this doc pass and Dashboard verification.

## 8. Next Steps
- **Immediate:** Run `npx tsc --noEmit`, then `cargo tauri dev`, then the 9-point test checklist from the turn 1 delivery message. If green, tag `app-v0.3.1`.
- **Stage 09b (Turn 2):** Design polish — `DOC-025` (custom toolbar, hover previews, empty state illustration, current-time indicator, all-day rollup, hide weekends, three-tier due coloring), `DOC-027` (sticky filter via URL), `DOC-028` (read-only explanation), `DOC-029` (priority semantics), `DOC-030` (refetch debounce), `DOC-031` (unsaved-edit guard).
- **After 09b:** Stage 10 — Tenders + Invoices + Clients live pipeline migration. Finishes mock elimination.
- **Then:** Dashboard refresh again once Tenders/Invoices are live (the two removed widget slots get filled with live Tenders/Invoices widgets, not re-added mocks).

## 9. Decision Log
- No new DEC-* decisions this stage. Cross-entity linking via React Router state follows the existing pattern; URL-param alternative deferred as `DOC-027`.
- **Concern logged:** DEC-059 (Live Pipeline Pattern) referenced in Stage 08 handover and relied upon by 09a, but absent from `DECISIONS.md`. Logged as `DOC-032` (blocking yes). Needs Shaunpetro sign-off before the next stage.
- Two backlog items closed: `DOC-019` (real-time refresh via pipeline-updated listeners), `DOC-020` (cached empty templates).
- Six new backlog items opened: `DOC-027` through `DOC-032`.

## 10. Dependency Inventory
No new dependencies. Uses existing `@hello-pangea/dnd`, FullCalendar v6, `ics`, `lucide-react`, `@tauri-apps/api/event`.

## 11. Rollback Contract
`git reset --hard app-v0.3.0`

## 12. Fail-Safe Alignment
| Path | First line (SIG-1) | Approx lines |
| :--- | :--- | :--- |
| `ums-app/src/pages/Tasks.tsx` | `// Path: ums-app/src/pages/Tasks.tsx` | ~680 |
| `ums-app/src/pages/Calendar.tsx` | `// Path: ums-app/src/pages/Calendar.tsx` | ~590 |
| `ums-app/src/pages/Projects.tsx` | `// Path: ums-app/src/pages/Projects.tsx` | ~620 |
| `ums-app/src/pages/Dashboard.tsx` | `// Path: ums-app/src/pages/Dashboard.tsx` | ~340 |

- `S09a-T14`: Dashboard — added live stat row (My Tasks Due Today / Overdue / Meetings Today / Active Projects), Today's Meetings widget, and My Active Projects widget. My Tasks widget now sorts by due date and is clickable (`openTaskId` nav). `pipeline-updated` listener added. `read_*` calls now pass `forceRefresh: false` explicitly. **Active Tenders and Invoice Tracker mock widgets retained untouched** — they stay mocked until Stage 10+ pipelines go live, at which point they get wired to real data.

- **Then:** Dashboard refresh again once Tenders/Invoices/Clients are live — the existing Active Tenders and Invoice Tracker mock widgets get wired to real `read_tenders` / `read_invoices` data at that point.