# Project Goal: Ubuveil Management System (UMS)

## 1. The Vision
Ubuveil is a secure desktop application and local server ecosystem used to manage business operations, cloud file syncing, and compliance tracking. It consists of a Windows desktop app (UMS) and a local network authentication server (Autentico).
It is used by VSC Mining, a small, high-trust family-run mining business in South Africa, serving a strict hierarchy of 8 users spanning Executive, Finance, Management, HR, and DevOps roles.

## 2. What Must Work on Day One (Success Criteria)
1. **Authentication:** Users log in securely using the LAN Autentico server without relying on public internet connectivity, with a 30-day offline grace period.
2. **File Sync:** Files sync automatically to FileLu S3 and allow offline work. Suspended users are restricted to upload-only mode.
3. **Live Pipelines:** The core business pipelines (Calendar, Projects, Tenders, Invoices) read and write live data to the cloud. NO `MOCK_*` data.
4. **Compliance:** The Company Profile and compliance certificates track expiry dates and alert the admin.
5. **Zero Cost:** The system operates entirely on free tiers (FileLu S3, GitHub Actions) and local hardware.

## 3. What It Must Never Do (Non-Goals)
1. **Never rely on the public cloud for auth:** No Firebase, Auth0, or public OAuth. Auth stays on the LAN.
2. **Never leak secrets:** No API keys or passwords in the GitHub repo.
3. **Never break the build:** No partial code edits. No shipping code that fails Clippy or TypeScript.
4. **Never lock out offline users:** A user with a valid JWT must be able to access local files even if the Autentico server is offline.
5. **Never over-engineer for Phase 1:** Do not build multi-org tenancy, mobile apps, or complex database migrations until the core desktop app is 100% live and stable.

## 4. The Roadmap (Next Tasks)
The project is built in tightly scoped, linear stages.
- **Stage 06 (Current):** Auth Hardening (key rotation, offline UI state) + Calendar Pipeline. The Calendar is the pilot for the new "Live Pipeline Pattern" (DEC-059).
- **Stage 07:** Projects Pipeline Live Migration. Convert the existing mock Projects board to a live S3 JSON pipeline.
- **Stage 08:** Tenders Pipeline Live Migration.
- **Stage 09:** Invoices Pipeline Live Migration.
- **Phase 2 (Future):** Multi-org tenancy, mobile Android app, remote cache wipe for revoked devices.

## 5. The Test Gate (How We Prove It Works)
Before any stage can be called "complete," it must pass these checks:
1. **Compilation:** `cargo build` succeeds.
2. **Linting:** `cargo clippy -- -D warnings` is clean.
3. **TypeScript:** `npx tsc --noEmit` is clean.
4. **Secrets:** No `.env` files or private keys are tracked by Git.
5. **Runtime:** The Tauri app launches and the specific feature works in `cargo tauri dev`.
6. **Backend Auth:** The Rust backend successfully authenticates and reaches the Autentico LAN server.
7. **Offline Sync:** The sync engine queues and flushes uploads to FileLu S3.
8. **Handover:** A 12-section handover document is written.
9. **Rollback:** A Git tag exists for the previous version to revert if needed.

## 6. Who Pays and Who Maintains It
- **Owner:** ATG (Pty) Ltd.
- **Maintenance:** Petro Malamule (Petro@ATG) and Shaunpetro design, maintain, and execute the architecture.
- **Budget:** $0. We use FileLu free tier (100GB), GitHub Actions (public repo), and host Autentico on existing office hardware.

## 7. Tech Stack
- **Desktop App:** Tauri v2 with React, TypeScript, and Rust.
- **Identity Server:** Go with SQLite (Autentico), running as a background Windows Service.
- **Cloud Storage:** FileLu S5 (S3-compatible).
- **UI Design:** Vanilla CSS with strict custom properties (`--ubv-*`), dark mode first.
- **Calendar:** FullCalendar Standard (MIT) for the meetings pipeline.
- **Data Storage:** JSON documents synced via S3, not a traditional SQL database.