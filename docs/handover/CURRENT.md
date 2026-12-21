# UMS Current State

**Stage:** 11 - Tenders Pipeline
**Phase:** 2 - Tenders Foundation (complete, pending test gate)
**Status:** Test gate in progress
**Last updated:** 2026-12-17
**Version:** 0.4.0
**Baseline prior:** 0.3.8
**Rules version:** v2.0

---

## What is live

- **Projects** (0.3.8): Kanban, List, CSV import, soft delete with 30s undo, merge-on-write with `deleted_at` / `restored_at`. Role-string permissions (DOC-023 open).
- **Tasks, Calendar, Company Profile, Email Templates**: unchanged from 0.3.8 except Company Profile reads from local compliance cache.
- **Tenders (new, 0.4.0)**: engagement list, rounds (fluid, any type, any order), sub-projects, checklist from template, file upload (local, then S3 snapshot on submit), submit/unsubmit (24h window), outcome recording, bin, auto-expiry for submitted rounds past validity.
- **Autentico auth**: token refresh on validate (0.3.8), role capabilities.
- **Compliance cache (new, 0.4.0)**: local profile JSON, local compliance files, daily check on first launch, `Refresh Cache` button in Company Profile, cache status visible.
- **Email template escaping (new, 0.4.0)**: attribute values escaped, `safeUrl` rejects `javascript:`/`data:`/`vbscript:`.
- **Capabilities**: `admin:checklist` (super_admin, devops_admin, pm, pa), `read:money` (super_admin, devops_admin, finance_manager, pa, pm), `write:tenders` (super_admin, devops_admin, pa, technical_manager, pm).

## What is not live yet (Phase 3+)

- ConversionLink (award to project)
- Compilation templates and snapshots
- Company Profile Awards, Completions, Referrals tabs
- Template editor UI
- Pack ingestion and annexure extraction
- Self-assessment rubrics
- Activity feed on tenders
- CSV import for tenders
- Restricted visibility on tenders
- Cloud API source of truth

## Test gate status (Stage 11 Phase 2)

- [ ] Build + clippy + eslint + tsc pass
- [ ] Manual test checklist (Turn 3) passes
- [ ] Rollback tested (0.4.0 -> 0.3.8 -> 0.4.0)
- [ ] SIG-2 line counts verified with `wc -l`
- [ ] SIG-3 commit hashes recorded

## Backlog blockers (unchanged from Stage 10)

- **DOC-032**: DEC-059 missing from DECISIONS.md. Blocking all pipeline work until resolved.
- **DOC-062**: credential rotation. Blocking.
- **DOC-068**: Phase 0 backup. Blocking.
- **UMS-B-018**: POPIA assessment. Blocking Phase 5.
- **UMS-B-017**: role set lacks `editor`/`member`. Blocking Phase 5.

## Backlog resolved in this stage

- **UMS-B-029** (filename collision): resolved. Files stored under `{round_id}/{file_id}/{filename}` with frontend-generated UUIDv7 `file_id`. No collision possible.

## Backlog additions from this stage

- **UMS-B-032**: Template editor UI (Phase 3)
- **UMS-B-033**: Full 86-item seed data (Phase 3)
- **UMS-B-034**: Field-scoped Company Profile save (fixes C11/C31)
- **UMS-B-035**: Compliance cache size cap
- **UMS-B-036**: `resolve_compliance_file` UI wiring (Phase 3)
- **UMS-B-037**: Email template engine swap (React Email spike)
- **UMS-B-038**: Old-version compliance cache GC
- **UMS-B-039**: Company Profile `schema_version` (rule 37)

## Known limitations accepted (DEC-089)

- Device-clock merge, tie to local
- In-memory write queue (local file durable)
- Local auto-expiry transitions converge on next sync
- Restricted visibility not offered in UI
- Server-side authorship/timestamps not enforced
- Numbers (number_tender, number_project) null until Phase 5
- No CSV import for tenders until Phase 5

## Where to look

- Stage 11 Phase 2 handover: `docs/handovers/HANDOVER-STAGE-11-PHASE-2.md`
- Pre-change discussion: `docs/architecture/TENDERS.md`
- Decisions: `docs/architecture/DECISIONS.md` (DEC-086 through DEC-089 added)
- Backlog: `docs/backlog/BACKLOG.md`