# Tenders Scope - Iteration 7: Final pre-change discussion

## 1. Fluid rounds - understood

"Some come as only RFQ, some as Tender only" means the sequence is not prescriptive. The client controls the flow. Model:

- An engagement has **0..N rounds**
- Each round has a **type** (rfi, eoi, rfq, rfp, tender) - this is a label, not a gate
- Rounds are **created by the user** when the client issues a call
- A round can be any type regardless of what came before
- RFI → RFQ → Tender is common. RFI → Tender (skip RFQ) is common. Tender only is common. RFQ only is common. RFQ → RFQ (reissue) happens.
- No enforced sequence. No auto-created next round. The user drives round creation based on what the client sends.

Applicability mapping for the PM's checklist (which has RFI and Tender columns):

| Round type | Applicability column |
| :--- | :--- |
| `rfi`, `eoi` | RFI |
| `rfq`, `rfp`, `tender` | Tender |

If a future round type needs its own column, add it. For v1, two columns cover everything.

## 2. All OQ answers confirmed as recommendations

| # | Question | Decision |
| :--- | :--- | :--- |
| OQ1 | RFI/RFQ/Tender sequencing | Fluid. User creates rounds. Type is a label. No enforced sequence. |
| OQ2 | Sub-projects per round | Fresh per round. User can copy from previous round if desired. |
| OQ3 | Files per round vs engagement | Files belong to rounds. Engagement aggregates. Current round shows current files by default. Toggle "Show all rounds" reveals all. |
| OQ4 | Round outcomes | `pending` \| `rejected` \| `withdrawn` \| `awarded_to_next` \| `awarded_to_project` \| `expired` \| `no_bid` \| `superseded` |
| OQ5 | EOI | Add `eoi` type. Same applicability as `rfi` (light). |
| OQ6 | PM's checklist governance | Admin/PM only edits (pm or higher per DEC-070). Changes versioned and audited. Regular users can "suggest" additions (review queue). |
| OQ7 | Checklist audit | Periodic 12-month PM review reminder. "Recently flagged items" section for client-specific N/A patterns. |
| OQ8 | Client vs PM validity rule conflict | Client wins. Override logged for PM review. |
| OQ9 | Submission receipt | Attachment to `submitted` transition. Activity feed. Not a checklist item. |
| OQ10 | Client rejects then re-issues | New engagement. Old records the loss. Honest win-rate stats. |

## 3. Complete pre-change discussion

Here is the full `docs/architecture/TENDERS.md` content. Paste into the repo and submit to Shaunpetro.

---

