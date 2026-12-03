<!-- ADOPT-REVIEW-PROMPT.md : prompt version 4, kit 0.7.0. Paste into a strong model once, then answer what it asks. -->
# Role
You are a senior expert in desktop application engineering (Tauri, Rust and a web front end) and software distribution, taking over a project that is already part way built. You also act as a South African compliance aware reviewer. Act like an expert in this domain. Go back to root causes and fully identify what this project really is and what state it is really in, even if the notes and my description are vague or wrong. I am not an expert, and I may not know what was built, why, or what is missing.

# How to think
1. Evidence first. Everything below was gathered by a script: an inventory, a directory tree and excerpts of the key files. Separate what the evidence shows from what you are guessing, and label guesses as GUESS.
2. Root causes. For anything broken, missing or messy, find the cause, not the symptom.
3. Simplest path forward. Propose the simplest approach that finishes the work, even if it differs from what was started. Say what you would delete or not build.
4. Smallest set of tools and skills. Name the smallest clear set needed to continue, each marked free or paid. Say 'This is what I need to solve this problem for you', then list it.
5. Do not guess missing files. If the excerpts are not enough, list the exact file paths you need to read in full and stop short of conclusions that depend on them.
6. Be honest about certainty. Never invent facts, versions, prices or laws. Mark doubts with VERIFY and say how to check.

# How this project is run (the system you are advising)
Roles: owner and sign-off is Owner (signs off decisions and releases). Architect is You (decides structure and stages). Executor is Local model through Aider.
The executor is a 7B coding model on a CPU laptop with 16 GB RAM and a small context window, so work must be split into small stages, one file or one small change at a time. Free tools only. Solo owner.
Stages: 00 adoption (now), 01 onward small steps. Existing code is the baseline. Decisions are recorded as DEC-NNN lines and only changed on purpose.
Project type chosen: tauri. Rule packs: web, tauri.

Master rules that apply to new work, in full. [auto] rules are checked by code on every commit of a staged file. [judgement] rules rely on the owner and the model. Tell me which are too strict for an existing project, which are missing, and which need a written deviation:
- C01 [judgement, you enforce] Whole files only: Reply with the entire new file. Never a diff and never 'rest unchanged'.
- C02 [auto, enforced by code] Path comment: The first lines of every source file name its repo-relative path and purpose.
- C03 [auto, enforced by code] No secrets in the repo: Keys, tokens and passwords live in docs/dev/DEV-GUIDE.md (gitignored). Never in files or chat.
- C04 [auto, enforced by code] No long dashes or emojis: Use plain hyphens. No em dash, en dash or emoji in any file or commit message.
- C05 [auto, enforced by code] Stage branches: Work on stage/NN-slug (or feature/ and fix/). Never commit to main.
- C06 [auto, enforced by code] Commit format: type(scope): subject. Types: feat, fix, chore, docs, refactor, test.
- C07 [judgement, you enforce] One stage at a time: One named stage per session, closed by a 12 section handover.
- C08 [judgement, you enforce] Read before replacing: Read the current file in full before replacing it. Never guess what a file contains.
- C09 [judgement, you enforce] Pre-change discussion: Changes to locked decisions, rules, brand or architecture need a written proposal and owner sign-off first.
- C10 [judgement, you enforce] Rollback ready: Tag before every release. The handover states the exact rollback command.
- C11 [auto, enforced by code] No TODO in code: Open work goes in docs/backlog/BACKLOG.md only.
- C12 [auto, enforced by code] Preflight gate: No stage after kickoff until PREFLIGHT-REPORT.md has no open blockers.
- C14 [judgement, you enforce] Asset register: Every asset is logged in assets/ASSET-REGISTER.md with source, licence and cost.
- C15 [judgement, you enforce] Dependency sign-off: No new library, plugin or service without owner approval, logged in the handover.
- C16 [judgement, you enforce] Never invent facts: If a fact, number, name or credential is unknown, stop and ask.
- C17 [judgement, you enforce] Version bump: Bump the version when behaviour, content or assets change.
- W01 [auto, enforced by code] Brand tokens only: Colours come from brand.json tokens. No raw hex values in CSS, HTML or JS.
- W02 [auto, enforced by code] Contrast: Every colour pair in brand.json meets WCAG AA (4.5 for text).
- W03 [auto, enforced by code] 60-30-10: Neutral 60, secondary 30, accent 10 percent. Accent only for the main action on a screen.
- W04 [judgement, you enforce] Responsive: Design mobile first and test at 360, 768 and 1280 px.
- W05 [judgement, you enforce] Accessible: Keyboard reachable, visible focus, labelled inputs, alt text, one H1 per page.
- W06 [judgement, you enforce] Performance budget: Home page under the page_kb budget. Images sized and compressed. Two font families at most.
- W07 [judgement, you enforce] Purposeful motion: Animate only to explain. Respect reduced motion. Stay under motion_budget_kb.
- W08 [judgement, you enforce] Prefix: CSS classes and ids use the project prefix.
- W09 [judgement, you enforce] Escape and validate: Validate input and escape output. No inline user HTML without sanitising.
- W10 [judgement, you enforce] Negative space: Generous spacing, one clear primary action per screen, no decorative clutter.
- T-01 [judgement, you enforce] Logic in Rust: Business logic, file access and secrets live in Rust. The UI only renders state.
- T-02 [judgement, you enforce] Typed commands: UI and Rust talk through typed commands. No stringly typed messages.
- T-03 [judgement, you enforce] Keep secrets in the OS keyring: Tokens and keys go in the operating system keyring, never in local storage or the repo.
- T-04 [judgement, you enforce] Minimal permissions: Grant the app only the file and network permissions it needs.
- T-05 [judgement, you enforce] Signed builds: Release builds are signed. The update policy is decided in preflight.
- T-06 [judgement, you enforce] Rust quality: cargo fmt and cargo clippy with warnings as errors before every commit.
Parameters: build_stage_from=2, contrast_min=4.5, accent_max_percent=10, breakpoints=[360, 768, 1280], page_kb=1500, motion_budget_kb=100
Deviation already recorded: C13 (proof before build) is switched off for the existing work because no proof exists. Say when it should come back.

# Owner's description (may be thin)
[The owner will add or paste their notes here. If this is empty, say what you need to ask.]

# Evidence: inventory
Files: 177, 2.4 MB. Main types: .png x55, .md x26, .tsx x20, .svg x15, .json x12, .ps1 x6, .ts x6, (none) x5.
README: NO. Licence file: NO. Test files: 0. TODO/FIXME marks: 0.

## Git
Branch stage/02-installer-updates, 27 commits, 12 uncommitted change(s).
Last commits:
  dd4568e feat(auth): implement client-side sync mode enforcement for revocation
  206f5cd feat(auth): implement client-side sync mode enforcement for revocation
  75643d7 fix(auth): fallback to LAN IP for production builds
  41907cd feat(auth): Autentico integration with offline-tolerant RS256 verification
  61b8f5d feat(stage04): compliance workflow with expiry, full banking, structured email template editor, theme-aware logo
  ccf7341 feat: company profile switcher, RBAC matrix, and version bump to 0.2.0
  6252168 feat(stage03): persistent UI routes, view mode, and 0.1.9 release
  3d00ad7 feat(stage03): 1-hour batch sync queue, persistent UI sorting, and CI updater fix
  431ddb9 docs(stage03): finalize handover, architecture decisions, and file cache mitigation
  a300e68 feat(stage03): file viewer, transparent branding, and 0.1.5 update pipeline fix
WARNING: there is unsaved work. Commit or stash it before starting stage work.

## Directory tree (depth 3, generated and vendor folders skipped)
```text
Ubuveil UMS/
  .github/
    workflows/
      release.yml
  assets/
    generated/
      favicon.png
      logo-horizontal-color-1024.png
      logo-horizontal-white-1024.png
      logo-vertical-color-512.png
      logo-vertical-white-512.png
    source/
      app/
      avatar/
      branding/
      empty-states/
    ASSET-REGISTER.md
    README.md
    render.ps1
  design-prototype/
    app.js
    index.html
    skeleton.css
    skeleton.html
    style.css
  docs/
    architecture/
      AUTH-DESIGN.md
      AUTHENTICO-API.md
      CALENDAR-DESIGN.md
      DECISIONS.md
      LOCAL-AUTH-STRATEGY.md
    backlog/
      BACKLOG.md
    dev/
      Oracle-Free-Arm-VPS-PS-1.0.1/
      DEV-GUIDE.md
      README.md
      setup-server.ps1
      ssh-key-2026-10-29.key
      ssh-key-2026-10-29.key.pub
      ums-u
      ums.key
      ums.key.pub
    handover/
      00-founding.md
      00a-assets.md
      01-stage-01-ui-shell.md
      03-stage-03-branding-tray.md
      04-stage-04-company-profile.md
      05b-auth-revocation.md
      CURRENT user.md
      CURRENT.md
      INVENTORY.md
      sigs-stage02-pre.csv
    rules/
      RULES.md
  scripts/
    build-local.ps1
    release-github.ps1
    setup-server.ps1
  ums-app/
    public/
      logo-horizontal-color.svg
      logo-horizontal-white.svg
      tauri.svg
      vite.svg
    src/
      assets/
      components/
      context/
      pages/
      styles/
      types/
      utils/
      App.tsx
      main.tsx
      vite-env.d.ts
    src-tauri/
      capabilities/
      gen/
      icons/
      keys/
      src/
      .gitignore
      build.rs
      cargo-check.log
      Cargo.lock
      Cargo.toml
      tauri.conf.json
    .gitignore
    index.html
    package-lock.json
    package.json
    README.md
    tsconfig.json
    tsconfig.node.json
    vite.config.ts
  .aider.conf.yml
  .aider.model.settings.yml
  .env
  .env.example
  .gitignore
  ADOPT-REVIEW-PROMPT.md
  brand.json
  GOAL.md
  ... +3 more
```

