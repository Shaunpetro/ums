// Path: ums-app/src-tauri/src/tenders.rs
// Purpose: Tenders pipeline backend - entity types, generic file read/write,
//          checklist seed, submit snapshot, unsubmit, outcome, local file upload,
//          tracker number generation.
// Version: 0.4.2

#![allow(dead_code)]

use crate::{
    check_read_allowed, format_s3_error, get_json_meta_path, get_s3_client, get_shared_json_path,
    is_dirty, mark_dirty, reserve_write_budget, ApiBucket, AppState,
};
use aws_sdk_s3::primitives::ByteStream;
use chrono::{Local, Utc};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, State};

// ---------------------------------------------------------------------------
// File registry
// ---------------------------------------------------------------------------

const TENDERS_FILES: &[&str] = &[
    "tender_engagements.json",
    "tender_rounds.json",
    "tender_subprojects.json",
    "tender_checklist_items.json",
    "tender_clients.json",
    "checklist_templates.json",
    "checklist_template_items.json",
    "tender_receipts.json",
    "tender_files.json",
];

fn is_valid_tenders_file(file: &str) -> bool {
    TENDERS_FILES.contains(&file)
}

fn tenders_array_field(file: &str) -> &'static str {
    match file {
        "tender_engagements.json" => "engagements",
        "tender_rounds.json" => "rounds",
        "tender_subprojects.json" => "subprojects",
        "tender_checklist_items.json" => "checklist_items",
        "tender_clients.json" => "clients",
        "checklist_templates.json" => "templates",
        "checklist_template_items.json" => "template_items",
        "tender_receipts.json" => "receipts",
        "tender_files.json" => "files",
        _ => "records",
    }
}

fn tenders_empty_template(file: &str) -> String {
    format!(
        r#"{{"schema_version":1,"{}":[]}}"#,
        tenders_array_field(file)
    )
}

fn tenders_s3_key(org_id: &str, file: &str) -> String {
    format!("{}/shared/tenders/{}", org_id, file)
}

fn tenders_files_dir(app: &AppHandle, org_id: &str) -> PathBuf {
    let mut path = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    path.push("shared");
    path.push(org_id);
    path.push("tenders_files");
    let _ = std::fs::create_dir_all(&path);
    path
}