```markdown
# Stage 11 Pre-Change Discussion: Tenders Pipeline

**Path:** docs/architecture/TENDERS.md
**Status:** Draft v1 - pending Shaunpetro sign-off
**Author:** Petro Malamule (Petro@ATG)
**Rules:** 15, 19, 20, 40
**Date:** 2026-12-15
**Baseline:** dd5bf05 (Stage 10 Phase 1 complete)

---

## 1. Why this change is needed

- Tendering is a distinct pipeline with parallel sub-teams (finance, HR, architecture, compliance, admin), not a single-track project.
- Real workflow is a fluid sequence of client calls (RFI, RFQ, RFP, EOI, Tender) issued in any order per client. Sometimes RFI → Tender, sometimes Tender only, sometimes RFQ only.
- No tender workspace exists today. `Tenders.tsx` is a mockup with hardcoded data.
- Tender documents arrive as PDF, DOCX, XLSX. Manual checklist compilation takes hours per tender.
- No conversion path from tender to project. No formal handling of award letters or completion certificates.
- Company Profile has no view of awards, completions, or referrals - the company's track record is invisible to new bids.

## 2. What is broken today

| # | Fault | Confirmed by |
| :--- | :--- | :--- |
| T1 | `Tenders.tsx` is mock data only - no persistence | Code review |
| T2 | No round model - treats tender as single submission | User interview with PM |
| T3 | No sub-project support for parallel bid work | PM workflow |
| T4 | No checklist - bid compilation is manual | PM's 86-item PDF checklist |
| T5 | No document ingestion - user opens 20+ files manually | User report |
| T6 | No conversion path from tender to project | Code review |
| T7 | Company Profile has no Awards/Completions/Referrals view | Code review |
| T8 | No expiry handling - zombie tenders accumulate | User report |
| T9 | No self-assessment against buyer evaluation rubrics | Eskom Annexure C1, Enviro XLSX samples |
| T10 | No email/correspondence tracking | PM workflow |

## 3. Decisions proposed

### DEC-071: Single-record model with pipeline switch

One record (Engagement). Pipeline field `pipeline = 'tender' | 'project'`. On award, pipeline flips from tender to project. Same ID. Number changes (TND → PRJ). Both numbers retained for cross-reference.

Rationale: Real workflow is 1:1 tender→project with internal parallel work (sub-projects), not 1:N. Multiple delivery projects from one award is deferred, additive later.

### DEC-072: Fluid rounds within an engagement

An engagement has 0..N rounds. Each round has a type (`rfi`, `eoi`, `rfq`, `rfp`, `tender`) which is a label, not a gate. Rounds are created by the user when the client issues a call. No enforced sequence. Any combination is possible.

Round state: `preparing` → `submitted` → `closed`. On close, outcome recorded: `pending`, `rejected`, `withdrawn`, `awarded_to_next`, `awarded_to_project`, `expired`, `no_bid`, `superseded`.

Sub-projects, files, checklist items, self-assessment rubrics all belong to a Round.

### DEC-073: Sub-projects for bid-phase parallel work

Inside each round, sub-projects represent parallel workstreams: Finance Pricing, HR CV Pack, Architecture Plans, Compliance Pack, Admin, etc. Each has own owner (user or external), deadline, checklist items, tasks, files. Sub-projects are fresh per round (no automatic carry-over). User can copy from previous round.

On award (pipeline flip): sub-projects with `becomes_workstream_on_award = true` continue into delivery as project workstreams. Others marked done, archived under tender history.

### DEC-074: Form classification (9 types)

Each returnable is classified:
- `sign_only` - form complete, just sign
- `fill_and_sign` - form has fields, then sign
- `attach_from_profile` - link to Company Profile compliance doc
- `attach_new` - new file upload
- `pricing_data` - structured pricing (grid or client XLSX)
- `reference_only` - read-only info, no submission
- `conditional` - if applicable (accept/reject)
- `evaluation_rubric` - buyer's scoring rubric (self-assess)
- `verification_check` - pre-submission confirmation step (not a document)

Auto-classified from description + heuristics. User confirms or edits.

### DEC-075: Annexure table extraction

Real tenders include a "Returnables/Annexures" table (e.g., Eskom ITT 1.1.1-1.1.20). Extract via heuristic. Present as checklist draft for user to confirm.

### DEC-076: Self-assessment rubrics

Buyer evaluation rubrics (e.g., Eskom Annexure C1 SHE, Enviro Criteria XLSX) attached as `SelfAssessmentRubric`. User self-scores each item. App computes predicted score. Warning if below threshold (e.g., 85%).

### DEC-077: SBD detection with private tender branch

Detect SBD forms via heuristic (text scan + client type). Outcomes:
- Government + SBDs detected → auto-add to checklist
- Government + no SBDs → prompt user to confirm which apply
- Private + no SBDs → no SBD checklist
- Private + SBDs detected → prompt user

### DEC-078: Correspondence handling

Email-based clarification events. Drag .eml/.msg → extract headers, body, attachments. Auto-create action task if requires_action=true. Link to related checklist items.

### DEC-079: Expiry and cleanup

Round auto-expires at closing_date + validity_period (extracted from ITT, default 180d). Warning at 90%. Auto-transition to `expired` (terminal).

S3 files removed 30d after expiry (local-only retention). Reactivation possible within cleanup window (files still on S3) or after (re-upload required).

### DEC-080: Award-based reminders

Award letter has date + duration. Target end date computed. Reminders at -30d, -7d, on target, +30d, +90d. Danger toasts for overdue. Extendable via variation orders.

### DEC-081: Company Profile restructure

Add tabs: Awards, Completions, Referrals. Aggregated views of EngagementDocuments. Filterable by client, date, value, status. Cross-reference: bid document References section pulls from Referrals tab.

### DEC-082: Formal document flow

Award letter (award transition) initiates conversion to project. Completion certificate (project close) closes it. Referral letter (anytime) is a relationship record. All three are EngagementDocument types. All auto-appear in Company Profile aggregated tabs. All can be pulled into future bid documents.

### DEC-083: Tender pack ingestion

Multi-file upload (PDF, DOCX, XLSX, ZIP). Local text extraction in Rust (pdf-extract, docx-rs, calamine). Heuristic checklist extraction. Heuristic deliverables extraction. Search across pack text. AI-assisted extraction deferred to Phase 5+ (POPIA concern).

### DEC-084: Separate nav items

Tenders and Projects stay separate nav entries. Same underlying record, different pipeline views.

### DEC-085: Company Standard Checklist

Versioned checklist template maintained by PM/admin. 86 items across 10 categories (from VSC Tender and RFI Document Checklist v1). Version history preserved. Changes audited. Regular users can suggest additions (review queue).

Applicability per round type: `rfi`/`eoi` use RFI column, `rfq`/`rfp`/`tender` use Tender column. Validity rules per item (e.g., "valid 12 months", "certified within 3 months"). Auto-checked against round closing date.

## 4. Data model

```
Engagement (parent record)
- id (uuid)
- client_id (fk)
- title, description, owner_id, visibility, version, deleted_at
- pipeline: 'tender' | 'project'
- current_round_id (nullable fk → TenderRound)
- number_tender (nullable - assigned on first round creation)
- number_project (nullable - assigned on award conversion)
- bid_validity_period_days (nullable)
- is_government_tender (nullable bool)
- is_soe_tender (nullable bool)
- detected_sbds (jsonb)
- expiry_cleanup_days (nullable - default 30)
- files_archived_to_local_at (nullable)
- files_archived_to_local_pc_name (nullable)
- conversion_snapshot (jsonb nullable - saved on pipeline flip)
- converted_at (nullable)
- created_at, updated_at

