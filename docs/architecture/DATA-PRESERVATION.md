# Data Preservation Discipline

**Path:** docs/architecture/DATA-PRESERVATION.md
**Version:** 1.0
**Date:** 2026-12-21
**Author:** Petro Malamule (Petro@ATG)
**Rules:** 32, 37, 43 (proposed), DEC-091
**Binding:** Yes - all stages from Stage 11 Phase 2.6 onward

## Why this exists

Local JSON files are the database in Phase 2 to Phase 4. Every schema change
(new field, renamed state, new relationship, moved field) risks silently
destroying or orphaning stored records. Until the cloud API is the source of
truth (Phase 5), there is no database migration tool, no transaction log, and
no server-side backup beyond S3 best-effort. This document sets out the
discipline that every schema change must follow so that adding a feature never
drops existing data.

## Core principles

### 1. Additive changes only, unless a migration is written

- New fields: `#[serde(default)]` on Rust structs; the field is optional in
  TypeScript. Old records load with the default value. No error, no data loss.
- New enum values: additive. Old values are still accepted on read and either
  shown as-is or explicitly migrated to a new value via migrate-on-read.
- Renamed fields: write the migration, do not just rename. Keep both fields
  populated for at least one full stage while both old and new records exist.
- Removed fields: never remove on the same delivery. Mark deprecated, stop
  writing, keep reading for one full stage, then remove with a migration that
  cleans up the old field.

### 2. Migrate on read (rule 37)

The loader (`loadAll` for each pipeline) inspects the shape of every record on
load. If a record has an old shape, upgrade it in memory and write the entire
file back once. Subsequent loads find the new shape and skip the write. This is
idempotent by construction - a second load produces the same result.

Migration code lives in the loader (frontend `loadAll` or a Rust helper), not
in a one-off script. That way it runs automatically on every PC the first time
that PC opens the updated app.

### 3. Never drop a file without sign-off

Dropping a JSON file (e.g. "just clear tender_checklist_items.json") is a data
destruction event. It requires:

- A DEC entry stating why the data is being discarded, what replaces it, and
  how existing users recover
- Sign-off from Shaunpetro (rule 15)
- A backup of the file at `{org}/backup/{filename}.{yyyy-mm-dd}.bak` on each
  PC before the drop runs (Phase 0 pattern, same as the Stage 10 project dedup
  recovery)

For routine schema changes, migration is preferred. Dropping is the exception
and needs the paperwork.

### 4. Back up before migrating

The first time the migrated version runs on a PC, copy the pre-migration file
to `{org}/backup/{filename}.{yyyy-mm-dd}.bak`. If migration is wrong, the user
can restore by copying the backup back. Add this to the loader for any
migration that could conceivably lose information (rename, removal, state
change). Adding new optional fields does not need the backup.

### 5. Version every file

Every JSON file carries a top-level `schema_version: N`. Bump it on any
breaking schema change. Migrate-on-read keys off this version:

- `schema_version == current`: no migration
- `schema_version < current`: run the chain of migrations in order
- `schema_version > current`: the file is from a newer PC. Do not write.
  Refuse edits with a clear error ("This PC is running an older version. Update
  and try again.")

The last case is the cross-PC safety net. Without it, an old PC's merge write
could downgrade a file. Rule 1 (full file replacement) and the Stage 10 hotfix
protocol already say "update all PCs first", but a schema_version gate makes
the failure explicit rather than silent.

### 6. State renames are migrations, not in-place edits

When a state (`in_progress`, `not_applicable`) is renamed (`attached`,
`not_required`), the loader maps old to new on read. It does not search and
replace the file in one shot. The migration:

- Checks every record for the legacy state
- Maps to the new state via a defined rule (e.g. "in_progress with file ->
  attached; in_progress without file -> pending")
- Writes the file once with the new states
- Records nothing in `state_changed_at` or `state_changed_by` (the rename is
  not a user action - preserve the original transition's timestamps)

If the migration is ambiguous (cannot tell what to do with a record), leave the
record unchanged and log a warning. Do not guess.

### 7. Orphans are preserved, not deleted

When a field becomes redundant (e.g. `RoundChecklistItem.file_id` deprecated
in favour of `TenderFile.checklist_item_id`), stop writing the redundant field
but do not strip it on read. Existing records with the old field keep working.
New records omit the field. If the redundant field must be cleaned up, that is
a separate DEC with migration + backup.

Orphaned links (an item's `file_id` pointing to a file that no longer has a
matching `checklist_item_id`) are repaired on load if the repair is
unambiguous. Otherwise preserved and reported. Never silently drop.

### 8. Migrations must be idempotent

Running a migration twice produces the same result as running it once. The
loader runs on every `loadAll`, so a partial run (crash, power loss) restarts
from wherever it stopped and finishes.

### 9. Cross-PC order matters

Once a schema change is delivered:

1. All PCs must update before any tenders edits resume.
2. Any PC on the old version refuses writes to files with the new
   `schema_version` (see principle 5).
3. If a PC's `schema_version` is newer than the running app, refuse edits and
   show a clear "update required" banner.
4. Users can still read (the data is readable by the older code, though new
   fields are invisible), but writes are blocked.

### 10. Test the migration before shipping

Before a schema change is merged:

- Snapshot the current `{org}/shared/` folder
- Apply the change to a dev PC
- Open the app, confirm the migration runs (log line, one-time file write)
- Open the app a second time, confirm no second write (idempotent)
- Compare the pre and post files: new fields present, old fields (deprecated
  but not removed) still present, no records lost
- Verify no JSON parse errors, no orphaned references, no blank states

If any of these fail, fix the migration before shipping. Not the code that
follows.

## Migration pattern (reference)

### Backend (Rust, `tenders.rs` or equivalent)

```rust
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RoundChecklistItem {
    // Existing fields unchanged
    #[serde(default)]
    pub is_optional: bool,        // new field, defaults to false
    #[serde(default)]
    pub file_id: Option<String>,  // deprecated, kept for compat
    // ...
}