// ---------------------------------------------------------------------------
// Entity types (documentation + future typed commands)
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TendClient {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub normalised_name: String,
    #[serde(default)]
    pub is_government: bool,
    #[serde(default)]
    pub is_soe: bool,
    #[serde(default)]
    pub evaluation_timeout_days: Option<i32>,
    #[serde(default)]
    pub evaluation_warning_days: Option<i32>,
    #[serde(default)]
    pub expiry_cleanup_days: Option<i32>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub archived_at: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub restored_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TenderEngagement {
    pub id: String,
    #[serde(default)]
    pub client_id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    pub owner_id: String,
    #[serde(default = "default_visibility")]
    pub visibility: String,
    #[serde(default)]
    pub number_tender: Option<String>,
    #[serde(default)]
    pub current_round_id: Option<String>,
    #[serde(default)]
    pub bid_validity_period_days: Option<i32>,
    #[serde(default)]
    pub is_government_tender: Option<bool>,
    #[serde(default)]
    pub is_soe_tender: Option<bool>,
    #[serde(default)]
    pub detected_sbds: Option<serde_json::Value>,
    #[serde(default)]
    pub expiry_cleanup_days: Option<i32>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub archived_at: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub restored_at: Option<String>,
}

fn default_visibility() -> String {
    "company".to_string()
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TenderRound {
    pub id: String,
    pub engagement_id: String,
    pub round_number: i32,
    #[serde(rename = "type")]
    pub round_type: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub client_reference: Option<String>,
    #[serde(default)]
    pub tracker_no: Option<String>,
    #[serde(default)]
    pub closing_date: Option<String>,
    #[serde(default)]
    pub submitted_at: Option<String>,
    #[serde(default)]
    pub outcome_at: Option<String>,
    pub state: String,
    #[serde(default)]
    pub outcome: Option<String>,
    #[serde(default)]
    pub outcome_notes: Option<String>,
    #[serde(default)]
    pub validity_period_days: Option<i32>,
    #[serde(default)]
    pub expected_response_by: Option<String>,
    #[serde(default)]
    pub snapshot_ref: Option<String>,
    #[serde(default)]
    pub archive_ref: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub archived_at: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub restored_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SubProject {
    pub id: String,
    pub round_id: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub owner_person_id: Option<String>,
    #[serde(default)]
    pub deadline: Option<String>,
    #[serde(default = "default_subproject_status")]
    pub status: String,
    #[serde(default)]
    pub becomes_workstream_on_award: bool,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub archived_at: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub restored_at: Option<String>,
}

fn default_subproject_status() -> String {
    "not_started".to_string()
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RoundChecklistItem {
    pub id: String,
    pub round_id: String,
    #[serde(default)]
    pub template_item_id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub where_to_get: Option<String>,
    #[serde(default)]
    pub validity_rule: Option<serde_json::Value>,
    #[serde(default)]
    pub classification: String,
    #[serde(default)]
    pub category: String,
    #[serde(default = "default_checklist_state")]
    pub state: String,
    #[serde(default)]
    pub state_changed_at: Option<String>,
    #[serde(default)]
    pub state_changed_by: Option<String>,
    /// Deprecated: source of truth for the item-file link is TenderFile.checklist_item_id.
    /// Kept for backward compatibility. Stop writing on new attaches. Remove in Phase 3.
    #[serde(default)]
    pub file_id: Option<String>,
    #[serde(default)]
    pub form_data: Option<serde_json::Value>,
    /// Deprecated: source of truth is TenderFile.linked_compliance_id.
    /// Kept for backward compatibility. Remove in Phase 3.
    #[serde(default)]
    pub linked_compliance_id: Option<String>,
    #[serde(default)]
    pub linked_self_assessment_id: Option<String>,
    #[serde(default)]
    pub notes: String,
    #[serde(default = "default_source")]
    pub source: String,
    #[serde(default)]
    pub source_ref: Option<String>,
    #[serde(default)]
    pub issue_date: Option<String>,
    #[serde(default)]
    pub expiry_date: Option<String>,
    /// Optional item: does not block submit, not counted in required totals.
    #[serde(default)]
    pub is_optional: bool,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub archived_at: Option<String>,
    #[serde(default)]
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub restored_at: Option<String>,
}

fn default_checklist_state() -> String {
    "pending".to_string()
}

fn default_source() -> String {
    "template".to_string()
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ChecklistTemplate {
    pub id: String,
    pub name: String,
    pub version: i32,
    pub company_id: String,
    #[serde(default = "default_true")]
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ChecklistTemplateItem {
    pub id: String,
    pub template_id: String,
    pub item_number: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub where_to_get: String,
    #[serde(default)]
    pub validity_rule: Option<serde_json::Value>,
    #[serde(default)]
    pub applicability_by_round: serde_json::Value,
    #[serde(default)]
    pub classification: String,
    #[serde(default)]
    pub category: String,
    #[serde(default)]
    pub notes: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SubmissionReceipt {
    pub id: String,
    pub round_id: String,
    #[serde(default)]
    pub file_id: Option<String>,
    pub submitted_at: String,
    pub submitted_by: String,
    pub submission_method: String,
    #[serde(default)]
    pub portal_reference: Option<String>,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub superseded: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TenderFile {
    pub id: String,
    pub round_id: String,
    #[serde(default)]
    pub sub_project_id: Option<String>,
    #[serde(default)]
    pub checklist_item_id: Option<String>,
    pub file_name: String,
    pub local_path: String,
    #[serde(default)]
    pub file_size: u64,
    #[serde(default)]
    pub content_type: String,
    pub uploaded_by: String,
    pub uploaded_at: String,
    #[serde(default)]
    pub s3_key: Option<String>,
    #[serde(default)]
    pub snapshot_key: Option<String>,
    /// User-facing label for this file, e.g. "Procurement pricing", "Proof of account".
    #[serde(default)]
    pub description: String,
    /// Provenance: ComplianceFamily.id if attached from Company Profile compliance.
    #[serde(default)]
    pub linked_compliance_id: Option<String>,
    /// Snapshot of the compliance family's current-version expiry at attach time.
    /// Not live-updated when the family renews (Phase 3).
    #[serde(default)]
    pub compliance_expires_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
    #[serde(default)]
    pub deleted_by: Option<String>,
    #[serde(default)]
    pub deleted_reason: Option<String>,
    #[serde(default)]
    pub restored_at: Option<String>,
}

// ---------------------------------------------------------------------------
// Low-level file helpers
// ---------------------------------------------------------------------------

async fn read_tenders_file_raw(
    app: &AppHandle,
    state: &AppState,
    org_id: &str,
    file: &str,
    force_refresh: bool,
) -> Result<String, String> {
    if !is_valid_tenders_file(file) {
        return Err(format!("Unknown tenders file: {}", file));
    }
    let local_path = get_shared_json_path(app, org_id, file);
    let meta_path = get_json_meta_path(app, org_id, file);

    if force_refresh && is_dirty(app, org_id, file) {
        return Err(
            "You have unsynced local changes. They will sync within 60 seconds. Try refresh again shortly."
                .to_string(),
        );
    }

    let mut json = if !force_refresh && local_path.exists() {
        std::fs::read_to_string(&local_path).unwrap_or_default()
    } else {
        String::new()
    };

    if json.is_empty() {
        check_read_allowed(state, ApiBucket::Tenders)?;
        let (client, bucket) = get_s3_client().await?;
        let key = tenders_s3_key(org_id, file);
        match client.get_object().bucket(&bucket).key(&key).send().await {
            Ok(resp) => {
                let etag = resp.e_tag().unwrap_or_default().to_string();
                let bytes = resp
                    .body
                    .collect()
                    .await
                    .map_err(|e| e.to_string())?
                    .into_bytes();
                json = String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string())?;
                std::fs::write(&local_path, &json).map_err(|e| e.to_string())?;
                if !etag.is_empty() {
                    let _ = std::fs::write(&meta_path, etag);
                }
            }
            Err(e) if e.as_service_error().is_some_and(|se| se.is_no_such_key()) => {
                json = tenders_empty_template(file);
                let _ = std::fs::write(&local_path, &json);
            }
            Err(e) => return Err(format_s3_error(e)),
        }
    }
    Ok(json)
}

fn write_tenders_file_local(
    app: &AppHandle,
    state: &AppState,
    org_id: &str,
    file: &str,
    json: &str,
) -> Result<(), String> {
    let local_path = get_shared_json_path(app, org_id, file);
    std::fs::write(&local_path, json).map_err(|e| e.to_string())?;
    mark_dirty(app, org_id, file);
    let key = tenders_s3_key(org_id, file);
    state
        .pending_json_writes
        .lock()
        .unwrap()
        .insert(key, json.to_string());
    let _ = app.emit(
        "sync-status",
        serde_json::json!({ "status": "pending", "message": "Tender changes queued for sync." }),
    );
    Ok(())
}

// ---------------------------------------------------------------------------
// Public commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn read_tenders_file(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
    file: String,
    force_refresh: bool,
) -> Result<String, String> {
    read_tenders_file_raw(&app, &state, &org_id, &file, force_refresh).await
}

#[tauri::command]
pub async fn write_tenders_file(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
    file: String,
    json: String,
) -> Result<(), String> {
    if !is_valid_tenders_file(&file) {
        return Err(format!("Unknown tenders file: {}", file));
    }
    write_tenders_file_local(&app, &state, &org_id, &file, &json)
}

#[tauri::command]
pub async fn upload_tenders_file(
    app: AppHandle,
    org_id: String,
    file_id: String,
    round_id: String,
    source_path: String,
    display_name: Option<String>,
) -> Result<String, String> {
    let dest_dir = tenders_files_dir(&app, &org_id)
        .join(&round_id)
        .join(&file_id);
    std::fs::create_dir_all(&dest_dir).map_err(|e| format!("mkdir failed: {}", e))?;
    let filename = match display_name.as_deref() {
        Some(s) if !s.trim().is_empty() => s.trim().to_string(),
        _ => Path::new(&source_path)
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| "Invalid source filename".to_string())?
            .to_string(),
    };
    let dest_path = dest_dir.join(&filename);
    std::fs::copy(&source_path, &dest_path).map_err(|e| format!("copy failed: {}", e))?;
    Ok(dest_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn seed_checklist_template(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
) -> Result<String, String> {
    let templates_json =
        read_tenders_file_raw(&app, &state, &org_id, "checklist_templates.json", false).await?;
    let templates_data: serde_json::Value =
        serde_json::from_str(&templates_json).map_err(|e| e.to_string())?;
    if templates_data
        .get("templates")
        .and_then(|v| v.as_array())
        .map(|a| !a.is_empty())
        .unwrap_or(false)
    {
        return Ok(templates_json);
    }

    let now = Utc::now().to_rfc3339();
    let template_id = format!("tpl-{}-v1", org_id.replace(' ', "_"));
    let template = serde_json::json!({
        "id": template_id,
        "name": "VSC Standard Tender Checklist",
        "version": 1,
        "company_id": org_id,
        "is_active": true,
        "created_at": now,
        "updated_at": now,
    });

    let starters: Vec<(&str, &str, &str, &str, &str, &str)> = vec![
        (
            "1",
            "CIPC Company Registration",
            "Company registration and authority",
            "attach_from_profile",
            "1",
            "CIPC",
        ),
        (
            "2",
            "Board Resolution Authorising Bid",
            "Company registration and authority",
            "sign_only",
            "1",
            "Internal",
        ),
        (
            "3",
            "SARS Tax Clearance Certificate (valid 12 months)",
            "Tax and statutory registration",
            "attach_from_profile",
            "1",
            "SARS eFiling",
        ),
        (
            "4",
            "B-BBEE Certificate (valid 12 months)",
            "B-BBEE and transformation",
            "attach_from_profile",
            "1",
            "SANAS agency",
        ),
        (
            "5",
            "Bank Confirmation Letter",
            "Financial capacity",
            "attach_from_profile",
            "1",
            "Bank",
        ),
        (
            "6",
            "Public Liability Insurance Certificate",
            "Insurance and labour compliance",
            "attach_from_profile",
            "1",
            "Broker",
        ),
        (
            "7",
            "COIDA Letter of Good Standing",
            "Insurance and labour compliance",
            "attach_from_profile",
            "1",
            "Compensation Fund",
        ),
        (
            "8",
            "Safety File / OHS Plan",
            "SHEQ",
            "attach_new",
            "1",
            "Internal",
        ),
        (
            "9",
            "Project References (3 minimum)",
            "Technical capability and experience",
            "attach_from_profile",
            "1",
            "Internal",
        ),
        (
            "10",
            "CVs of Key Personnel",
            "Technical capability and experience",
            "attach_from_profile",
            "1",
            "Internal",
        ),
        (
            "11",
            "Pricing Schedule",
            "Commercial and pricing",
            "pricing_data",
            "1",
            "Client form",
        ),
        (
            "12",
            "SBD 4 Declaration of Interest",
            "Declarations and client forms",
            "fill_and_sign",
            "1",
            "Client pack",
        ),
    ];

    let mut items: Vec<serde_json::Value> = Vec::new();
    for (num, name, category, classification, applicability, where_to_get) in starters {
        items.push(serde_json::json!({
            "id": format!("tpli-{}-{}", template_id, num),
            "template_id": template_id,
            "item_number": num,
            "name": name,
            "description": "",
            "where_to_get": where_to_get,
            "validity_rule": null,
            "applicability_by_round": { "rfi": applicability, "rfq": applicability, "tender": applicability },
            "classification": classification,
            "category": category,
            "notes": "",
            "created_at": now,
            "updated_at": now,
        }));
    }

    let templates_out = serde_json::json!({
        "schema_version": 1,
        "templates": [template],
    });
    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "checklist_templates.json",
        &serde_json::to_string(&templates_out).map_err(|e| e.to_string())?,
    )?;

    let items_out = serde_json::json!({
        "schema_version": 1,
        "template_items": items,
    });
    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "checklist_template_items.json",
        &serde_json::to_string(&items_out).map_err(|e| e.to_string())?,
    )?;

    serde_json::to_string(&templates_out).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn submit_tender_round(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
    round_id: String,
    submitted_by: String,
) -> Result<String, String> {
    let rounds_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_rounds.json", false).await?;
    let mut rounds_data: serde_json::Value =
        serde_json::from_str(&rounds_json).map_err(|e| e.to_string())?;

    let round = rounds_data
        .get_mut("rounds")
        .and_then(|v| v.as_array_mut())
        .and_then(|arr| {
            arr.iter_mut()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(&round_id))
        })
        .ok_or_else(|| format!("Round {} not found", round_id))?;

    let current_state = round.get("state").and_then(|v| v.as_str()).unwrap_or("");
    if current_state != "preparing" {
        return Err(format!(
            "Cannot submit round in state '{}'. Must be 'preparing'.",
            current_state
        ));
    }

    let engagement_id = round
        .get("engagement_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let items_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_checklist_items.json", false).await?;
    let items_data: serde_json::Value =
        serde_json::from_str(&items_json).map_err(|e| e.to_string())?;

    // Hard block: verification_check items not done
    let pending_verifications = items_data
        .get("checklist_items")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|i| {
                    i.get("round_id").and_then(|v| v.as_str()) == Some(&round_id)
                        && i.get("classification").and_then(|v| v.as_str())
                            == Some("verification_check")
                        && i.get("state").and_then(|v| v.as_str()) != Some("done")
                        && i.get("deleted_at")
                            .and_then(|v| v.as_str())
                            .map(|s| s.is_empty())
                            .unwrap_or(true)
                })
                .count()
        })
        .unwrap_or(0);
    if pending_verifications > 0 {
        return Err(format!(
            "{} verification check(s) pending. Complete them before submitting.",
            pending_verifications
        ));
    }

    // Hard block: any item in state "blocked"
    let blocked_count = items_data
        .get("checklist_items")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|i| {
                    i.get("round_id").and_then(|v| v.as_str()) == Some(&round_id)
                        && i.get("state").and_then(|v| v.as_str()) == Some("blocked")
                        && i.get("deleted_at")
                            .and_then(|v| v.as_str())
                            .map(|s| s.is_empty())
                            .unwrap_or(true)
                })
                .count()
        })
        .unwrap_or(0);
    if blocked_count > 0 {
        return Err(format!(
            "{} item(s) blocked. Resolve or exclude them before submitting.",
            blocked_count
        ));
    }

    let files_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_files.json", false).await?;
    let mut files_data: serde_json::Value =
        serde_json::from_str(&files_json).map_err(|e| e.to_string())?;
    let snapshot_prefix = format!(
        "{}/shared/tenders/{}/rounds/{}/snapshot",
        org_id, engagement_id, round_id
    );

    let mut manifest_entries: Vec<serde_json::Value> = Vec::new();
    if let Some(arr) = files_data.get_mut("files").and_then(|v| v.as_array_mut()) {
        for f in arr.iter_mut() {
            if f.get("round_id").and_then(|v| v.as_str()) != Some(&round_id) {
                continue;
            }
            let local_path = f.get("local_path").and_then(|v| v.as_str()).unwrap_or("");
            if local_path.is_empty() || !Path::new(local_path).exists() {
                continue;
            }
            let file_id = f
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let file_name = f
                .get("file_name")
                .and_then(|v| v.as_str())
                .unwrap_or("file")
                .to_string();
            let snapshot_key = format!("{}/{}/{}", snapshot_prefix, file_id, file_name);

            reserve_write_budget(&app, &state, ApiBucket::Tenders, 1)?;
            let (client, bucket) = get_s3_client().await?;
            let body = ByteStream::from_path(local_path)
                .await
                .map_err(|e| format!("open {} failed: {}", file_name, e))?;
            client
                .put_object()
                .bucket(&bucket)
                .key(&snapshot_key)
                .body(body)
                .send()
                .await
                .map_err(|e| {
                    format!(
                        "snapshot upload failed for {}: {}",
                        file_name,
                        format_s3_error(e)
                    )
                })?;

            f["snapshot_key"] = serde_json::Value::String(snapshot_key.clone());
            f["updated_at"] = serde_json::Value::String(Utc::now().to_rfc3339());

            manifest_entries.push(serde_json::json!({
                "file_id": file_id,
                "file_name": file_name,
                "snapshot_key": snapshot_key,
            }));
        }
    }

    let manifest = serde_json::json!({
        "round_id": round_id,
        "engagement_id": engagement_id,
        "uploaded_at": Utc::now().to_rfc3339(),
        "files": manifest_entries,
    });
    {
        reserve_write_budget(&app, &state, ApiBucket::Tenders, 1)?;
        let (client, bucket) = get_s3_client().await?;
        let manifest_key = format!("{}/manifest.json", snapshot_prefix);
        client
            .put_object()
            .bucket(&bucket)
            .key(&manifest_key)
            .body(ByteStream::from(
                serde_json::to_vec(&manifest).map_err(|e| e.to_string())?,
            ))
            .content_type("application/json")
            .send()
            .await
            .map_err(|e| format!("manifest upload failed: {}", format_s3_error(e)))?;
    }

    let now = Utc::now().to_rfc3339();
    round["state"] = serde_json::Value::String("submitted".to_string());
    round["submitted_at"] = serde_json::Value::String(now.clone());
    round["snapshot_ref"] = serde_json::Value::String(snapshot_prefix.clone());
    round["updated_at"] = serde_json::Value::String(now.clone());

    let round_string = serde_json::to_string(&*round).map_err(|e| e.to_string())?;

    let receipt = serde_json::json!({
        "id": format!("rcpt-{}", round_id),
        "round_id": round_id,
        "file_id": null,
        "submitted_at": now,
        "submitted_by": submitted_by,
        "submission_method": "portal",
        "portal_reference": null,
        "notes": "",
        "superseded": false,
        "created_at": now,
        "updated_at": now,
    });
    let receipts_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_receipts.json", false).await?;
    let mut receipts_data: serde_json::Value =
        serde_json::from_str(&receipts_json).map_err(|e| e.to_string())?;
    if let Some(arr) = receipts_data
        .get_mut("receipts")
        .and_then(|v| v.as_array_mut())
    {
        arr.push(receipt);
    }

    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "tender_rounds.json",
        &serde_json::to_string(&rounds_data).map_err(|e| e.to_string())?,
    )?;
    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "tender_files.json",
        &serde_json::to_string(&files_data).map_err(|e| e.to_string())?,
    )?;
    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "tender_receipts.json",
        &serde_json::to_string(&receipts_data).map_err(|e| e.to_string())?,
    )?;

    Ok(round_string)
}