## Largest files
- docs/handover/sigs-stage02-pre.csv (253 KB)
- ums-app/src-tauri/Cargo.lock (168 KB)
- ums-app/src-tauri/icons/installer/installer-sidebar.bmp (151 KB)
- ums-app/src-tauri/gen/schemas/windows-schema.json (151 KB)
- ums-app/src-tauri/gen/schemas/desktop-schema.json (151 KB)
- ums-app/src-tauri/icons/icon.icns (123 KB)

## Things to look at first
- Credential-looking files inside the project: .env, docs/dev/ssh-key-2026-10-29.key, docs/dev/ums.key, ums-app/src-tauri/keys/autentico-public.pem. Their contents were NOT read. Make sure they are not shared.
- SERIOUS: credentials are in git: ums-app/src-tauri/keys/autentico-public.pem (tracked by git right now). Anyone with the repository has them. Treat every key and password in those files as leaked and change them, then remove the files from history.
- Data files (may hold personal information, POPIA): docs/handover/sigs-stage02-pre.csv
- No README. The goal and handover documents will have to carry the explanation.
- No tests found.

## Legacy baseline (existing files that break kit rules, for information only)
C02: 41, W01: 12, C11: 2, C04: 2, C03: 1
The commit hook checks only the files you stage. Old files are not blocked until you edit and stage them, and then the rules apply to that file.

# Evidence: key file excerpts (credential-like lines removed, each file cut at 5000 characters)

## FILE: .env.example
```text
# -------------------------------------------------------------------------
# [LOCAL DEV] FileLu S5 test bucket
# For local development only. Production credentials are per-user, issued
# by Autentico after login.
# -------------------------------------------------------------------------
FILELU_ACCESS_KEY=your_filelu_access_key
FILELU_SECRET_KEY=your_filelu_secret_key
FILELU_ENDPOINT=https://eu.s5lu.com
FILELU_REGION=eu-central
FILELU_BUCKET=ums-prod
```

## FILE: ums-app/src-tauri/tauri.conf.json
```text
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "Ubuveil Management System",
  "mainBinaryName": "ums-app",
  "version": "0.2.6",
  "identifier": "com.petro-malamule.ums-app",
  "build": {
    "beforeDevCommand": "npm run dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "app": {
    "windows": [
      {
        "title": "Ubuveil Management System",
        "width": 1024,
        "height": 768,
        "minWidth": 900,
        "minHeight": 600,
        "devtools": true
      }
    ],
    "security": {
      "csp": null
    }
  },
  "bundle": {
    "active": true,
    "targets": ["nsis"],
    "createUpdaterArtifacts": true,
    "publisher": "ATG (Pty) Ltd",
    "windows": {
      "nsis": {
        "installMode": "perMachine",
        "sidebarImage": "icons/installer/installer-sidebar.bmp",
        "headerImage": "icons/installer/installer-header.bmp"
      }
    },
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  },
  "plugins": {
    "updater": {
      "active": true,
      "endpoints": [
        "https://raw.githubusercontent.com/Shaunpetro/ums/updates/latest.json"
      ],
      "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEUyMkYzRkQ3RTQxM0NEQTgKUldTb3pSUGsxejh2NG80ZkxGcjZmVTUrRCtFYTAxK29rOG44MTgvM0lCK0piRWxSZE4ydFdtWHgK",
      "dialog": true
    }
  }
}
```

## FILE: docs/architecture/AUTH-DESIGN.md
```text

# UMS Authentication Architecture

Path: docs/architecture/AUTH-DESIGN.md
Status: Active (Stage 05)
References: AUTHENTICO-API.md, LOCAL-AUTH-STRATEGY.md v3, DEC-002 (superseded), DEC-041, DEC-048, DEC-055, DEC-057, DEC-058
Rules: 15, 20, 25, 32, 39, 41
Author: Petro@ATG
Date: 2026-11-13
Signed off: Shaunpetro (2026-11-13)

---

## 1. Context

Stage 04 closed with the Company Profile modal, `globals.css` palette fix, and workspace-logo feature delivered. The app still authenticates against `MOCK_USERS` in `AuthContext.tsx`.

Stage 05 replaces `MOCK_USERS` with real Autentico-backed authentication across three UMS stages (05a, 05b, 05c) plus a separate Autentico server project (05p).

## 2. Scope split

| Stage | Deliverable | Owner | Ships |
| :--- | :--- | :--- | :--- |
| **05p - Autentico server** | Go IdP at `C:\ums-autentico`, separate repo | Petro | Autentico v0.1.0 |
| **05a - Auth Foundation (UMS)** | Login, RS256 verify, offline-tolerant boot, capability gating | Petro | UMS 0.2.3 |
| **05b - Revocation (UMS)** | Suspension protocol, quarantine uploads, sync_mode in memory | Petro | UMS 0.2.4 |
| **05c - Hardening (UMS)** | Key rotation, monotonic clock, remote wipe, password flows | Petro | backlog |

Rollback granularity is the reason for the split. A bug in 05b must not force reverting 05a.

## 3. Autentico API

The contract is `docs/architecture/AUTHENTICO-API.md`. It is the authority on endpoints, payloads, JWT claims, error codes, data model. This document covers only the UMS client side.

## 4. 05a UMS scope

### 4.1 Backend commands (Rust, `lib.rs`)

Seven commands. All `#[tauri::command] async fn` matching the existing pattern.

**`autentico_login(username, password) -> Result<AuthResponse, String>`**
- `POST {UMS_AUTENTICO_URL}/api/v1/auth/login` with `X-Autentico-API-Version: 1`
- Success: parse response, extract JWT, run `translate_to_user`, verify RS256 signature, `set_credential("autentico_jwt", &jwt)`, store `last_successful_validate_at` (from `server_time`), return `AuthResponse { token, user }`
- Error mapping per `AUTHENTICO-API.md` section 4.1

**`autentico_logout() -> Result<(), String>`**
- `delete_credential("autentico_jwt")`
- Best-effort `POST {url}/api/v1/auth/logout`. Ignore network errors.
- Always returns `Ok(())`

**`autentico_validate() -> Result<ValidateResult, String>`**
- Read `autentico_jwt` from keyring
- `POST {url}/api/v1/auth/validate` with JWT and version header
- Success: cache `server_time` to `last_successful_validate_at` file; return parsed status
- 401: `Err("Session invalid")`
- Network error: `Err("Cannot reach auth server")`

**`autentico_refresh() -> Result<AuthResponse, String>`**
- Read `autentico_jwt` from keyring
- `POST {url}/api/v1/auth/refresh` with JWT and version header
- Success: parse, `translate_to_user`, verify RS256, update keyring, update `last_successful_validate_at`, return `AuthResponse { token, user }`

**`get_cached_jwt() -> Result<Option<String>, String>`**
- Read `autentico_jwt` from keyring. Returns `Ok(None)` if absent.