TenderRound
- id, engagement_id
- round_number (1, 2, 3, ...)
- type: 'rfi' | 'eoi' | 'rfq' | 'rfp' | 'tender'
- title, client_reference, tracker_no
- closing_date, submitted_at, outcome_at
- state: 'preparing' | 'submitted' | 'closed'
- outcome: 'pending' | 'rejected' | 'withdrawn' | 'awarded_to_next' 
         | 'awarded_to_project' | 'expired' | 'no_bid' | 'superseded'
- outcome_notes (text)
- validity_period_days (nullable - extracted from ITT)
- expected_response_by (nullable - closing + validity)
- is_current (computed)
- created_at, updated_at

SubProject (per round)
- id, round_id
- title, description
- owner_person_id (user or external)
- deadline (nullable)
- status: 'not_started' | 'in_progress' | 'review' | 'done' | 'archived'
- becomes_workstream_on_award (bool, default false)
- created_at, updated_at

Project (pipeline=project fields, populated on conversion)
- id (same as engagement.id)
- kind (client_work | internal), internal_type
- status (not_started | in_progress | on_hold | review | delivered | closed | cancelled)
- priority, pm_id (deprecated, use ProjectPerson), start_date, 
  target_end_date, actual_end_date, site_location
- parent_tender_round_id (nullable - the round that won)

ChecklistTemplate (company-level master)
- id, name, version, company_id, is_active
- created_at, updated_at, updated_by

ChecklistTemplateItem
- id, template_id
- item_number ("S-01", "1", "61", etc.)
- name, description
- where_to_get (text)
- validity_rule (jsonb nullable: { duration_months, from })
- applicability_by_round (jsonb: { rfi, rfq, tender, ... })
- classification (9 types)
- category (10 categories)
- notes

RoundChecklistItem (per-round instance)
- id, round_id
- template_item_id (nullable)
- name, description, where_to_get, validity_rule, classification
- state: 'pending' | 'in_progress' | 'done' | 'not_applicable' | 'blocked'
- state_changed_at, state_changed_by
- file_id (nullable), form_data (jsonb nullable)
- linked_compliance_id (nullable)
- linked_self_assessment_id (nullable)
- notes
- source: 'template' | 'client_pack_extraction' | 'manual'
- source_ref (nullable - e.g., "AnnexureRow 1.1.8")
- issue_date (nullable - for validity computation)
- expiry_date (nullable - computed)

AnnexureRow (extracted from tender pack)
- id, round_id
- row_number ("1.1.1")
- description, annexure_label
- attached_in_pack (Y | N | N_A)
- classification (auto-guessed, user-confirmed)
- linked_checklist_item_id (nullable)
- conditional_state (pending | applicable | not_applicable)
- notes