#[tauri::command]
pub async fn unsubmit_tender_round(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
    round_id: String,
) -> Result<String, String> {
    let rounds_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_rounds.json", false).await?;
    let mut rounds_data: serde_json::Value =
        serde_json::from_str(&rounds_json).map_err(|e| e.to_string())?;

    let round = rounds_data
        .get_mut("rounds")
        .and_then(|v| v.as_array_mut())
        .and_then(|arr| {
            arr.iter_mut()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(&round_id))
        })
        .ok_or_else(|| format!("Round {} not found", round_id))?;

    let current_state = round.get("state").and_then(|v| v.as_str()).unwrap_or("");
    if current_state != "submitted" {
        return Err(format!(
            "Cannot unsubmit round in state '{}'. Must be 'submitted'.",
            current_state
        ));
    }

    if let Some(submitted_at) = round.get("submitted_at").and_then(|v| v.as_str()) {
        if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(submitted_at) {
            let elapsed = Utc::now().signed_duration_since(dt.with_timezone(&Utc));
            if elapsed.num_hours() >= 24 {
                return Err("Cannot unsubmit more than 24 hours after submission.".to_string());
            }
        }
    }

    let now = Utc::now().to_rfc3339();
    round["state"] = serde_json::Value::String("preparing".to_string());
    round["submitted_at"] = serde_json::Value::Null;
    round["updated_at"] = serde_json::Value::String(now.clone());

    let round_string = serde_json::to_string(&*round).map_err(|e| e.to_string())?;

    let receipts_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_receipts.json", false).await?;
    let mut receipts_data: serde_json::Value =
        serde_json::from_str(&receipts_json).map_err(|e| e.to_string())?;
    if let Some(arr) = receipts_data
        .get_mut("receipts")
        .and_then(|v| v.as_array_mut())
    {
        for r in arr.iter_mut() {
            if r.get("round_id").and_then(|v| v.as_str()) == Some(&round_id) {
                r["superseded"] = serde_json::Value::Bool(true);
                r["updated_at"] = serde_json::Value::String(now.clone());
            }
        }
    }

    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "tender_rounds.json",
        &serde_json::to_string(&rounds_data).map_err(|e| e.to_string())?,
    )?;
    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "tender_receipts.json",
        &serde_json::to_string(&receipts_data).map_err(|e| e.to_string())?,
    )?;

    Ok(round_string)
}