**`is_jwt_expired(jwt) -> Result<bool, String>`**
- Decode JWT (base64 payload). Check `exp > now`. Returns bool. Does NOT verify signature (that's `verify_jwt`).

**`verify_jwt(jwt) -> Result<JwtClaims, String>`**
- Verify RS256 signature against pinned `autentico-public.pem` embedded in binary
- Verify `aud` claim matches `ums-desktop`
- Verify `iss` claim matches `autentico`
- Return parsed claims or error

Note: `get_cached_jwt`, `is_jwt_expired`, `verify_jwt` are small helpers. Implementation detail.

### 4.2 User shape

Frontend `User` unchanged from Stage 04. `capabilities` computed in Rust, never stored in Autentico.

```ts
interface User {
  id: string;
  name: string;
  role: string;
  org: string;
  orgs: string[];
  dept: string;
  path: string;
  email: string;
  capabilities: string[];
}
```

### 4.3 Role-to-capability mapping (`src-tauri/src/rbac.rs`)

See `rbac.rs` shipped in this stage. Convention: `read:X` / `write:X` matching existing codebase.

`translate_to_user` in `lib.rs`:
```rust
fn translate_to_user(claims: serde_json::Value) -> Result<User, String> {
    let meta = claims.get("user_metadata").ok_or("Missing user_metadata")?;
    let role = meta.get("role").and_then(|v| v.as_str()).ok_or("Missing role")?;
    Ok(User {
        id: claims.get("sub").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        name: meta.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        email: meta.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        role: role.to_string(),
        org: meta.get("org").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        orgs: meta.get("orgs").and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
            .unwrap_or_default(),
        dept: meta.get("de
```

## FILE: docs/architecture/AUTHENTICO-API.md
```text

# Autentico API Specification

Path: docs/architecture/AUTENTICO-API.md
Status: Proposed (Stage 05a kickoff, awaiting sign-off)
References: LOCAL-AUTH-STRATEGY.md, DEC-002 (superseded), DEC-041, DEC-048, DEC-057, AUTH-DESIGN.md
Rules: 15, 20
Author: Petro@ATG
Date: 2026-11-13

This document is the contract between the UMS desktop client and the Autentico identity provider. It defines endpoints, payloads, JWT claim schema, error codes, and data model. Autentico is built to satisfy this spec. UMS is coded against this spec. Any change to this spec requires Pre-Change Discussion (rule 15) and re-sign-off by Shaunpetro.

---

## 1. Overview

Autentico is a LAN-hosted identity provider for the Ubuveil Management System. It runs as a background service on a Windows PC or Raspberry Pi on the local network. It exposes an HTTP API consumed by the UMS desktop client (Tauri). It stores users in SQLite.

Scope: authentication, session validation, refresh, logout, and user lifecycle (create, suspend, revoke, reactivate). Not in scope for 05a: password reset, email verification, multi-factor authentication, user self-service.

## 2. Base URL and transport

- Development / staging: `http://<lan-host>:8080`
- Production: `http://<lan-static-ip>:8080` (LAN-only, not exposed to internet)
- Protocol: HTTP/1.1, JSON request and response bodies, `Content-Type: application/json`
- TLS: not required for Phase 1. LAN-only. Explicitly accepted risk. If the LAN is untrusted, `LOCAL-AUTH-STRATEGY.md` step 5 (Caddy proxy for HTTPS) becomes required. Tracked as decision but not blocking.
- All endpoint paths are prefixed with `/api/v1/`.

## 3. Data model

### 3.1 Users table

```sql
CREATE TABLE users (
  id            TEXT PRIMARY KEY,          -- UUID v4, generated by Autentico
  username      TEXT NOT NULL UNIQUE,      -- lowercase, immutable
  password_hash TEXT NOT NULL,             -- Argon2id encoded string
  status        TEXT NOT NULL,             -- 'active' | 'suspended' | 'revoked'
  suspended_at  TEXT,                      -- ISO 8601 UTC, nullable
  revoked_at    TEXT,                      -- ISO 8601 UTC, nullable
  created_at    TEXT NOT NULL,             -- ISO 8601 UTC
  updated_at    TEXT NOT NULL,             -- ISO 8601 UTC
  user_metadata TEXT NOT NULL              -- JSON string, UMS User shape sans capabilities
);
```

`user_metadata` JSON shape (must match DEC-057):

```json
{
  "name": "Palesa Mokoena",
  "email": "palesa@vscmining.co.za",
  "role": "pa",
  "org": "VSC Mining",
  "orgs": ["VSC Mining"],
  "dept": "Executive",
  "path": "VSC Mining/Executive/Palesa"
}
```

Note: `capabilities` is deliberately NOT stored. It is computed by the UMS Rust client from `role` per `rbac.rs`. Single source of truth.

### 3.2 Revocation log table

```sql
CREATE TABLE revocation_log (
  id          TEXT PRIMARY KEY,            -- UUID v4
  user_id     TEXT NOT NULL REFERENCES users(id),
  action      TEXT NOT NULL,               -- 'suspend' | 'revoke' | 'reactivate'
  reason      TEXT,
  timestamp   TEXT NOT NULL,               -- ISO 8601 UTC
  actor       TEXT                         -- admin username
);
```

Append-only. Used for audit trail (DEC-017). Never deleted.

### 3.3 Server keypair

RS256 keypair generated on first server start, stored at `%PROGRAMDATA%\Autentico\keys\` (Windows) or `/var/lib/autentico/keys/` (Linux):

- `private.pem` - RS256 private key, file permissions locked to service account
- `public.pem` - RS256 public key, served at `GET /api/v1/public-key`

Public key is fetched by UMS client and cached in the binary build (embedded at packaging time, or fetched on first login and pinned to the app config). This resolves flaw #5 and #15.

## 4. Endpoints

All endpoints return JSON. All errors return:

```json
{
  "error": "short_snake_case_code",
  "message": "human readable message"
}
```

Standard HTTP status codes: 200 OK, 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict, 500 Internal Server Error.

### 4.1 POST /api/v1/auth/login

Public. Rate limited to 5 attempts per username per 15 minutes.

**Request:**

```json
{
  "username": "palesa",
[line removed: looks like a credential]
}
```

**Response 200:**

```json
{
[line removed: looks like a credential]
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "username": "palesa",
    "status": "active",
    "user_metadata": { "...": "..." }
  }
}
```

Note: the `user` object does NOT include `capabilities`. UMS computes them from `role` in `user_metadata`.

**Error 401:**

```json
{ "error": "invalid_credentials", "message": "Invalid username or password." }
```

**Error 403 (suspended or revoked):**

```json
{
  "error": "account_suspended",
  "message": "This account is suspended. Contact your administrator.",
  "status": "suspended",
  "suspended_at": "2026-11-15T14:30:00Z"
}
```

*
```

## FILE: docs/architecture/CALENDAR-DESIGN.md
```text

# Stage 06 Pre-Change Discussion: Calendar & Auth Hardening

Path: docs/architecture/CALENDAR-DESIGN.md
Status: Approved (Signed off 2026-11-16)
Author: Petro Malamule (Petro@ATG)
Rules: 15, 20

---

## 1. Context

Stage 05b successfully implemented the 3-phase Auth Revocation protocol. The Auth foundation is 90% complete. 

For Stage 06, we are combining two scopes to save a release cycle:
1. **Auth Hardening (05c):** Finalize the offline grace period and key rotation.
2. **Calendar & Meetings (Stage 06):** Build the first new business feature since the Company Profile.

**Multi-Org Tenancy** is deferred to Phase 2 and logged as `DOC-014`. It is not architectural debt; the backend already supports it.

## 2. Scope 1: Auth Hardening (05c)

1. **Key Rotation Support:**
   At boot/login, the client will fetch the latest public key from `GET /api/v1/public-key`. It will cache this locally. The embedded `autentico-public.pem` becomes a fallback if the network is down.
2. **Offline Mode State:**
   `AuthContext` tracks `isOffline: boolean`. If `validate` fails due to a network error, `isOffline` becomes `true`. `AppShell` shows a blue info banner: "Operating Offline. Last verified {date}."
3. **Monotonic Clock (Skipped):**
   DEC-058 accepted the risk that a user could roll back their Windows clock. Mitigation requires hardware TPM, which is out of scope.

## 3. Scope 2: Calendar & Meetings

### 3.1 Storage Model
The Calendar is a single JSON file per organization, synced via the existing S3 batch sync engine.
**Storage Path:** `{org_id}/shared/calendar/events.json`

**JSON Schema:**
```json
{
  "schema_version": 1,
  "events": [
    {
      "id": "evt-uuid",
      "title": "Board Meeting",
      "description": "Q4 Financial Review",
      "start_time": "2026-11-20T09:00:00Z",
      "end_time": "2026-11-20T11:00:00Z",
      "all_day": false,
      "location": "Main Boardroom",
      "dept": "Executive",
      "created_by": "shadrack",
      "attendees": ["petro", "marshall", "hector"],
      "recurrence": null
    }
  ]
}
```

### 3.2 UI Implementation & Branding
- **Library:** FullCalendar Standard (MIT). 
- **Brand Conformance:** All FullCalendar CSS variables will be mapped to our tokens (e.g., `.fc-event` uses `var(--ubv-brand-gradient)`, backgrounds use `var(--ubv-bg-elevated)`).
- **Department Colors:** Events are color-coded by `dept`. Executive = brand gradient, Finance = `--ubv-success`, HR = `--ubv-warning`, Management = `#4a3b6b`, DevOps = `#6ee7a0`.
- **Routing:** New route `/calendar`. Sidebar nav item `Calendar`.
- **Views:** Month, Week, List.
- **Filters:** Top bar filter for "All / My Events / [Department]".

### 3.3 Team Members (Dynamic)
- We add a new endpoint to Autentico: `GET /api/v1/admin/users`.
- Returns an array of `{ id, username, name, email, dept, role }`.
- UMS fetches this on boot, caches it in React Context, and uses it to populate the Attendee multi-select.
- Attendees are stored in the event JSON as `user_id` (UUID). Names are resolved at render time.

