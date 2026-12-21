### Phase 2.6 (state model + multi-file + optional items)

**Backend (`tenders.rs`):**
- `TenderFile`: added `description`, `linked_compliance_id`, `compliance_expires_at` (all `serde(default)`)
- `RoundChecklistItem`: added `is_optional` (`serde(default)`); `file_id` deprecated (still readable, no longer written)
- `upload_tenders_file`: added optional `display_name` param (destination filename from compliance family name, not cache hash)
- `submit_tender_round`: hard-block on `state == "blocked"` in addition to `verification_check` not done

**Frontend (`tendersApi.ts`):**
- Added new fields to `TenderFile`, `RoundChecklistItem` interfaces
- `umsUploadTendersFile` signature gains `displayName: string | null`

**Frontend (`Tenders.tsx`):**
- State model: `pending | attached | done | blocked | not_required` (was `pending | in_progress | done | not_applicable | blocked`)
- Migration on `loadAll`: `in_progress` -> `attached` (if file) / `pending`; `not_applicable` -> `not_required`; orphaned `file_id` links repaired
- Multiple files per checklist item (`file.checklist_item_id` source of truth, `item.file_id` deprecated)
- Per-file: `description` (inline edit), `sub_project_id` (dropdown), `linked_compliance_id` + `compliance_expires_at` badges
- Optional items: `is_optional` toggle, "OPTIONAL" badge, excluded from required counts
- Sign-off: `attached` -> `done` button per item; "Sign off all attached" bulk button
- Submit: replaced `window.confirm` with a summary modal listing pending / blocked / attached / not-required / optional counts and item names
- UX: `where_to_get` shown; `item_number` prefix from template; state colour on dropdown; compliance provenance ("from *B-BBEE Certificate*") + expiry badge on attached compliance files; relative-time "attached by" line; notes inline edit; hide Attach button on `verification_check` items; category header shows "X/Y ready"; tab label shows state breakdown
- Bug fixes: open file now uses `open_local_folder` (was `open_file_natively` failing on local-only files); compliance attach filename uses `family.name` + ext (was cache hash); attach state is `attached` (was `in_progress`); detach last file on `attached` item reverts to `pending`

Add to section 6 "Known Bugs / Limitations":
### Phase 2.6 accepted limitations

- `item.file_id` still read but not written. Orphaned links repaired on load but
  never auto-deleted. Cleanup in Phase 3.
- `item.linked_compliance_id` still read but not written. New attaches set the
  field on `TenderFile` only. Cleanup in Phase 3.
- Attached compliance expiry is a snapshot at attach time (`compliance_expires_at`).
  Not live-updated when the compliance family renews. Show "expires ..." as a
  fact of the attach, not the current compliance state.
- Detaching a file from a `done` item leaves the item `done`. Detach from
  `attached` (last file) reverts to `pending`. Users must manually reset `done`.
- `sign_only`, `fill_and_sign`, `pricing_data` classifications: attaching a file
  transitions `pending -> attached` (not `done`). Sign-off still required.
- No enforced file count per item. A template item that says "3 references"
  still shows "attached" with 1 file. Sign-off is the human decision.
- Named user not shown on "attached by" line (roster not wired in Tenders).
  Only relative time shown. Add roster fetch in Phase 3.
- `is_optional` cannot be set at the template level yet. Only per-round
  (checklist item). Template-level flag: UMS-B-047.
- Pre-submit summary modal does not yet include a PDF preview or per-item
  notes inline. UMS-B-058.

  Add to section 8 "Next Steps":

  - Phase 2.7 (small): template-level `is_optional`, sticky round header, file bin
- Phase 3: conversion, compilation, Company Profile tabs, template editor