#[tauri::command]
pub async fn record_round_outcome(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
    round_id: String,
    outcome: String,
    notes: Option<String>,
) -> Result<String, String> {
    let valid_outcomes = [
        "pending",
        "rejected",
        "withdrawn",
        "awarded_to_next",
        "awarded_to_project",
        "expired",
        "no_bid",
        "superseded",
    ];
    if !valid_outcomes.contains(&outcome.as_str()) {
        return Err(format!("Invalid outcome: {}", outcome));
    }

    let rounds_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_rounds.json", false).await?;
    let mut rounds_data: serde_json::Value =
        serde_json::from_str(&rounds_json).map_err(|e| e.to_string())?;

    let round = rounds_data
        .get_mut("rounds")
        .and_then(|v| v.as_array_mut())
        .and_then(|arr| {
            arr.iter_mut()
                .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(&round_id))
        })
        .ok_or_else(|| format!("Round {} not found", round_id))?;

    let current_state = round.get("state").and_then(|v| v.as_str()).unwrap_or("");
    if current_state == "closed" {
        return Err("Round is already closed.".to_string());
    }

    let now = Utc::now().to_rfc3339();
    round["state"] = serde_json::Value::String("closed".to_string());
    round["outcome"] = serde_json::Value::String(outcome.clone());
    round["outcome_at"] = serde_json::Value::String(now.clone());
    round["updated_at"] = serde_json::Value::String(now);

    if let Some(n) = notes {
        round["outcome_notes"] = serde_json::Value::String(n);
    }

    let terminal = matches!(
        outcome.as_str(),
        "rejected" | "withdrawn" | "expired" | "no_bid" | "superseded"
    );
    if terminal {
        if let Some(snapshot_ref) = round.get("snapshot_ref").and_then(|v| v.as_str()) {
            round["archive_ref"] = serde_json::Value::String(snapshot_ref.to_string());
        }
    }

    let round_string = serde_json::to_string(&*round).map_err(|e| e.to_string())?;

    write_tenders_file_local(
        &app,
        &state,
        &org_id,
        "tender_rounds.json",
        &serde_json::to_string(&rounds_data).map_err(|e| e.to_string())?,
    )?;

    Ok(round_string)
}