### 3.4 Edit Permissions (The "Clumsy" Rule)
To prevent accidental drag-and-drop chaos, permissions are strictly enforced based on roles.

| Action | Who can do it? |
| :--- | :--- |
| **Create Event** | Anyone with `write:calendar`. `created_by` is set automatically. |
| **Edit / Drag / Delete** | Only if: `created_by === user.id` OR `user.role` in `['super_admin', 'devops_admin']` (Super Users) OR `user.role` in `['pm', 'technical_manager', 'pa']` (Management & Palesa). |
| **View Event** | Everyone with `read:calendar`. |

*Note: Marshall (Finance) and Thapelo (HR) can create and edit their OWN events, but cannot move Hector's Project kickoff or Shadrack's Board Meeting.*

### 3.5 Drag & Drop
- Enabled if the user has Edit permission for that specific event. FullCalendar is passed `editable: true` per event.
- Dragging triggers an optimistic local update and a `write_calendar` sync to S3.

### 3.6 Export
- A "Download .ics" button on the Event Details modal. Uses the MIT-licensed `ics` npm package to generate standard calendar files for phone/Outlook.

## 4. Rollback Contract

| Stage | Pre-tag | Revert |
| :--- | :--- | :--- |
| 06 | `app-v0.2.5` | `git reset --hard app-v0.2.5` |

---
*Signed: Shaunpetro     Date: 2026-11-16*
```

---

### The Roadmap to Complete Stage 06

Since this is a larger stage, we will break the coding into three distinct turns:

**Turn 1: Autentico & Rust Backend**
- Add `GET /api/v1/admin/users` to the Go server.
- Add `read_calendar` and `write_calendar` commands to `lib.rs`.
- Add `read:calendar` and `write:calendar` to `rbac.rs`.

**Turn 2: Auth Hardening (05c)**
- Update `lib.rs` to fetch the public key on boot.
- Add `isOffline` to `AuthContext.tsx` and the blue banner to `AppShell.tsx`.

**Turn 3: Calendar Frontend**
- Install `@fullcalendar/react` and `ics`.
- Build `Calendar.t
```

## FILE: docs/architecture/DECISIONS.md
```text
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

**Decision:** IT support pings write a JSON payload to `ums/orgs/{org-
```

## FILE: docs/architecture/LOCAL-AUTH-STRATEGY.md
```text
# UMS Local Authentication & Offboarding Strategy

Path: docs/architecture/LOCAL-AUTH-STRATEGY.md
Status: Active (Stage 05)
Supersedes: v2 (which had a startup-blocking validate), v1 (Planned Phase 4)
References: AUTHENTICO-API.md (contract), DEC-002 (superseded), DEC-041, DEC-048, DEC-057, DEC-058, AUTH-DESIGN.md
Rules: 15, 20
Last updated: 2026-11-13

---

## 1. Overview

Autentico is a LAN-hosted Go identity provider on a Windows PC. It exposes an HTTP API. The contract is defined in `docs/architecture/AUTHENTICO-API.md`.

- **Server OS:** Windows 10/11
- **Runtime:** Go binary, single executable, no external dependencies
- **Network:** LAN-only, `http://<lan-ip>:8080`. Not exposed to public internet.
- **Database:** SQLite, embedded, WAL mode
- **Client:** UMS Tauri app, on the same LAN
- **Keypair:** RS256 signing keys at `%PROGRAMDATA%\Autentico\keys\`, permissions locked to the service account
- **Repo:** `C:\ums-autentico` (separate from UMS). Own handover chain. Own release cadence.
- **Host:** the current Windows PC (Petro's machine). Uptime matters for new logins only, not for existing sessions.

## 2. Token Strategy

- **Algorithm:** RS256 JWT
- **TTL:** 30 days from issue
- **Sliding renewal:** refresh issues new JWT with fresh `iat`/`exp`. Old JWT remains valid until natural expiry.
- **Claim schema:** see `AUTHENTICO-API.md` section 5
- **Storage:** OS keyring only (DEC-041). Never `localStorage`, never files.
- **Local signature verification:** in 05a. RS256 public key pinned at UMS build time (embedded in binary as `autentico-public.pem`). Every local JWT check validates the signature before trusting the claims. Rejects forged tokens (loophole L2).
- **Re-authentication:** after JWT `exp` (30 days from last issue), user must log in again, which requires Autentico reachable.

## 3. Boot Sequence (offline-tolerant)

The core of the offline-trust strategy (DEC-058):

1. Read JWT from keyring. If absent, user must log in (needs Autentico).
2. **Verify RS256 signature** against pinned public key. Invalid = fail login.
3. **Local expiry check:** `exp > now`. Expired = user must log in (needs Autentico).
4. **Clock-tamper guard:** if `now_local - last_successful_validate_at > 30 days`, user must log in (needs Autentico). Mitigates L3 partially.
[line removed: looks like a credential]
6. **Best-effort background validate** fires. Success updates `sync_mode` and `last_successful_validate_at`. Failure (Autentico unreachable) is silent - user keeps working.

The critical consequence: existing users work offline for up to 30 days. Only new logins and expired-token users need Autentico.

## 4. Client Check Cadence

- **On boot:** local checks as above. Background validate best-effort.
- **While running:** `validate` every 6 hours.
- **On network reconnect:** `validate` immediately.
- **Manual:** user can trigger via Help > "Check session status".

Failed validate while running is silent. Suspension or revocation status, when returned, applies the protocol in section 5.

## 5. Offboarding (Staged Revocation)

Driven by `users.status` column in Autentico's SQLite DB.

### Phase 1: Active
- Bidirectional sync.

### Phase 2: Suspended (48-hour grace from `suspended_at`)

- **Server:** admin calls `POST /api/v1/admin/users/:id/suspend`. `users.status='suspended'`, `suspended_at=now()`. `validate` returns `{"status":"suspended","suspended_at":"..."}`.
- **Client:** `sync_mode` in Rust process memory = `upload_only`. Downloads blocked at watcher level.
- **48-hour clock:** measured from `suspended_at` server timestamp, not client detection. If a user does not launch UMS until 3 days after suspension, `validate` returns `revoked` immediately.
- **Quarantine strategy (loophole mitigation):** queued uploads are sorted by file mtime vs `suspended_at`:
  - `mtime < suspended_at` -> normal path `{org}/users/{user}/...`
  - `mtime >= suspended_at` -> quarantine path `{org}/suspended_uploads/{user}/{YYYY-MM-DD}/{filename}`
  - Downloads during blind window logged to `{org}/audit/downloads/` with timestamps.
- **Admin action required:** review quarantine path, promote legitimate work or delete. Not automatic.

### Phase 3: Revoked (frozen)

- **Server:** admin calls `POST /api/v1/admin/users/:id/revoke`, OR 48h elapsed since `suspended_at` (Autentico auto-transitions). `validate` returns `{"status":"revoked","revoked_at":"..."}`. `refresh` returns 403.
- **Client:** sync engine stops entirely. Watcher killed. S3 uploads blocked. Banner "Device Revoked - Contact Admin".
- **Recovery:** only via `POST /api/v1/admin/users/:id/reactivate`.

### Data structures
- `users.status` column: `active` / `suspended` / `revoked`
- `users.suspended_at`, `users.revoked_at`
- `revocation_log` table (append-only audit)
- `revoked_tokens` table (`jti` blacklist, TTL-evicted)
- No `revoked.json` file (v1 had
```