SelfAssessmentRubric
- id, round_id
- name, source_file_id
- source_template_id, source_revision (extracted)
- scoring_type: score_1_per_item | weighted_percentage 
               | binary_pass_fail | numeric_threshold
- pass_threshold (nullable)
- computed_score, computed_pass (cached)
- assessor_user_id, assessed_at

SelfAssessmentItem
- id, rubric_id
- item_number, description, weight (nullable)
- sub_items (jsonb)
- self_score, self_notes, evidence_file_id

CorrespondenceEvent
- id, round_id
- event_type: clarification_received | clarification_sent 
             | addendum_received | minutes_received 
             | email_correspondence | call_logged
- occurred_at, captured_at, captured_by_user_id
- subject, body
- email_file_id (nullable)
- attachments (jsonb - file_ids)
- from_party, to_party
- requires_action, action_due_by (nullable)
- linked_task_id, linked_checklist_item_id

EngagementDocument
- id, engagement_id (or round_id - choose one)
- type: 'award_letter' | 'contract' | 'sla' | 'purchase_order'
    | 'completion_certificate' | 'handover_acceptance'
    | 'variation_order' | 'referral_letter' | 'due_diligence'
    | 'insurance_certificate' | 'other'
- name, file_id
- signed_at (nullable), signed_by_external_name (nullable), 
  signed_by_user_id (nullable)
- valid_until (nullable), is_ongoing (bool, default false)
- award_duration_months (nullable)
- extracted_metadata (jsonb)
- uploaded_by, uploaded_at
- notes

SubmissionReceipt
- id, round_id
- file_id (portal screenshot, confirmation email, delivery slip)
- submitted_at
- submitted_by
- submission_method (portal | email | tender_box | other)
- portal_reference (nullable)
- notes

ProjectPerson
- id, engagement_id
- role: 'pm' | 'pc' | 'team_member' | 'client_contact' | 'subcontractor'
- user_id (nullable)
- external_name (nullable), external_email (nullable), external_phone (nullable)
- start_date, end_date, notes

ActivityEvent (from DEC-069)
- id, engagement_id, round_id (nullable)
- event_type
- author_id, timestamp, data (jsonb)

