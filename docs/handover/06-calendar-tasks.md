# UMS Stage 06: Calendar & Tasks

**Stage:** 06
**Slug:** calendar-tasks
**Date:** 2026-12-03
**Author:** Petro Malamule (Petro@ATG)
**Git branch:** `stage/02-installer-updates`
**Supersedes:** `05b-auth-revocation.md`

## 1. Stage Metadata
- **Project:** Ubuveil Management System (UMS)
- **Developer:** Petro Malamule
- **Target platform:** Windows 10/11

## 2. Prior Handover Reference
- **Previous:** `05b-auth-revocation.md`

## 3. Where the Project Started
Stage 05b delivered the client-side SyncMode (Active/UploadOnly/Disabled) for revocation enforcement and local-first file sync.

## 4. Where the Project Is Now
The UMS client now features live Task Management and Calendar modules, both fully wired to S3 (via local-first caching) and the Autentico LAN server. Tasks use a Maker-Checker workflow. Calendar uses FullCalendar v6.

## 5. What Was Done This Stage
- `S06-T01`: Added `read_tasks`, `write_tasks`, `read_calendar`, `write_calendar`, and `fetch_autentico_users` to `lib.rs`.
- `S06-T02`: Implemented local-first JSON caching in Rust (debounced syncing to S3).
- `S06-T03`: Implemented Task Manager with Maker-Checker statuses (`todo`, `in_progress`, `in_review`, `blocked`, `done`).
- `S06-T04`: Added Task Detail Modal with strict RBAC (Creator/Assignee/Management).
- `S06-T05`: Implemented FullCalendar v6 integration with Event Detail Modal, ICS export, and department color coding.
- `S06-T06`: Updated `rbac.rs` to include `admin:users`, `read:tasks`, `write:tasks`, `read:calendar`, `write:calendar`.
- `S06-T07`: Added `GET /api/v1/admin/users` endpoint to the Autentico Go server.

## 6. Known Bugs Not Fixed
- FileLu API limit is easily hit during heavy dev testing, though local caching now mitigates this for users.
- Autentico Key Rotation has not been implemented on the client side (it still relies on the embedded public key).

## 7. Current Workings
- **Branch:** `stage/02-installer-updates`
- **Version:** `0.2.8`

## 8. Next Steps
- `S06-N01`: Stage 07 - Projects Pipeline Live Migration (see `DOC-016` in backlog).
- `S06-N02`: Implement client-side Autentico Key Rotation (`DOC-018`).

## 9. Decision Log
- **DEC-060:** UI-Based User Management & Provisioning (deferred UI, but API is live).
- **DEC-061:** Task Manager Maker-Checker Workflow (Creator approves assignee's `in_review` status).

## 10. Dependency Inventory
- Added `@fullcalendar/react@6`, `@fullcalendar/core@6`, `@fullcalendar/daygrid@6`, `@fullcalendar/timegrid@6`, `@fullcalendar/list@6`, `@fullcalendar/interaction@6`, and `ics`.

## 11. Rollback Contract
`git reset --hard post-auth-05b`

## 12. Fail-Safe Alignment
| Path | First line (SIG-1) | Approx lines |
| :--- | :--- | :--- |
| `ums-app/src-tauri/src/lib.rs` | `// Path: ums-app/src-tauri/src/lib.rs` | ~1450 |
| `ums-app/src-tauri/src/rbac.rs` | `// Path: ums-app/src-tauri/src/rbac.rs` | ~70 |
| `ums-app/src/pages/Tasks.tsx` | `// Path: ums-app/src/pages/Tasks.tsx` | ~350 |
| `ums-app/src/pages/Calendar.tsx` | `// Path: ums-app/src/pages/Calendar.tsx` | ~320 |
| `ums-app/src/main.tsx` | `// Path: ums-app/src/main.tsx` | ~12 |