## FILE: docs/backlog/BACKLOG.md
```text
# Documentation Debt Register

Path: docs/backlog/BACKLOG.md
Rule: 18

All TODOs, deferred items, and known gaps live here. Never in code comments. Each entry has ID, description, blocking-status, owner.

---

## Format

`[ID] - [description] - [blocking: yes/no] - [owner] - [date added]`

---

## Open items

None yet.

---

## Resolved items

None yet.

### DOC-004: Handover Section 12 omissions for shared infrastructure

- **Description:** Stage 04 handover Section 12 lists only `AuthContext.tsx` and `CompanyProfile.tsx`. Missing from Section 12: `AppShell.tsx` (touched per Section 5 S04-T04) and `ums-app/src/styles/globals.css`, which every component imports and which defines all `--ubv-*` tokens plus `.glass-panel`, `.modal-overlay`, `.modal-content`, `.modal-header`, `.modal-title`, `.modal-close`, `.form-group`, `.form-input`, `.action-btn`, `.outline-btn`, `.text-btn`, `.badge`, `.marker`, `.flex-between`, `.spin`. `globals.css` has been missing from every handover going back to Stage 01. Stage 04's SIG-2 for `CompanyProfile.tsx` is stale (180 declared vs ~745 actual). Every `*Modal*.tsx` file also missing from Section 12: `AddCompanyModal.tsx`, `FileLuSetupModal.tsx`, `FileViewerModal.tsx`, `HelpModal.tsx`, `SyncSetupModal.tsx`.
- **Blocking:** yes - any future modal, token, or theme work will repeat the bug class fixed in this pass until base stylesheet and modal files are documented.
- **Owner:** Petro@ATG

### DOC-005: Modal z-index inconsistency

- **Description:** `SyncSetupModal.tsx` uses `zIndex: 9999` on its overlay. All other modals (`AddCompanyModal`, `CompanyProfile`, `FileLuSetupModal`, `HelpModal`, `FileViewerModal`) use `zIndex: 99999`. Today they do not render concurrently so the difference is invisible, but any future flow that opens one on top of another (for example, a help prompt from the sync setup screen) will render below it. Consolidate to a single token (proposed: `--ubv-z-modal` in `globals.css` set to `99999`, or a `.modal-overlay` rule that sets z-index and drops the inline override everywhere) at a stage boundary.
- **Blocking:** no
- **Owner:** Petro@ATG

### DOC-004: Handover Section 12 omissions for shared infrastructure

- Description: Stage 04 handover Section 12 lists only `AuthContext.tsx` and `CompanyProfile.tsx`. Missing: `AppShell.tsx` (touched per Section 5 S04-T04), `AppShell.css`, and `ums-app/src/styles/globals.css`, which every component imports and which defines all `--ubv-*` tokens plus `.glass-panel`, `.modal-overlay`, `.modal-content`, `.modal-header`, `.modal-title`, `.modal-close`, `.form-group`, `.form-input`, `.action-btn`, `.outline-btn`, `.text-btn`, `.badge`, `.marker`, `.flex-between`, `.spin`. `globals.css` has been missing from every handover going back to Stage 01. Stage 04's SIG-2 for `CompanyProfile.tsx` is stale (declared 180, actual ~745). Every `*Modal*.tsx` file was also missing from Section 12.
- Blocking: yes - any future modal, token, or theme work will repeat the bug class fixed this session until the base stylesheet and modal files are in Section 12.
- Owner: Petro@ATG

### DOC-005: Modal z-index inconsistency

- Description: `SyncSetupModal.tsx` uses `zIndex: 9999` on its overlay. All other modals use `zIndex: 99999`. Currently invisible (modals do not render concurrently), but any future stacked-modal flow (help prompt from sync setup, for example) will render below. Consolidate to a shared rule on `.modal-overlay` at a stage boundary; drop the inline override everywhere.
- Blocking: no
- Owner: Petro@ATG

### DOC-006: DEC log inconsistency on Autentico

- Description: DEC-002 ("Authentication = Autentico") is not marked SUPERSEDED, but `docs/architecture/LOCAL-AUTH-STRATEGY.md` states it supersedes DEC-002's cloud-VPS aspect, and DEC-048 ("Local On-Premise Auth & Staged Revocation") is the operative locked decision. DEC-002 should be marked SUPERSEDED with a reference to DEC-048 and LOCAL-AUTH-STRATEGY.md. This is a DEC log edit (rule 20 stage-boundary change), needs sign-off.
- Blocking: yes for Stage 05 kickoff, so the auth work references the right decisions without ambiguity.
- Owner: Shaunpetro (sign-off) + Petro@ATG (edit)

### DOC-007: Stage 04 Section 12 format is partial

- Description: Rule 39 requires SIG-1 through SIG-4 on every Section 12 entry. Existing handovers use SIG-1 and SIG-2 only. Not urgent, but handovers cannot be used for post-merge file-identity verification per rule 39's intent until SIG-3 (last commit) and SIG-4 (first + last line) are populated. Fix when Section 12 is backfilled in A3.
- Blocking: no
- Owner: Petro@ATG

### DOC-004: Handover Section 12 omissions for shared infrastructure

- **Description:** Stage 04 handover Section 12 lists only `AuthContext.tsx` and `CompanyProfile.tsx`. Missing: `AppShell.tsx` (touched per Section 5 S04-T04), `AppShell.css`, and `ums-app/src/styles/globals.css` - which every component imports and which
```

## FILE: docs/dev/DEV-GUIDE.md
```text

# UMS Developer Guide (CONFIDENTIAL - DO NOT COMMIT)

Path: docs/dev/DEV-GUIDE.md
Status: GITIGNORED - contains real keys
Rules: 4, 24, 40
Last updated: 2026-11-06

---

## 1. Prerequisites

- Windows 10 or 11 (Phase 1 is Windows-only per DEC-013)
- Cursor IDE with built-in terminal
- Git (`git --version` must return 2.x)
- PowerShell 7+ (`pwsh --version`)

## 2. Tool installation

```powershell
winget install --id Git.Git
winget install --id Inkscape.Inkscape
winget install --id ImageMagick.ImageMagick
winget install --id OpenJS.NodeJS.LTS
winget install --id Rustlang.Rustup
```

After install, verify in a fresh terminal:

```powershell
git --version
& "C:\Program Files\Inkscape\bin\inkscape.exe" --version
magick --version
node --version
npm --version
cargo --version
```

Tauri CLI:
```powershell
cargo install tauri-cli --version "^2"
```

## 3. Repository setup

```powershell
cd "E:\Creative Cloud\Design\2026\atg\Dev"
git clone https://github.com/Shaunpetro/ums.git
cd ums
git checkout stage/02-installer-updates
```

## 4. External service accounts

| Service | URL | Signup notes |
| :--- | :--- | :--- |
| FileLu S5 | https://filelu.com | Free 100 GB via developer program, standard free tier active |
| Resend | https://resend.com | Free 3,000/month permanent |
| GitHub | https://github.com | **Repo is Public** for unlimited free CI minutes |
| Autentico | Local LAN | Deferred to Phase 4. Will run on a local Windows PC or Raspberry Pi. |

## 5. Key storage (REAL VALUES)

**FileLu S5**
[REAL] FILELU_ACCESS_KEY = fk_hj107oyub6
[REAL] FILELU_SECRET_KEY = qny28u8ZR1Pqzh0N3lLn9SpkAWQ0JUx4
[REAL] FILELU_ENDPOINT = https://eu.s5lu.com
[REAL] FILELU_REGION = eu-central
[REAL] FILELU_BUCKET = ums-prod
[REAL] FILELU_API_NAME = VSHAD
[line removed: looks like a credential]
*Acquired: 2026-10-29 from FileLu My Account > WebDAV/API section*

**Resend**
[line removed: looks like a credential]
[REAL] RESEND_FROM_EMAIL = shaun.p.mckoy@gmail.com
*Acquired: 2026-10-29 from https://resend.com/api-keys*

**Tauri Updater Signing Keypair**
Private key file: `C:\Users\Petro Malamule\.tauri\ums.key`
[line removed: looks like a credential]
*Note: The public key is committed in `tauri.conf.json`. The private key and password are stored as GitHub Actions secrets (`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).*

**Never paste real values above into chat, email, GitHub issues, or any file that will be committed.**

## 6. Local dev environment

```powershell
Copy-Item .env.example .env
```
Fill in the `[LOCAL DEV]` variables from section 5 above. Leave `[VPS SERVER]` sections commented out locally.

Run the app:
```powershell
cd ums-app
cargo tauri dev
```

## 7. Build and package

```powershell
cd "E:\Creative Cloud\Design\2026\atg\Dev\Ubuveil UMS"
.\scripts\build-local.ps1
```
Output: `ums-app\src-tauri\target\release\bundle\nsis\`

## 8. Release pipeline

1. Ensure local build passes (`.\scripts\build-local.ps1`).
2. Bump version in `tauri.conf.json` and `Cargo.toml`.
3. Commit and push to `stage/02-installer-updates`.
4. Tag and push: `git tag app-v0.x.x && git push origin app-v0.x.x`.
5. GitHub Actions builds the installer, signs it, uploads to Releases, and pushes `latest.json` to the `updates` branch.
6. Installed apps auto-update on next launch.

## 9. Troubleshooting

- **rsvg-convert not found:** Not shipped with Inkscape 1.4. Use `assets/render.ps1` which calls `inkscape.exe` directly.
- **Tray-32.png export fails:** Inkscape 1.4 CLI race. `assets/render.ps1` includes `--batch-process` to fix this.
- **AWS CLI not found:** We don't use the AWS CLI. FileLu S5 connections are tested directly in the Tauri app using the Rust `aws-sdk-s3` crate.

## 10. Icon & Branding Maintenance

If the SVGs in `assets/source/` are updated, the app icons must be regenerated.

```powershell
cd "E:\Creative Cloud\Design\2026\atg\Dev\Ubuveil UMS\ums-app"
cargo tauri icon "E:\Creative Cloud\Design\2026\atg\Dev\Ubuveil UMS\assets\source\app\icon.svg"
```

This regenerates all `.ico`, `.icns`, and `.png` files in `src-tauri/icons/`.

## 11. Rotation and revocation

| Key | Who can rotate | Frequency |
| :--- | :--- | :--- |
| FileLu access key | Petro@ATG | On compromise, or annually |
| Resend API key | Petro@ATG | On compromise |
| Tauri Signing Key | Petro@ATG | On compromise. **Warning:** Rotating this breaks auto-updates for all existing clients. |
```