Client (from DEC-067 extended)
- id, name, normalised_name
- is_government (bool), is_soe (bool)
- evaluation_timeout_days (nullable - default 180)
- evaluation_warning_days (nullable - default 90)
- expiry_cleanup_days (nullable - default 30)
```

## 5. Round lifecycle (fluid rounds)

Round states: `preparing` → `submitted` → `closed`.

**Creation:**
- User creates round with type (rfi, eoi, rfq, rfp, tender)
- Round starts in `preparing`
- Checklist instantiated from template (filtered by round type) + client pack if provided + user custom items

**Submission:**
- User clicks "Submit" on current round
- Confirmation dialog: "[N] checklist items pending, [M] verification checks not done. Proceed?"
- If mandatory items pending: block with warning
- On confirm: snapshot files + checklist state, create SubmissionReceipt, state → `submitted`, log event

**Unsubmit (mistake recovery):**
- Within 24h of submission OR before client acknowledges receipt: user can unsubmit
- State → `preparing`, SubmissionReceipt marked "superseded"
- Log: "unsubmitted by [user] on [date]"

**Closure:**
- User records outcome: `rejected`, `withdrawn`, `awarded_to_next`, `awarded_to_project`, `expired`, `no_bid`, `superseded`
- State → `closed`, outcome set
- If `awarded_to_project`: pipeline flip to project
- If `awarded_to_next`: user prompted "Create next round? What type?" (optional, does not auto-create)

**Fluid sequencing:**
- Round 1 can be any type. User chooses.
- Round 2 can be any type. User chooses when ready.
- No enforced order. No auto-create. Rounds created on-demand.
- Engagement records round history in order of creation.

**Common flows (for illustration only, not enforced):**
- RFI → RFQ → Tender → awarded
- RFI → Tender → awarded (skip RFQ)
- Tender only → awarded
- RFQ only → awarded
- RFI only → rejected (engagement lost)
- Tender → rejected → [user creates new engagement if re-issued]

**Auto-expiry:**
- Round submitted, no outcome after closing_date + validity_period_days
- Warning at 90% of validity window (e.g., 162d of 180d)
- At expiry: state → `closed`, outcome → `expired`
- 30d after expiry: S3 files cleaned (local-only)

**Reactivation:**
- From `expired` or `submitted`, user can re-open with new stage/outcome
- Within 30d of expiry: files still on S3, fully functional
- After 30d: prompt "Cloud files removed [date]. Re-upload or retrieve from original PC?"

## 6. Sub-projects

Per round, not per engagement. Fresh on new round.

Fields: title, description, owner_person_id (user or external), deadline, status, becomes_workstream_on_award.

**Common templates offered:**
- Finance / Pricing (default: no workstream)
- HR / CVs (default: no workstream)
- Technical / Method (default: no workstream)
- Compliance (default: no workstream)
- Design / Architecture (default: yes workstream)
- Safety (default: yes workstream)
- Site Preparation (default: yes workstream)
- Custom (blank)

**On award:**
- Sub-projects with `becomes_workstream_on_award = true` → become project workstreams
- Others → marked done, archived under tender history

**On loss:**
- All sub-projects → archived with the round

**Copy from previous round:**
- User can "Copy sub-projects from Round 1" when creating Round 2
- Copies title, description, default workstream flag. Tasks, files, checklist items NOT copied (fresh start).

## 7. Checklist design

Two-level model:
- **ChecklistTemplate** - company-level master, versioned
- **RoundChecklistItem** - per-round instance, editable

**Seed data:** VSC Tender and RFI Document Checklist v1 (86 items, 10 categories). PM maintains. Version history preserved.

**Applicability by round type:**
- `rfi`, `eoi`: uses RFI column of PM's checklist
- `rfq`, `rfp`, `tender`: uses Tender column
- Items with `-` (rarely asked) hidden by default, toggleable

**Validity rules:**
- Each item can have a validity rule: `{ duration_months: 12, from: 'issue_date' }`
- When item is marked done (or file uploaded), user prompted for issue date
- Expiry computed. If expired before round closing: warning badge, submission blocked (if mandatory)

**Auto-population on round creation:**
1. Client's returnable list (from pack extraction) - always included, exact client naming
2. PM's template items filtered by round type - fill gaps, deduped by fuzzy match
3. "Sometimes" items - recommended, user confirms
4. Verification checks - always included at submission
5. User manual additions - anytime

**Priority:** Client's list wins on conflicts (name, validity rule). Client's rule overrides PM's. Override logged for PM review.

**Verification checks (items 78-86 of PM's list):**
- Pre-submission confirmation steps (not documents)
- User ticks done
- Submission gate: block if any verification_check is pending

**Escape hatch:**
- Quick add (single item)
- Bulk add (paste newline-separated)
- From pack extraction (heuristic)
- Promote to company standard (saved to template, needs pm+ role)
- Custom classifications per item

**Company Profile → Compliance → Standard Checklist:**
- View/edit the master template
- Version history
- "Recently flagged items" (client-specific N/A patterns)

## 8. Compilation

Cover page, exec summary, company profile, compliance pack, scope response, pricing schedule, references, signature page. Section types: text, file, file_list, table, auto.

Sub-project-aware: Section "Pricing" can pull from Finance sub-project's files. Section "CVs" pulls from HR sub-project.

Output: PDF + ZIP. Watermarks: DRAFT / FINAL / FINAL v2. Templates configurable per-company, per-tender override.

References section can pull from Company Profile → Referrals tab.

Per-round compilation snapshot: at submission, all sections frozen. Historical snapshots for audit.

## 9. Delivery order

**Phase 2: Tender foundation (local-first)**
- Engagement, TenderRound, SubProject, RoundChecklistItem entities
- ChecklistTemplate from PM's 86 items
- Fluid round creation (any type, any order)
- Sub-project CRUD with templates
- Checklist CRUD, apply template by round type
- File uploads per round / per sub-project
- Activity feed
- Local JSON storage (`tenders.json`), same pattern as `projects.json`
- Nav split: Tenders and Projects separate

**Phase 3: Compilation + Company Profile + conversion**
- Bid document compilation (template, sections, sub-project-aware)
- PDF + ZIP output
- Company Profile: Awards, Completions, Referrals tabs
- Company Profile: Standard Checklist editor + version history
- Company Profile: Standard Reference Library (case studies, CVs, rates, equipment, method statements, QMP)
- Tender → Project conversion (award letter prompt, snapshot, workstream promotion)
- Project setup checklist (mobilization)
- Completion certificate flow
- Referral upload anytime
- Reverse conversion (if no delivery progress)

**Phase 4: Pack ingestion + extraction**
- Multi-file upload (PDF, DOCX, XLSX, ZIP)
- Local text extraction (Rust crates)
- Structured pack view
- Annexure table extraction (heuristic)
- Checklist extraction (heuristic, from text)
- Deliverables extraction
- Self-assessment rubrics (SHE, Enviro, Technical)
- Heuristic classification (9 types)
- Search across pack text

**Phase 5: API migration + expiry + cleanup**
- Cloudflare Workers + D1 API (DEC-066)
- Endpoints for all Tender entities
- Local SQLite cache + queue
- Offline-first sync
- Migration from old JSON to API
- Expiry auto-flow (90d warn, 180d expire, 30d cleanup)
- Reactivation flow
- Reports: active pipeline excludes expired, win-rate uses awarded/lost/no_bid, stale tender report
- Company Standard Checklist: versioned in API, migrations

**Phase 6: Cleanup and polish**
- Rule 6 translation pass
- Rule 8 prefix compliance
- Rule 9 em-dash cleanup
- Rule 31 version headers
- Rule 37 schema_version
- Rule 36 audit sidecar
- BACKLOG cleanup
- `docs/architecture/TENDERS.md` finalized
- Stage 11 handover finalized (12 sections)

## 10. What-if scenarios

Condensed list of 70 scenarios. Key acceptance tests:

**Round lifecycle:**
- RFI → RFQ → Tender sequence (3 rounds)
- Tender only (1 round, full checklist)
- RFQ only (1 round, tender applicability)
- RFI → Tender (skip RFQ)
- RFI → rejected (engagement lost)
- Re-issued tender after rejection (new engagement)

**Checklist:**
- Client pack + PM template dedupe (fuzzy merge)
- Client's validity rule overrides PM's
- Verification checks block submission
- Custom item added with "Save to standard" (goes to template v2)
- Template updated → existing rounds keep old items
- Expired item blocks submission until renewed

**Sub-projects:**
- Finance + HR + Architecture for Tender round
- Architecture marked workstream → continues to project
- Finance marked no workstream → archived on award
- Copy sub-projects from Round 1 to Round 2

**Pack ingestion:**
- Eskom ITT with 20 annexures extracted
- Harmony tender with 80 annexures (bulk classify)
- Scanned PDF (no text, manual entry)
- Referenced annexure not in pack (warning)
- SBD 1 detected, auto-classified fill_and_sign

**Self-assessment:**
- Eskom Annexure C1 scored (7 items)
- Enviro XLSX weighted scoring (85% threshold)
- Below threshold warning: "Self-assessment 72%, below 85% required"

**Conversion:**
- Award letter uploaded → pipeline flip
- Snapshot preserved, tender fields read-only
- PRJ number assigned, TND retained
- Sub-project promotion per flag
- Reverse conversion if no delivery progress

**Company Profile:**
- Awards tab shows all awarded projects
- Filter by client
- Reference section pulls referral from Referrals tab
- Referral from ongoing project uploaded mid-delivery

**Expiry:**
- Auto-expire at closing + validity
- 30d cleanup to local-only
- Reactivate within window (files intact)
- Reactivate after window (re-upload required)
- High-value tender marked "never cleanup"

**Award reminders:**
- Award letter 5 years → target end date computed
- -30d, -7d, on target, +30d, +90d reminders
- Variation order extends deadline
- Overdue 90d danger toast

## 11. Open questions for Shaunpetro

1. Sign-off on DEC-071 through DEC-085
2. Sign-off on DEC-066 through DEC-070 (Stage 10 continuation - still pending)
3. VSC Mining POPIA assessment - cloud-hosted DB with PII outside SA (from Stage 10 OQ3) - required before Phase 5
4. Role set lacks `editor` and `member` roles (from Stage 10 OQ2) - needed for Phase 5 restricted visibility
5. Approval to begin Phase 2 development
6. Confirm scope of Phase 2 (local-first tender foundation) is acceptable as first deliverable

## 12. Sign-off

- [ ] Shaunpetro sign-off on DEC-071 through DEC-085
- [ ] Shaunpetro sign-off on DEC-066 through DEC-070
- [ ] POPIA assessment complete (blocking for Phase 5)
- [ ] Role set clarification (blocking for Phase 5)
- [ ] Approval to begin Phase 2

---

## Appendix A: VSC Standard Tender Checklist seed data

Source: `docs/architecture/samples/VSC-Tender-Checklist-v1.pdf` (PM's document)

86 items across 10 categories:
1. Company registration and authority (9 items)
2. Tax and statutory registration (4 items)
3. B-BBEE, transformation and local procurement (8 items)
4. Financial capacity (6 items)
5. Insurance and labour compliance (6 items)
6. SHEQ - safety, health, environment, quality (12 items)
7. Technical capability and experience (15 items)
8. Commercial and pricing (7 items)
9. Declarations and client forms (10 items)
10. Final checks before submission (9 items)

Full item details and applicability columns in the source PDF. Referenced as initial `ChecklistTemplate` v1.

## Appendix B: Reference samples

- `docs/architecture/samples/VSC-Tender-Checklist-v1.pdf` - PM's standard checklist
- `docs/architecture/samples/Eskom-Annexure-C1-SHE.pdf` - SHE evaluation rubric (7 KPIs, binary)
- `docs/architecture/samples/Eskom-ITT-Minisub-Kiosk.pdf` - Full ITT (20 annexures, E-tendering)
- `docs/architecture/samples/Eskom-Enviro-Criteria.xlsx` - Weighted criteria (85% pass rate)

These are input reference documents. Should be added to the repo for future developers to understand the shape of real tender documents.

## Appendix C: Divergence from Stage 10

Stage 10 DEC-067 says "one tender has zero or more projects." This design deviates to 1:1 with sub-projects.

Rationale: Real workflow is 1:1 tender→project with internal parallel work (sub-projects), not 1:N delivery projects. The multi-project case is deferred, additive later via sub-project-to-project promotion.

This deviation is documented here for Stage 10 sign-off review. If 1:N is needed, sub-projects with `becomes_workstream = true` can be promoted to independent PRJ numbers (migration additive, no data loss).
```