// ---------------------------------------------------------------------------
// Tracker number auto-generation
// Format: <INITIALS><YYMMDD><7-digit-sequence> e.g. VSC2612170000001
// Initials from company_profile.identity.company_initials if set,
// else first word of identity.trading_name (uppercase, max 4 chars),
// else "TND".
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn generate_tracker_no(
    app: AppHandle,
    state: State<'_, AppState>,
    org_id: String,
) -> Result<String, String> {
    let initials = {
        let cache_path = crate::compliance_cache_profile_path(&app, &org_id);
        let profile_json = if cache_path.exists() {
            std::fs::read_to_string(&cache_path).unwrap_or_else(|_| "{}".to_string())
        } else {
            let mut fetched: Option<String> = None;
            if reserve_write_budget(&app, &state, ApiBucket::Active, 1).is_ok() {
                if let Ok((client, bucket)) = get_s3_client().await {
                    let key = format!("{}/company_profile.json", org_id);
                    if let Ok(resp) = client.get_object().bucket(&bucket).key(&key).send().await {
                        if let Ok(body) = resp.body.collect().await {
                            let bytes = body.into_bytes();
                            if let Ok(s) = String::from_utf8(bytes.to_vec()) {
                                fetched = Some(s);
                            }
                        }
                    }
                }
            }
            if let Some(s) = fetched {
                let _ = std::fs::write(&cache_path, &s);
                s
            } else {
                "{}".to_string()
            }
        };
        let profile: serde_json::Value =
            serde_json::from_str(&profile_json).unwrap_or(serde_json::json!({}));

        let explicit = profile
            .get("identity")
            .and_then(|i| i.get("company_initials"))
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| {
                s.chars()
                    .filter(|c| c.is_alphanumeric())
                    .collect::<String>()
                    .to_uppercase()
            })
            .filter(|s| !s.is_empty());

        explicit.unwrap_or_else(|| {
            profile
                .get("identity")
                .and_then(|i| i.get("trading_name"))
                .and_then(|v| v.as_str())
                .and_then(|name| name.split_whitespace().next())
                .map(|w| {
                    w.chars()
                        .filter(|c| c.is_alphanumeric())
                        .take(4)
                        .collect::<String>()
                        .to_uppercase()
                })
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "TND".to_string())
        })
    };

    let yymmdd = Local::now().format("%y%m%d").to_string();
    let prefix = format!("{}{}", initials, yymmdd);

    let rounds_json =
        read_tenders_file_raw(&app, &state, &org_id, "tender_rounds.json", false).await?;
    let rounds_data: serde_json::Value =
        serde_json::from_str(&rounds_json).map_err(|e| e.to_string())?;

    let mut max_seq: u32 = 0;
    if let Some(rounds) = rounds_data.get("rounds").and_then(|v| v.as_array()) {
        for r in rounds {
            if let Some(tracker) = r.get("tracker_no").and_then(|v| v.as_str()) {
                if let Some(rest) = tracker.strip_prefix(&prefix) {
                    if let Ok(n) = rest.parse::<u32>() {
                        max_seq = max_seq.max(n);
                    }
                }
            }
        }
    }

    Ok(format!("{}{:07}", prefix, max_seq + 1))
}
