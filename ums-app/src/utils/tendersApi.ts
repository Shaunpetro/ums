// Path: ums-app/src/utils/tendersApi.ts
// Purpose: Typed invoke wrappers for the Tenders backend commands.
// Version: 0.4.2

import { invoke } from '@tauri-apps/api/core';

export type TendersFile =
  | 'tender_engagements.json'
  | 'tender_rounds.json'
  | 'tender_subprojects.json'
  | 'tender_checklist_items.json'
  | 'tender_clients.json'
  | 'checklist_templates.json'
  | 'checklist_template_items.json'
  | 'tender_receipts.json'
  | 'tender_files.json';

export async function umsReadTendersFile<T = unknown>(
  orgId: string,
  file: TendersFile,
  forceRefresh = false,
): Promise<T> {
  const raw = await invoke<string>('read_tenders_file', { orgId, file, forceRefresh });
  return JSON.parse(raw) as T;
}

export async function umsWriteTendersFile(
  orgId: string,
  file: TendersFile,
  data: unknown,
): Promise<void> {
  await invoke('write_tenders_file', { orgId, file, json: JSON.stringify(data) });
}

export async function umsUploadTendersFile(
  orgId: string,
  fileId: string,
  roundId: string,
  sourcePath: string,
  displayName: string | null = null,
): Promise<string> {
  return invoke<string>('upload_tenders_file', {
    orgId,
    fileId,
    roundId,
    sourcePath,
    displayName,
  });
}

export async function umsSeedChecklistTemplate(orgId: string): Promise<void> {
  await invoke('seed_checklist_template', { orgId });
}

export async function umsSubmitTenderRound(
  orgId: string,
  roundId: string,
  submittedBy: string,
): Promise<unknown> {
  const raw = await invoke<string>('submit_tender_round', { orgId, roundId, submittedBy });
  return JSON.parse(raw);
}

export async function umsUnsubmitTenderRound(orgId: string, roundId: string): Promise<unknown> {
  const raw = await invoke<string>('unsubmit_tender_round', { orgId, roundId });
  return JSON.parse(raw);
}

export async function umsRecordRoundOutcome(
  orgId: string,
  roundId: string,
  outcome: string,
  notes?: string,
): Promise<unknown> {
  const raw = await invoke<string>('record_round_outcome', { orgId, roundId, outcome, notes });
  return JSON.parse(raw);
}

export async function umsGenerateTrackerNo(orgId: string): Promise<string> {
  return invoke<string>('generate_tracker_no', { orgId });
}

export interface TenderClient {
  id: string;
  name: string;
  normalised_name: string;
  is_government: boolean;
  is_soe: boolean;
  evaluation_timeout_days: number | null;
  evaluation_warning_days: number | null;
  expiry_cleanup_days: number | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
  restored_at: string | null;
}

export interface TenderEngagement {
  id: string;
  client_id: string;
  title: string;
  description: string;
  owner_id: string;
  visibility: string;
  number_tender: string | null;
  current_round_id: string | null;
  bid_validity_period_days: number | null;
  is_government_tender: boolean | null;
  is_soe_tender: boolean | null;
  detected_sbds: unknown | null;
  expiry_cleanup_days: number | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
  restored_at: string | null;
}

export interface TenderRound {
  id: string;
  engagement_id: string;
  round_number: number;
  type: string;
  title: string;
  client_reference: string | null;
  tracker_no: string | null;
  closing_date: string | null;
  submitted_at: string | null;
  outcome_at: string | null;
  state: string;
  outcome: string | null;
  outcome_notes: string | null;
  validity_period_days: number | null;
  expected_response_by: string | null;
  snapshot_ref: string | null;
  archive_ref: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
  restored_at: string | null;
}

export interface SubProject {
  id: string;
  round_id: string;
  title: string;
  description: string;
  owner_person_id: string | null;
  deadline: string | null;
  status: string;
  becomes_workstream_on_award: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
  restored_at: string | null;
}

export type ChecklistState =
  | 'pending'
  | 'attached'
  | 'done'
  | 'blocked'
  | 'not_required';

export interface RoundChecklistItem {
  id: string;
  round_id: string;
  template_item_id: string | null;
  name: string;
  description: string;
  where_to_get: string | null;
  validity_rule: unknown | null;
  classification: string;
  category: string;
  state: string;
  state_changed_at: string | null;
  state_changed_by: string | null;
  /** Deprecated: source of truth is TenderFile.checklist_item_id. */
  file_id: string | null;
  form_data: unknown | null;
  /** Deprecated: source of truth is TenderFile.linked_compliance_id. */
  linked_compliance_id: string | null;
  linked_self_assessment_id: string | null;
  notes: string;
  source: string;
  source_ref: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  is_optional: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
  restored_at: string | null;
}

export interface ChecklistTemplate {
  id: string;
  name: string;
  version: number;
  company_id: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChecklistTemplateItem {
  id: string;
  template_id: string;
  item_number: string;
  name: string;
  description: string;
  where_to_get: string;
  validity_rule: unknown | null;
  applicability_by_round: Record<string, unknown>;
  classification: string;
  category: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface TenderFile {
  id: string;
  round_id: string;
  sub_project_id: string | null;
  checklist_item_id: string | null;
  file_name: string;
  local_path: string;
  file_size: number;
  content_type: string;
  uploaded_by: string;
  uploaded_at: string;
  s3_key: string | null;
  snapshot_key: string | null;
  description: string;
  linked_compliance_id: string | null;
  compliance_expires_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;
  restored_at: string | null;
}

export interface SubmissionReceipt {
  id: string;
  round_id: string;
  file_id: string | null;
  submitted_at: string;
  submitted_by: string;
  submission_method: string;
  portal_reference: string | null;
  notes: string;
  superseded: boolean;
  created_at: string;
  updated_at: string;
}