---

## 4. Closing notes

**Discussion closed.** All 12 rounds of scoping are complete. The pre-change discussion doc above contains:

- 15 decisions (DEC-071 through DEC-085)
- Complete data model (13 new entities + extensions)
- Fluid rounds concept (client drives sequence, user creates on demand)
- 9 form classifications
- 86-item seed checklist from PM's document
- 6 delivery phases (Phase 2-6)
- 70 acceptance scenarios
- Sample data references (Eskom ITT, SHE rubric, Enviro XLSX, PM checklist)

**Next actions:**

1. **Write the doc** to `docs/architecture/TENDERS.md` in the repo
2. **Add samples** to `docs/architecture/samples/` (Eskom ITT, SHE, Enviro, PM checklist)
3. **Send to Shaunpetro** for sign-off on DEC-071 through DEC-085, plus outstanding items from Stage 10 (DEC-066 through DEC-070)
4. **Resolve blockers** for Phase 5 (POPIA assessment, role set) in parallel
5. **Begin Phase 2** development once signed off

**What Phase 2 delivers for the team:**

A working Tenders workspace where they can:
- Create engagement → create Round 1 (any type: rfi, eoi, rfq, rfp, tender)
- Add sub-projects (Finance, HR, Technical, etc.) with owners and deadlines
- Work from the 86-item standard checklist filtered by round type
- Upload files per round and per sub-project
- Track everything in the activity feed
- Create Round 2, Round 3 whenever the client sends new calls
- All stored locally in `tenders.json`, same pattern as `projects.json`

Phase 2 is fully local. No API dependency. Team can start testing immediately after Phase 2 ships. Phase 3 (compilation, conversion) builds on top. Phase 4 (pack ingestion) makes the workflow efficient. Phase 5 (API) enables cross-device sync and expiry flow.

**The doc is ready for Shaunpetro.** If any decision needs revision based on his input, we adjust and re-issue as Draft v2.

**Status update:** 2026-12-17. Phase 2 implemented. See `docs/handovers/HANDOVER-STAGE-11-PHASE-2.md` for what shipped and current status. This document remains the architecture reference; the handover is the implementation record.