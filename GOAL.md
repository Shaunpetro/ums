# UMS Task Manager: Independent Developer Goal & Handover

**Read this entire document before writing any code.** 
You are an independent developer (or AI Agent) joining the Ubuveil project. You have no prior context. This document is your single source of truth. It tells you what the app is, what rules you must follow, what already exists, and exactly what you must build. Do not make architectural decisions outside of this document. Do not assume file contents.

---

## 1. What is Ubuveil? (Project Context)
Ubuveil is a secure Windows desktop application and local server ecosystem used to manage business operations, cloud file syncing, and compliance tracking for VSC Mining, a small family-run business in South Africa. 
- **The Client:** Tauri v2 + React + TypeScript + Rust.
- **The Server:** A Go-based Identity Provider (Autentico) running on the local network (LAN) at `http://192.168.0.195:8080`.
- **The Storage:** FileLu (S3-compatible) using prefix isolation (`ums/orgs/{org-id}/...`).

## 2. The 43 Absolute Rules (The Constitution)
If you break these, the build collapses. 
1. **Full file replacements only.** Never use diffs or `/* same as before */`. Ship the entire file.
2. **Path comments.** The first line of every file must state its repo-relative path and purpose.
4. **No secrets in the repo.** Keys and tokens live in `.env` or the OS Keyring.
5. **Language standards.** Rust must pass `cargo clippy -- -D warnings`. TS must compile with `npx tsc --noEmit`.
8. **Prefixes.** CSS uses `ubv-`. React components use `Ums*`. Rust uses `ums_`.
9. **No em-dashes, en-dashes, or emojis.** Use standard hyphens.
15. **Pre-change discussion.** You cannot change locked architecture (DEC-*) without sign-off.
24. **Path independence.** Never hardcode `C:\` in the Rust or React code. Use `PathBuf` and `path.join`.
32. **Read before replacing.** If you do not have the current file contents, ask for them. Do not guess.

## 3. Current State (What is already built)
- **Auth Foundation (v0.2.5):** Live. Users log in via LAN Autentico. JWT tokens in OS Keyring. 30-day offline grace.
- **File Sync Engine:** Live. Watches local folder, syncs to FileLu S3.
- **Live Pipeline Pattern (DEC-059):** All data pipelines must use a single JSON file on S3, written via Rust commands, held in React state.

## 4. Your Mission: The Live Task Manager
The `Tasks.tsx` page currently uses hardcoded `MOCK_TASKS`. You must make it live.

### 4.1 Architecture & Storage
- **Storage Path:** `{org_id}/shared/tasks/tasks.json`
- **Schema:**
```json
{
  "schema_version": 1,
  "tasks": [
    {
      "id": "tsk-uuid",
      "title": "Request more printer paper",
      "description": "For the main office printer.",
      "category": "office",
      "status": "todo",
      "priority": "medium",
      "assignee_id": "user-uuid",
      "created_by": "user-uuid",
      "project_id": null,
      "due_date": "2026-11-30T17:00:00Z",
      "completed_at": null,
      "archived": false
    }
  ]
}