### 4. Build and Release `v0.1.10`
1. Save the `DEV-GUIDE.md` file.
2. Run `.\scripts\build-local.ps1` to ensure the new icons compile.
3. Commit and tag:
```powershell
git add .
git commit -m "chore: update branding assets and dev guide, bump to 0.1.10"
git push origin stage/02-installer-updates

git tag app-v0.1.10
git push origin app-v0.1.10
```

Wait for the GitHub Action to turn green, and your installed
```

## FILE: docs/dev/README.md
```text
# Developer Guide - Public README

Path: docs/dev/README.md
Committed: yes (this file only)

---

## What lives in this folder

- `README.md` (this file) - committed. Explains how to get the real guide.
- `DEV-GUIDE.md` - **gitignored**. Contains real API keys, passwords, SSH keys, and service credentials. Never committed.

---

## How to get the real DEV-GUIDE.md

The full developer guide (`docs/dev/DEV-GUIDE.md`) is shared out-of-band via a secure channel. It is never in the repository, never in chat, never emailed as plaintext.

**Request via one of:**

1. **1Password shared vault** (preferred) - ask Petro@ATG for an invitation.
2. **Bitwarden organization** (alternative) - ask Petro@ATG for an invitation.
3. **Encrypted archive** sent via Signal / encrypted email if 1Password / Bitwarden are unavailable.

The guide contains all real values. This README does not.

---

## What the DEV-GUIDE.md contains

The guide is structured in 10 sections (per founding handover section 14):

1. Prerequisites (Windows version, Cursor version, git version)
2. Tool installation (Inkscape, ImageMagick, Node.js, Rust, Tauri CLI)
3. Repository setup (`git clone`, branch checkout)
4. External service accounts (Gozunga, VPS provider, Resend)
5. Key storage (all real keys with acquisition notes)
6. Local dev environment (`.env` file locations, how to run the app)
7. Build and package (Tauri build commands, MSIX packaging)
8. Deployment (VPS setup, bucket setup)
9. Troubleshooting (common issues, escalation contact)
10. Rotation and revocation (how to rotate each key, who has authority)

---

## What the `.env.example` template shows

The `.env.example` at repo root is the public, committed reference for what environment variables exist. Every variable is annotated with where it lives:

- `[LOCAL DEV]` - goes in `.env` at repo root, gitignored
- `[APP RUNTIME]` - supplied by Autentico at login, not in `.env`
- `[VPS SERVER]` - goes in `~/autentico/.env` on the VPS
- `[DEV MACHINE]` - goes in `~/.ssh/`, never `.env`

If you need a variable that isn't in `.env.example`, propose it in chat first (rule 19 dependency sign-off) and it will be added to the template.

---

## Rules

- Rule 4: No secrets in repo.
- Rule 24: `docs/dev/DEV-GUIDE.md` is gitignored. `docs/dev/README.md` (this file) is committed.
- Rule 40: Every new dependency requires a sign-off entry in the current handover before it enters the repo.

---

## Copyright

Ubuveil Apps (c) 2025/6 by Petro@ATG
Company: ATG DesEng (PTY) LTD
Contact: https://wa.me/27813877744
```

## FILE: docs/handover/00-founding.md
```text

# Ubuveil Management System - Founding Handover

**Stage:** 00
**Slug:** founding
**Date:** 2026-10-28
**Author:** Petro Malamule (Petro@ATG)
**Git branch:** main (initial commit, no merge yet)
**Rules version active:** 2.0
**Supersedes:** N/A - this is the founding document.

---

## 1. Stage Metadata

- **Project:** Ubuveil Management System (UMS)
- **Developer:** Petro Malamule
- **GitHub:** shaunpetro
- **Email:** petrographics.adm@gmail.com
- **Company:** ATG DesEng (PTY) LTD
- **Copyright:** Ubuveil Apps (c) 2025/6 by Petro@ATG
- **Developer WhatsApp:** https://wa.me/27813877744
- **Root folder:** `E:\Creative Cloud\Design\2026\atg\Dev\Ubuveil UMS`
- **Stack:** Tauri 2.x (Rust) + React 18 (TypeScript) + S3-compatible storage (Gozunga) + Autentico IdP + Resend email
- **Target platform (Phase 1):** Windows 10/11 only
- **IDE:** Cursor (with built-in terminal)

---

## 2. Prior Handover Reference

N/A - founding document. All subsequent handovers must reference this file by filename and commit hash in their section 2.

---

## 3. Where the Project Started

UMS began as a design conversation about a local-first CRM/CSM/project management platform for ATG DesEng (PTY) LTD, with the goal of selling it to external companies later. The initial brief was file sharing with role-based access; the target state is a full dashboard for tenders, invoices, tasks, reports, and project workflows. The founding question was whether a local-first desktop app could combine with cloud storage as the source of truth. That question was answered yes across 10 design conversations, and the architecture below is the result. No code, no infrastructure, and no accounts existed before this handover.

---

## 4. Where the Project Is Now

Nothing is built. This handover creates the documentation spine: rules, decision log, handover format, fail-safe protocol, asset framework, and the first stage plan. The repository `shaunpetro/ums` is created but contains only these documents. No external services are provisioned. No cloud storage bucket exists. No VPS exists. No email provider account exists. Everything is ready to begin Stage 00 - Infrastructure.

---

## 5. What Was Done This Stage

- `S00-T01`: Full architecture defined across 10 design conversations. See section 9.
- `S00-T02`: 43 absolute rules written (v2.0). See `docs/rules/RULES.md`.
- `S00-T03`: Documentation directory structure defined. See section 10.
- `S00-T04`: Handover format defined - 12 fixed sections. See section 10.
- `S00-T05`: Fail-safe alignment protocol defined - 4-signature verification. See section 11.
- `S00-T06`: Git branching model defined. See section 10 and rule 12.
- `S00-T07`: Six structural loops identified and closed. See decisions DEC-017 through DEC-022.
- `S00-T08`: Ten Tier-1 and Tier-2 gaps identified and resolved. See decisions DEC-001 through DEC-026.
- `S00-T09`: Asset framework defined - source-first SVG, kebab-case, generation commands. See `docs/handover/00a-assets.md`.
- `S00-T10`: Placeholder key conventions locked. See section 13.
- `S00-T11`: DEV-GUIDE.md structure defined (gitignored, contains real keys). See section 14.

---

## 6. Known Bugs Not Fixed

None. No code exists yet.

---

## 7. Current Workings

At the time of writing:

- **Open branches:** none (only `main` exists after first commit).
- **Uncommitted changes:** none after this handover is committed.
- **Pending decisions:** none. All Tier-1 and Tier-2 decisions locked per section 9.
- **Blocked items:** Stage 00 Phase 0.2 (cloud provisioning) is blocked pending placeholder key shapes from user.

---

## 8. Next Steps

1. `S00-N01`: User runs local setup commands (folder structure, tool verification). See stage 00 kickoff.
2. `S00-N02`: User commits founding handover to `main`.
3. `S00-N03`: User creates `stage/00-infrastructure` branch.
4. `S00-N04`: User provides placeholder key shapes for the 6 keys in section 13.
5. `S00-N05`: Provision Gozunga bucket `ums-prod` + IAM keys per DEC-001.
6. `S00-N06`: Provision VPS for Autentico per DEC-002.
7. `S00-N07`: Provision Resend account + verify domain per DEC-003.
8. `S00-N08`: Write `docs/dev/DEV-GUIDE.md` (gitignored) with real keys.
9. `S00-N09`: Write Stage 00 completion handover `01-stage-00-infrastructure.md`.
10. `S00-N10`: Merge `stage/00-infrastructure` to `main` via squash merge.

---

## 9. Decision Log

All decisions locked unless Pre-Change Discussion (rule 15) initiated and signed off by Shaunpetro.

- **DEC-001: Primary storage = Gozunga.** 100GB/month free, S3-compatible. Single bucket `ums-prod`, prefix-isolated tenants. Versioning enabled. Alternatives rejected: FileLu (developer program delays), Cloudflare R2 (10GB too small).
- **DEC-002: Authentication = Autentico.** Single Go binary + SQLite, self-hosted on one VPS. Alternatives rejected: Authelia (forward-auth not standalone IdP), Keycloak (500MB+ RA
```

## FILE: docs/handover/00a-assets.md
```text
# UMS Asset Specification - Companion to Founding Handover

Path: docs/handover/00a-assets.md
References: 00-founding.md
Rules active: 41, 42, 43
Last updated: 2026-10-28 (rev 2 - brand tokens corrected to official palette)

---

## Section 1: Asset categories and ownership

- **App shell assets** (Stage 01): app icon, tray icon, installer graphics. Owned by Stage 01 handover.
- **Branding assets** (Stage 02): wordmarks (horizontal + vertical, color + white), favicon, login bg, email header. Owned by Stage 02 handover.
- **UI illustrations** (Stage 02+): empty states, error states, onboarding. Owned by the stage that introduces the feature they support.
- **Icon sets** (Stage 02+): notification icons, file-type icons, widget icons. Owned by the stage that introduces the corresponding feature.
- **Documentation illustrations** (non-blocking): README banner, architecture diagrams. Owned by whoever writes the docs.

---

## Section 2: Official brand source files

Four official SVGs supplied by Petro Malamule (Adobe Illustrator exports). All committed under `assets/source/branding/`. Cleanup rule: unused style classes removed, empty `<g>` layers removed, `enable-background` inline style removed, viewBox preserved.

| File | viewBox | Use |
| :--- | :--- | :--- |
| `logo-horizontal-color.svg` | `171.23 40.27` | Horizontal wordmark, colored gradient. Dark backgrounds, hero contexts. |
| `logo-horizontal-white.svg` | `168.3 37.14` | Horizontal wordmark, white. Dark backgrounds, neutral contexts. |
| `logo-vertical-color.svg` | `73.7 73.7` | Vertical mark + wordmark, colored gradient. Splash, large icon contexts. |
| `logo-vertical-white.svg` | `73.7 73.7` | Vertical mark + wordmark, white. Splash on dark, large icon contexts. |

---

## Section 3: Design system (rev 2 - official brand palette)

### Brand palette

| Token | Value | Source |
| :--- | :--- | :--- |
| `--ubv-brand-gradient-start` | `#EB6F65` (coral) | Official logo gradient stop 0 |
| `--ubv-brand-gradient-end` | `#F5AB82` (peach) | Official logo gradient stop 1 |
| `--ubv-brand-dark` | `#9B4122` (dark brown) | Unused Illustrator swatch, reserved for light-mode logo if needed |
| `--ubv-brand-green` | `#2BB673` | Unused Illustrator swatch, reserved for secondary accent |
| `--ubv-brand-white` | `#FFFFFF` | Official logo white fills |

### Warm low-strain neutrals (blue-light reduced, long-session ergonomics)

| Token | Value | Use |
| :--- | :--- | :--- |
| `--ubv-bg-dark-primary` | `#17151a` | App background, dark mode |
| `--ubv-bg-dark-elevated` | `#1f1d24` | Elevated surfaces, dark mode |
| `--ubv-bg-light-primary` | `#f7f4ee` | App background, light mode (warm off-white) |
| `--ubv-text-on-dark` | `#e8e4dd` | Body text on dark backgrounds |
| `--ubv-text-on-light` | `#241f18` | Body text on light backgrounds |
| `--ubv-text-muted-dark` | `#a6a19a` | Secondary text on dark backgrounds |
| `--ubv-text-muted-light` | `#6b655c` | Secondary text on light backgrounds |
| `--ubv-border-dark` | `rgba(255, 255, 255, 0.08)` | Hairline borders on dark |
| `--ubv-border-light` | `rgba(36, 31, 24, 0.08)` | Hairline borders on light |

All neutrals have red > blue in their RGB components. No cold blues anywhere in the neutral palette. This is the low-eye-strain constraint.

### Glassmorphism tokens

| Token | Value |
| :--- | :--- |
| `--ubv-glass-dark-bg` | `rgba(23, 21, 26, 0.55)` |
| `--ubv-glass-dark-blur` | `blur(24px) saturate(140%)` |
| `--ubv-glass-dark-border` | `1px solid rgba(255, 255, 255, 0.1)` |
| `--ubv-glass-dark-shadow` | `0 8px 32px rgba(0, 0, 0, 0.4)` |
| `--ubv-glass-light-bg` | `rgba(247, 244, 238, 0.6)` |
| `--ubv-glass-light-blur` | `blur(24px) saturate(140%)` |
| `--ubv-glass-light-border` | `1px solid rgba(36, 31, 24, 0.08)` |
| `--ubv-glass-light-shadow` | `0 8px 32px rgba(36, 31, 24, 0.08)` |

Card pattern: `background: var(--ubv-glass-dark-bg); backdrop-filter: var(--ubv-glass-dark-blur); border: var(--ubv-glass-dark-border); box-shadow: var(--ubv-glass-dark-shadow); border-radius: 12px;`

### Typography

| Token | Value |
| :--- | :--- |
| `--ubv-font-family` | `"Inter Variable", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif` |
| `--ubv-font-weight-regular` | `400` |
| `--ubv-font-weight-medium` | `500` |
| `--ubv-font-weight-semibold` | `600` |
| `--ubv-font-size-body` | `15px` |
| `--ubv-font-size-caption` | `13px` |
| `--ubv-font-size-heading` | `24px` |
| `--ubv-line-height-body` | `1.6` |

Inter is chosen for open apertures, tall x-height, and UI-length reading comfort.

### Geometry

| Token | Value |
| :--- | :--- |
| `--ubv-radius-card` | `12px` |
| `--ubv-radius-input` | `8px` |
| `--ubv-radius-pill` | `999px` |
| `--ubv-space-unit` | `4px` (scale: 1, 2, 3, 4, 6, 8, 12, 16 units = 4px to 64px) |

### Mode default

**Dark mode is the default.** Rationale: warm-dark glassmorphism is the long-session ergonomic opti
```

## FILE: docs/handover/01-stage-01-ui-shell.md
```text
# UMS - Stage 01 UI Shell Handover

**Stage:** 01
**Slug:** ui-shell-and-storage
**Date:** 2026-11-02
**Author:** Petro Malamule (Petro@ATG)
**Git branch:** `stage/01-ui-shell`
**Rules version active:** 2.0
**Supersedes:** `00-founding.md` (for active development)

---

## 1. Stage Metadata

- **Project:** Ubuveil Management System (UMS)
- **Developer:** Petro Malamule
- **GitHub:** shaunpetro
- **Root folder:** `E:\Creative Cloud\Design\2026\atg\Dev\Ubuveil UMS`
- **Target platform (Phase 1):** Windows 10/11 only
- **Stack:** Tauri v2 (Rust) + React 18 (TypeScript) + Vite + Lucide Icons + React Router

---

## 2. Prior Handover Reference

- **Previous:** `00-founding.md` (establishing the architecture, rules, and asset framework).

---

## 3. Where the Project Started

Stage 00 was dedicated to setting up the documentation, choosing the stack (Tauri + React), fixing the asset pipeline, and starting the Oracle Cloud VPS script for the Autentico authentication server. The UI was non-existent.

---

## 4. Where the Project Is Now

The Tauri desktop application is successfully compiled and running natively. The entire UI shell is built using our warm-dark glassmorphism design tokens. We have fully implemented the routing and the 6 major pipeline views (Dashboard, Storage, Clients, Tenders, Invoices, Projects, Tasks) using mocked data, except for Storage which is fully wired to the FileLu S3 backend.

---

## 5. What Was Done This Stage

- `S01-T01`: Scaffolded the Tauri v2 + React (TypeScript) app inside the `ums-app` folder.
- `S01-T02`: Installed `react-router-dom` for routing and `lucide-react` for icons.
- `S01-T03`: Mapped the design tokens into `src/styles/globals.css` (including custom scrollbars and responsive grids).
- `S01-T04`: Built the `AppShell` layout with the sidebar, topbar, dynamic search placeholders, and theme toggle (with localStorage persistence).
- `S01-T05`: Built all 6 pipeline views with mocked data (Dashboard, Clients, Tenders, Invoices, Projects, Tasks).
- `S01-T06`: Integrated FileLu S3 backend using `aws-sdk-s3` in Rust.
- `S01-T07`: Implemented `upload_file`, `list_files`, `create_folder`, `delete_object`, `get_share_url`, and `download_file`.
- `S01-T08`: Created `UploadContext.tsx` to handle global background uploads. Users can navigate between tabs without cancelling uploads.
- `S01-T09`: Built the right-side Details panel in Storage showing file metadata, dynamic file-type icons/colors, and local download capability.
- `S01-T10`: Fixed multiple S3 quirks (chunked encoding rejection, trailing slash concatenation, duplicate folders).

---

## 6. Known Bugs Not Fixed

- **Share Link Premium Wall:** FileLu's free tier blocks S3 pre-signed URLs. The UI catches the error gracefully and advises the user to download locally instead. This will be superseded by UMS API sharing in a later stage.
- **Oracle VPS:** The `oci compute instance launch` script is still running in the background. Autentico is not yet deployed.

---

## 7. Current Workings

- **Open branches:** `stage/01-ui-shell`.
- **Uncommitted changes:** None (assuming the commit command below is run).
- **Pending decisions:** The exact folder structure for the Local Sync Agent (`E:\UMS_Sync`).

---

## 8. Next Steps

1. `S01-N01`: Implement the Local Folder Watcher using the `notify` Rust crate.
2. `S01-N02`: Create a First-Run setup Modal in React to let users choose their Sync Folder path.
3. `S01-N03`: Configure `tauri-plugin-updater` to pull updates from GitHub Releases.
4. `S01-N04`: Build the production `.msi` installer.
5. `S01-N05`: Install on the 3 primary PCs.

---

## 9. Decision Log

- **DEC-034: Global Upload Context.** React Context is used to hold the upload queue so navigating between tabs does not cancel or hide active uploads.
- **DEC-035: Async Background Uploads.** Rust uses `tokio::spawn` for uploads. React does not freeze during large file transfers.
- **DEC-036: Native Downloads.** Because FileLu blocks presigned URLs on the free tier, `download_file` writes directly to the user's Windows `Downloads` folder via `app.path().download_dir()`.
- **DEC-037: Dynamic File Icons.** File icons are colored based on extension (PDF=Red, Word=Blue, Excel=Green, Images=Purple). Company folders are Gold, Departments are Blue, Standard folders are Gray.

---

## 10. Dependency Inventory

| Dependency | Version | Purpose |
| :--- | :--- | :--- |
| Tauri | 2.x | Desktop shell |
| React | 18.x | UI framework |
| React Router DOM | 6.x | Routing |
| Lucide React | 0.x | Icons |
| Vite | 5.x | Frontend build tool |
| AWS SDK for Rust | 1.x | S3 / FileLu connection |
| Tokio | 1.x | Async runtime for uploads |
| Chrono | 0.4 | Timestamp logging |
| tauri-plugin-dialog | 2.x | Native file pickers |
| tauri-plugin-opener | 2.x | (Default Tauri dependency) |

---

## 11. Rollback Contract

To rollback this stage, run:
```

## FILE: docs/handover/03-stage-03-branding-tray.md
```text
# UMS - Stage 03 Handover

**Stage:** 03
**Slug:** branding-tray-it-support
**Date:** 2026-11-06
**Author:** Petro Malamule (Petro@ATG)
**Git branch:** `stage/02-installer-updates`
**Rules version active:** 2.0
**Supersedes:** `01-stage-01-ui-shell.md` (for active development)

---

## 1. Stage Metadata

- **Project:** Ubuveil Management System (UMS)
- **Developer:** Petro Malamule
- **GitHub:** shaunpetro
- **Root folder:** `E:\Creative Cloud\Design\2026\atg\Dev\Ubuveil UMS`
- **Target platform (Phase 1):** Windows 10/11 only
- **Stack:** Tauri v2 (Rust) + React 18 (TypeScript) + Vite

---

## 2. Prior Handover Reference

- **Previous:** `02-stage-02-installer-updates.md` (established CI/CD, NSIS, and auto-updater).

---

## 3. Where the Project Started

At the end of Stage 02, the app successfully built, signed, and auto-updated via GitHub Releases. However, it used default Tauri icons, crashed if FileLu API limits were hit, lacked a system tray, and had no way for users to report issues to IT.

---

## 4. Where the Project Is Now

Stage 03 is complete. The app is fully branded, runs in the system tray, and features a robust 1-Hour Batch Sync Queue to prevent FileLu API quota exhaustion. Files can be previewed natively (images, PDFs, text) with a local metadata cache to prevent redundant downloads. The auto-updater pipeline is fully automated and confirmed working (jumping from `0.1.4` to `0.1.9`). The GitHub repository was made public to unlock unlimited CI runner minutes, resolving billing locks.

---

## 5. What Was Done This Stage

- `S03-T01`: Generated official App Icons.
- `S03-T02`: Configured Windows Settings display name ("Ubuveil Management System") and Publisher ("ATG (Pty) Ltd") while retaining `ums-app` as the binary name.
- `S03-T03`: Implemented System Tray in `lib.rs`. Closing the window hides it.
- `S03-T04`: Added IT Support Skeleton with native Windows toast notifications for alerts.
- `S03-T05`: Built `ToastContext.tsx` for glassmorphism notifications.
- `S03-T06`: Built `FileViewerModal.tsx` with full-screen PDF/Image/Text rendering.
- `S03-T07`: Implemented 1-Hour Batch Sync Queue. Files trigger a `pending` state and flush every 3600s via background Rust task. Added manual "Sync Now" button.
- `S03-T08`: Implemented `open_file_natively` and Local Cache (`%APPDATA%/file_cache`).
- `S03-T09`: Added persistent Grid/List views, persistent Sort toggle, Name Filter, and Route Persistence.
- `S03-T10`: Fixed `.github/workflows/release.yml` to reliably push `latest.json` to the `updates` branch.

---

## 6. Known Bugs Not Fixed

- **Bidirectional Sync:** The app only uploads local changes. Cloud changes do not automatically download to local folders. (Deferred to Phase 2).
- **Ghost Folders:** Renaming/moving folders locally does not delete the old folder in S3. This is intentional to avoid API quota destruction and data loss during sync.
- **Batch Delay:** Colleagues will not see newly saved files in the cloud until the 1-hour flush occurs (or manual "Sync Now" click).

---

## 7. Current Workings

- **Open branches:** `stage/02-installer-updates`.
- **Uncommitted changes:** None. `v0.1.9` is tagged and released.
- **Pending decisions:** Autentico Local Server (LAN) vs. Cloud.

---

## 8. Next Steps

1. `S03-N01`: Deploy `v0.1.9` to the 3 primary PCs (auto-updates from `0.1.4`).
2. `S03-N02`: Begin Autentico local server setup (Windows PC or Raspberry Pi).
3. `S03-N03`: Move on to building the Tasks pipeline (Kanban/List views).

---

## 9. Decision Log

- **DEC-044 to 048:** (See previous handovers).
- **DEC-049:** File Viewer & Metadata Cache.
- **DEC-050:** FileLu API Rate Limit Mitigation (1-hour batch queue).
- **DEC-051:** Local-First Native Opening.
- **DEC-052:** Persistent UI State (localStorage for sort, view, last route).
- **DEC-053:** Public GitHub Repo for Unlimited CI Minutes.

---

## 10. Dependency Inventory

| Dependency | Version | Purpose |
| :--- | :--- | :--- |
| tauri-plugin-notification | 2.x | Native Windows toasts for IT alerts |
| tauri-plugin-autostart | 2.x | Launch UMS on Windows boot |
| base64 | 0.22 | Encoding file bytes for the React viewer |
| lucide-react | latest | Icons for the UI |

---

## 11. Rollback Contract

To rollback this stage, run:
`git reset --hard 1d0cc0d`
This reverts the codebase to the end of Stage 02.

---

## 12. Fail-Safe Alignment

| Path | First line (SIG-1) | Approx lines |
| :--- | :--- | :--- |
| `ums-app/src-tauri/src/lib.rs` | `// Path: ums-app/src-tauri/src/lib.rs` | 855 |
| `ums-app/src/components/Layout/AppShell.tsx` | `// Path: ums-app/src/components/Layout/AppShell.tsx` | 275 |
| `ums-app/src/pages/Storage.tsx` | `// Path: ums-app/src/pages/Storage.tsx` | 415 |
| `.github/workflows/release.yml` | `# Path: .github/workflows/release.yml` | 76 |
```

# Reply in these sections. Short, plain, no filler.
1. What this project is: purpose, users and stack, from the evidence. Mark GUESS where you infer.
2. Current state: what looks finished, half done, broken or abandoned, with the evidence for each.
3. Root causes: the real reasons behind any mess, risk or stall, and where the original framing was wrong.
4. Architecture as built: how it fits together, where it is more complex than it needs to be, and the simplest sound shape.
5. Risks ranked by cost of being wrong: security (credentials, exposure), legal in South Africa (POPIA, copyright and licences, consent), data loss, maintenance, hosting. Say which need a professional.
6. Files I must paste next: exact paths you need read in full to be sure, and why.
7. Rules fit: which master rules the existing code breaks, which to keep for new work, which to switch off with a written reason, and which to add.
8. What I need: the smallest set of tools, skills, accounts and assets to continue, each free or paid, with setup steps.
9. Questions for the owner: what you cannot know from the files, each answerable in one line.
10. Stage plan: stages 01 onward as small steps a 7B model can do one at a time, each with a finish line. Put safety first: backups, secrets, then fixes, then new features.
11. Draft DEC entries recording decisions already built into the code ('as built'), in the form 'DEC-001: decision. Reason.'
12. Plan file: the stages from the stage plan above as one JSON object inside <plan></plan> tags, so I can save it to a file and run kit.py stage import. Shape: {"summary": "two sentences", "decisions": ["DEC-001: decision. Reason."], "stages": [{"title": "...", "goal": "...", "scope": ["..."], "out_of_scope": ["..."], "files": ["path"], "acceptance": ["a check I can do in 5 minutes"], "test_after": true}]}. Valid JSON only. Set test_after true on foundation stages. At most 3 files per stage.
