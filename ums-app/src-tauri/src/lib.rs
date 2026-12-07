// Path: ums-app/src-tauri/src/lib.rs
// Purpose: Tauri backend with 1-hour batch sync queue, tray menu, keyring credentials, caching, file logging, DevTools command, Autentico-backed authentication, and live JSON pipelines (Tasks, Calendar, Projects).

mod rbac;

use aws_config::BehaviorVersion;
use aws_sdk_s3::config::{
    Credentials, Region, RequestChecksumCalculation, ResponseChecksumValidation,
};
use aws_sdk_s3::primitives::ByteStream;
use aws_sdk_s3::Client;
use base64::{engine::general_purpose, Engine as _};
use chrono::{DateTime, Local, Utc};
use keyring::Entry;
use notify::{EventKind, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use walkdir::WalkDir;

// --- KEYRING ---
const KEYRING_SERVICE: &str = "com.petro-malamule.ums-app";
const KEYRING_ACCESS: &str = "filelu_access_key";
const KEYRING_SECRET: &str = "filelu_secret_key";
const KEYRING_ENDPOINT: &str = "filelu_endpoint";
const KEYRING_BUCKET: &str = "filelu_bucket";
const KEYRING_JWT: &str = "autentico_jwt";

fn keyring_entry(name: &str) -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, name).map_err(|e| format!("Keyring init failed: {}", e))
}

fn get_credential(name: &str) -> Result<String, String> {
    keyring_entry(name)?.get_password().map_err(|e| format!("Keyring get '{}' failed: {}", name, e))
}

fn set_credential(name: &str, value: &str) -> Result<(), String> {
    keyring_entry(name)?.set_password(value).map_err(|e| format!("Keyring set '{}' failed: {}", name, e))
}

fn delete_credential(name: &str) {
    if let Ok(entry) = keyring_entry(name) {
        let _ = entry.delete_credential();
    }
}

fn get_credential_or_env(keyring_name: &str, env_name: &str) -> Result<String, String> {
    if let Ok(v) = get_credential(keyring_name) {
        if !v.is_empty() { return Ok(v); }
    }
    std::env::var(env_name).map_err(|_| format!("Missing credential '{}'", keyring_name))
}

fn format_s3_error<E: std::fmt::Debug>(e: E) -> String {
    let err_str = format!("{:?}", e);
    if err_str.contains("Free plan daily request limit exceeded") {
        "Daily API limit exceeded. Please wait 24 hours.".to_string()
    } else if err_str.contains("AccessDenied") {
        "Access denied. Please check your FileLu credentials.".to_string()
    } else if err_str.contains("dispatch failure") || err_str.contains("connect") {
        "Network error. Please check your internet connection.".to_string()
    } else {
        "Unexpected cloud error. Please check logs.".to_string()
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct S3Object {
    pub key: String,
    pub size: u64,
    pub is_folder: bool,
    pub last_modified: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SyncConfig {
    pub local_path: String,
    pub sync_target_prefix: String,
    pub enabled: bool,
}

#[derive(Debug, Serialize, Clone)]
pub struct CredentialStatus {
    pub access_key_set: bool,
    pub secret_key_set: bool,
    pub endpoint_set: bool,
    pub bucket_set: bool,
    pub all_set: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum SyncMode {
    Active,
    UploadOnly,
    Disabled,
}

pub struct AppState {
    pub watchers: Mutex<HashMap<String, notify::RecommendedWatcher>>,
    pub pending_uploads: Mutex<HashMap<String, (PathBuf, Instant)>>,
    pub pending_json_writes: Mutex<HashMap<String, String>>,
    pub sync_mode: Mutex<SyncMode>,
}

fn log(msg: &str) {
    println!("[{}] {}", Local::now().format("%H:%M:%S"), msg);
}

fn sanitize_prefix(prefix: &str) -> String {
    if prefix.is_empty() || prefix.ends_with('/') {
        prefix.to_string()
    } else {
        format!("{}/", prefix)
    }
}

fn check_download_allowed(state: &State<'_, AppState>) -> Result<(), String> {
    let mode = state.sync_mode.lock().unwrap();
    match *mode {
        SyncMode::Active => Ok(()),
        SyncMode::UploadOnly => Err("Account suspended. Downloads disabled.".to_string()),
        SyncMode::Disabled => Err("Device revoked. All sync disabled.".to_string()),
    }
}

async fn get_s3_client() -> Result<(Client, String), String> {
    let _ = dotenvy::from_filename("../.env");
    let _ = dotenvy::from_filename(".env");

    let access_key = get_credential_or_env(KEYRING_ACCESS, "FILELU_ACCESS_KEY")?;
    let secret_key = get_credential_or_env(KEYRING_SECRET, "FILELU_SECRET_KEY")?;
    let endpoint = get_credential_or_env(KEYRING_ENDPOINT, "FILELU_ENDPOINT").unwrap_or_else(|_| "https://eu.s5lu.com".to_string());
    let bucket = get_credential_or_env(KEYRING_BUCKET, "FILELU_BUCKET").unwrap_or_else(|_| "ums-prod".to_string());

    let creds = Credentials::new(access_key, secret_key, None, None, "filelu");
    let config = aws_sdk_s3::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .credentials_provider(creds)
        .region(Region::new("eu-central"))
        .endpoint_url(endpoint)
        .force_path_style(true)
        .request_checksum_calculation(RequestChecksumCalculation::WhenRequired)
        .response_checksum_validation(ResponseChecksumValidation::WhenRequired)
        .build();

    Ok((Client::from_conf(config), bucket))
}

// --- DEVTOOLS COMMAND ---

#[tauri::command]
fn open_devtools(window: tauri::WebviewWindow) -> Result<(), String> {
    window.open_devtools();
    Ok(())
}

// --- FILELU CREDENTIALS ---

#[tauri::command]
async fn set_filelu_credentials(access_key: String, secret_key: String, endpoint: String, bucket: String) -> Result<(), String> {
    let current_access = get_credential(KEYRING_ACCESS).unwrap_or_default();
    let current_secret = get_credential(KEYRING_SECRET).unwrap_or_default();
    let new_access = if access_key.trim().is_empty() { current_access } else { access_key.trim().to_string() };
    let new_secret = if secret_key.trim().is_empty() { current_secret } else { secret_key.trim().to_string() };

    if new_access.is_empty() || new_secret.is_empty() {
        return Err("Access key and secret key are required for initial setup.".to_string());
    }

    set_credential(KEYRING_ACCESS, &new_access)?;
    set_credential(KEYRING_SECRET, &new_secret)?;
    if !endpoint.trim().is_empty() { set_credential(KEYRING_ENDPOINT, endpoint.trim())?; }
    if !bucket.trim().is_empty() { set_credential(KEYRING_BUCKET, bucket.trim())?; }
    log("FileLu credentials updated in keyring");
    Ok(())
}

#[tauri::command]
async fn get_filelu_credentials_status() -> Result<CredentialStatus, String> {
    let has = |name: &str| -> bool { get_credential(name).map(|v| !v.is_empty()).unwrap_or(false) };
    let access_key_set = has(KEYRING_ACCESS);
    let secret_key_set = has(KEYRING_SECRET);
    Ok(CredentialStatus {
        access_key_set, secret_key_set,
        endpoint_set: has(KEYRING_ENDPOINT), bucket_set: has(KEYRING_BUCKET),
        all_set: access_key_set && secret_key_set,
    })
}

#[tauri::command]
async fn clear_filelu_credentials() -> Result<(), String> {
    delete_credential(KEYRING_ACCESS);
    delete_credential(KEYRING_SECRET);
    delete_credential(KEYRING_ENDPOINT);
    delete_credential(KEYRING_BUCKET);
    Ok(())
}

// --- CONFIG ---

fn get_config_path(app: &tauri::AppHandle) -> PathBuf {
    let mut path = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
    path.push("sync_configs.json");
    path
}

#[tauri::command]
fn get_all_sync_configs(app: tauri::AppHandle) -> Vec<SyncConfig> {
    let path = get_config_path(&app);
    if let Ok(content) = std::fs::read_to_string(path) {
        if let Ok(configs) = serde_json::from_str::<Vec<SyncConfig>>(&content) { return configs; }
    }
    vec![]
}

fn write_all_sync_configs(app: &tauri::AppHandle, configs: &[SyncConfig]) -> Result<(), String> {
    let path = get_config_path(app);
    if let Some(parent) = path.parent() { std::fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
    let json = serde_json::to_string_pretty(configs).map_err(|e| e.to_string())?;
    std::fs::write(path, json).map_err(|e| e.to_string())?;
    Ok(())
}

fn stop_watcher_for_prefix(state: &State<'_, AppState>, prefix: &str) {
    let mut guard = state.watchers.lock().unwrap();
    if guard.remove(prefix).is_some() { log(&format!("Stopped watcher for prefix: {}", prefix)); }
}

#[tauri::command]
async fn save_sync_config(app: tauri::AppHandle, state: State<'_, AppState>, local_path: String, sync_target_prefix: String) -> Result<(), String> {
    let safe_target = sanitize_prefix(&sync_target_prefix);
    let mut configs = get_all_sync_configs(app.clone());
    configs.retain(|c| c.sync_target_prefix != safe_target);
    configs.push(SyncConfig { local_path: local_path.clone(), sync_target_prefix: safe_target.clone(), enabled: true });
    write_all_sync_configs(&app, &configs)?;

    stop_watcher_for_prefix(&state, &safe_target);
    start_watcher(app.clone(), state, local_path.clone(), safe_target.clone())?;

    let app_clone = app.clone();
    let target_clone = safe_target.clone();
    tauri::async_runtime::spawn(async move {
        let _ = perform_initial_sync(app_clone, local_path, target_clone).await;
    });
    Ok(())
}

// --- WATCHER LIFECYCLE ---

#[tauri::command]
async fn start_sync_for_user(app: tauri::AppHandle, state: State<'_, AppState>, user_path: String) -> Result<bool, String> {
    let safe_target = sanitize_prefix(&user_path);
    let configs = get_all_sync_configs(app.clone());
    let config = match configs.into_iter().find(|c| c.sync_target_prefix == safe_target && c.enabled) {
        Some(c) => c, None => return Ok(false),
    };

    if !Path::new(&config.local_path).exists() {
        log(&format!("Local sync folder missing: {}", config.local_path));
        return Ok(false);
    }

    { let guard = state.watchers.lock().unwrap(); if guard.contains_key(&safe_target) { return Ok(true); } }

    start_watcher(app.clone(), state, config.local_path.clone(), safe_target.clone())?;
    let app_clone = app.clone();
    let local_path = config.local_path.clone();
    tauri::async_runtime::spawn(async move {
        let _ = perform_initial_sync(app_clone, local_path, safe_target).await;
    });
    Ok(true)
}

#[tauri::command]
async fn stop_sync_for_user(state: State<'_, AppState>, user_path: String) -> Result<(), String> {
    let safe_target = sanitize_prefix(&user_path);
    stop_watcher_for_prefix(&state, &safe_target);
    Ok(())
}

// --- OPENER ---

#[tauri::command]
fn open_local_folder(path: String) -> Result<(), String> {
    tauri_plugin_opener::open_path(&path, None::<&str>).map_err(|e| format!("Failed to open folder: {}", e))
}

// --- WATCHER ---

fn start_watcher(app: tauri::AppHandle, state: State<'_, AppState>, path_str: String, target_prefix: String) -> Result<(), String> {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<notify::Event>();

    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        if let Ok(event) = res {
            if matches!(event.kind, EventKind::Create(_) | EventKind::Modify(_)) {
                let _ = tx.send(event);
            }
        }
    }).map_err(|e| e.to_string())?;

    watcher.watch(Path::new(&path_str), RecursiveMode::Recursive).map_err(|e| format!("Failed to watch folder: {}", e))?;
    { let mut guard = state.watchers.lock().unwrap(); guard.insert(target_prefix.clone(), watcher); }

    let app_handle = app.clone();
    let base_path = PathBuf::from(&path_str);
    let target_prefix_clone = target_prefix.clone();

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            for path in event.paths {
                if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                    if name.starts_with("~$") || name.ends_with(".tmp") || name == ".DS_Store" { continue; }
                }

                if let Ok(rel_path) = path.strip_prefix(&base_path) {
                    let rel_str = rel_path.to_string_lossy().replace("\\", "/");
                    let full_s3_key = format!("{}{}", target_prefix_clone, rel_str);

                    if path.is_dir() {
                        let key = format!("{}/", full_s3_key);
                        if let Ok((client, bucket)) = get_s3_client().await {
                            let _ = client.put_object().bucket(bucket).key(&key).body(ByteStream::from_static(b"")).send().await;
                        }
                    } else if path.is_file() {
                        let state = app_handle.state::<AppState>();
                        {
                            let mut guard = state.pending_uploads.lock().unwrap();
                            guard.insert(full_s3_key, (path.clone(), Instant::now()));
                        }
                        let _ = app_handle.emit("sync-status", serde_json::json!({ "status": "pending", "message": "File queued for sync." }));
                    }
                }
            }
        }
    });

    log(&format!("Started watching: {} -> {}", path_str, target_prefix));
    Ok(())
}

async fn upload_local_file(app: tauri::AppHandle, local_file_path: String, s3_key: String) -> Result<(), String> {
    let result = async {
        let (client, bucket) = get_s3_client().await?;
        let body = ByteStream::from_path(&local_file_path).await.map_err(|e| format!("Open error: {}", e))?;
        client.put_object().bucket(bucket).key(&s3_key).body(body).content_type("application/octet-stream").send().await.map_err(format_s3_error)?;
        Ok::<(), String>(())
    }.await;

    match result {
        Ok(_) => { log(&format!("Upload complete: {}", s3_key)); let _ = app.emit("upload-success", s3_key); Ok(()) }
        Err(e) => { log(&format!("Upload error: {}", e)); let _ = app.emit("upload-error", e.clone()); Err(e) }
    }
}

async fn perform_initial_sync(app: tauri::AppHandle, local_path: String, target_prefix: String) -> Result<(), String> {
    log(&format!("Starting initial directory sync for {}", target_prefix));
    let base_path = PathBuf::from(&local_path);

    for entry in WalkDir::new(&base_path).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();
        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
            if name.starts_with("~$") || name.ends_with(".tmp") || name == ".DS_Store" { continue; }
        }
        if let Ok(rel_path) = path.strip_prefix(&base_path) {
            let rel_str = rel_path.to_string_lossy().replace("\\", "/");
            let full_s3_key = format!("{}{}", target_prefix, rel_str);
            if path.is_dir() {
                let key = format!("{}/", full_s3_key);
                if let Ok((client, bucket)) = get_s3_client().await {
                    let _ = client.put_object().bucket(bucket).key(&key).body(ByteStream::from_static(b"")).send().await;
                }
            } else if path.is_file() {
                let _ = upload_local_file(app.clone(), path.to_string_lossy().to_string(), full_s3_key).await;
            }
        }
    }
    log("Initial sync finished.");
    Ok(())
}

// --- BATCH SYNC LOGIC ---

async fn flush_pending_json(app: tauri::AppHandle, state: State<'_, AppState>) {
    let pending: Vec<(String, String)> = {
        let mut guard = state.pending_json_writes.lock().unwrap();
        guard.drain().collect()
    };

    if pending.is_empty() { return; }

    if let Ok((client, bucket)) = get_s3_client().await {
        for (key, json) in pending {
            let body = ByteStream::from(json.into_bytes());
            match client.put_object().bucket(&bucket).key(&key).body(body).content_type("application/json").send().await {
                Ok(_) => {
                    log(&format!("Synced JSON: {}", key));
                    // Update meta timestamp so the hourly poller does not re-download this file.
                    if let Ok(head) = client.head_object().bucket(&bucket).key(&key).send().await {
                        if let Some(lm) = head.last_modified() {
                            let parts: Vec<&str> = key.split('/').collect();
                            if parts.len() >= 2 {
                                let org_id = parts[0];
                                let file_name = parts[parts.len() - 1];
                                let meta_path = get_json_meta_path(&app, org_id, file_name);
                                let _ = std::fs::write(&meta_path, lm.to_string());
                            }
                        }
                    }
                }
                Err(e) => log(&format!("Failed to sync JSON {}: {}", key, format_s3_error(e))),
            }
        }
    }
}

#[tauri::command]
async fn flush_pending_uploads(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let files_to_upload: Vec<(String, PathBuf)> = {
        let mut guard = state.pending_uploads.lock().unwrap();
        guard.drain().map(|(k, (p, _))| (k, p)).collect()
    };

    let count = files_to_upload.len();
    if count > 0 {
        let _ = app.emit("sync-status", serde_json::json!({ "status": "flushing", "message": format!("Syncing {} files to cloud...", count) }));
        for (rel_key, path) in files_to_upload {
            let _ = upload_local_file(app.clone(), path.to_string_lossy().to_string(), rel_key).await;
        }
        let _ = app.emit("sync-status", serde_json::json!({ "status": "success", "message": "Background sync complete." }));
    }

    // Also flush JSONs
    flush_pending_json(app.clone(), state).await;

    Ok(())
}

// --- FILE PREVIEW & CACHE ---

#[tauri::command]
async fn read_local_file_as_base64(local_root: String, s3_key: String, user_path: String) -> Result<String, String> {
    let safe_user_path = sanitize_prefix(&user_path);
    let relative_path = s3_key.strip_prefix(&safe_user_path).unwrap_or(&s3_key);
    let full_path = PathBuf::from(&local_root).join(relative_path);

    if !full_path.exists() {
        return Err("File not found locally".to_string());
    }

    let bytes = tokio::fs::read(&full_path).await.map_err(|e| format!("Failed to read local file: {}", e))?;
    Ok(general_purpose::STANDARD.encode(&bytes))
}

fn cache_dir(app: &tauri::AppHandle) -> PathBuf {
    let mut path = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
    path.push("file_cache");
    let _ = std::fs::create_dir_all(&path);
    path
}

fn cache_key(s3_key: &str) -> String {
    let mut hasher = DefaultHasher::new();
    s3_key.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

#[derive(Serialize, Deserialize)]
struct CacheMeta {
    s3_key: String,
    last_modified: String,
    cached_at: i64,
    size: u64,
}

fn get_cache_paths(app: &tauri::AppHandle, s3_key: &str) -> (PathBuf, PathBuf) {
    let dir = cache_dir(app);
    let key_hash = cache_key(s3_key);
    let ext = Path::new(s3_key).extension().and_then(|e| e.to_str()).unwrap_or("bin");
    let cache_file = dir.join(format!("{}.{}", key_hash, ext));
    let meta_file = dir.join(format!("{}.meta.json", key_hash));
    (cache_file, meta_file)
}

#[tauri::command]
async fn cache_file_from_cloud(app: tauri::AppHandle, state: State<'_, AppState>, s3_key: String, last_modified: String, force_refresh: bool) -> Result<String, String> {
    check_download_allowed(&state)?;
    let (cache_file, meta_file) = get_cache_paths(&app, &s3_key);
    let now = Local::now().timestamp();

    if !force_refresh && cache_file.exists() && meta_file.exists() {
        if let Ok(meta_str) = std::fs::read_to_string(&meta_file) {
            if let Ok(meta) = serde_json::from_str::<CacheMeta>(&meta_str) {
                if meta.last_modified == last_modified {
                    let bytes = std::fs::read(&cache_file).map_err(|e| e.to_string())?;
                    log(&format!("Cache HIT for {} (v: {})", s3_key, last_modified));
                    return Ok(general_purpose::STANDARD.encode(&bytes));
                }
            }
        }
    }

    log(&format!("Cache MISS for {}. Downloading from cloud...", s3_key));
    let (client, bucket) = get_s3_client().await?;
    let resp = client.get_object().bucket(bucket).key(&s3_key).send().await.map_err(format_s3_error)?;
    let bytes = resp.body.collect().await.map_err(|e| format!("Read error: {}", e))?.into_bytes();
    let size = bytes.len() as u64;

    let _ = std::fs::write(&cache_file, &bytes);
    let meta = CacheMeta { s3_key: s3_key.clone(), last_modified: last_modified.clone(), cached_at: now, size };
    if let Ok(json) = serde_json::to_string(&meta) {
        let _ = std::fs::write(&meta_file, json);
    }

    let _ = evict_cache_if_needed(&cache_dir(&app), 500 * 1024 * 1024);
    Ok(general_purpose::STANDARD.encode(&bytes))
}

#[tauri::command]
async fn open_file_natively(app: tauri::AppHandle, state: State<'_, AppState>, s3_key: String, local_root: Option<String>, user_path: String, last_modified: String) -> Result<(), String> {
    check_download_allowed(&state)?;
    if let Some(root) = local_root {
        let safe_user_path = sanitize_prefix(&user_path);
        let relative_path = s3_key.strip_prefix(&safe_user_path).unwrap_or(&s3_key);
        let full_path = PathBuf::from(&root).join(relative_path);

        if full_path.exists() {
            log(&format!("Opening locally: {:?}", full_path));
            return tauri_plugin_opener::open_path(full_path, None::<&str>).map_err(|e| e.to_string());
        }
    }

    let (cache_file, meta_file) = get_cache_paths(&app, &s3_key);
    let now = Local::now().timestamp();

    if cache_file.exists() && meta_file.exists() {
        if let Ok(meta_str) = std::fs::read_to_string(&meta_file) {
            if let Ok(meta) = serde_json::from_str::<CacheMeta>(&meta_str) {
                if meta.last_modified == last_modified {
                    log(&format!("Opening from CACHE: {:?}", cache_file));
                    return tauri_plugin_opener::open_path(cache_file, None::<&str>).map_err(|e| e.to_string());
                }
            }
        }
    }

    log(&format!("Downloading for native open: {}", s3_key));
    let (client, bucket) = get_s3_client().await?;
    let resp = client.get_object().bucket(bucket).key(&s3_key).send().await.map_err(format_s3_error)?;
    let bytes = resp.body.collect().await.map_err(|e| e.to_string())?.into_bytes();
    let size = bytes.len() as u64;

    let _ = std::fs::write(&cache_file, &bytes);
    let meta = CacheMeta { s3_key: s3_key.clone(), last_modified, cached_at: now, size };
    if let Ok(json) = serde_json::to_string(&meta) {
        let _ = std::fs::write(&meta_file, json);
    }
    let _ = evict_cache_if_needed(&cache_dir(&app), 500 * 1024 * 1024);

    tauri_plugin_opener::open_path(cache_file, None::<&str>).map_err(|e| e.to_string())
}

fn evict_cache_if_needed(dir: &PathBuf, max_bytes: u64) -> std::io::Result<()> {
    let mut entries: Vec<(PathBuf, u64, i64)> = Vec::new();
    let mut total: u64 = 0;

    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("json") { continue; }

            if let Ok(meta) = entry.metadata() {
                let cached_at = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs() as i64).unwrap_or(0);
                total += meta.len();
                entries.push((path, meta.len(), cached_at));
            }
        }
    }

    if total <= max_bytes { return Ok(()); }

    entries.sort_by_key(|(_, _, t)| *t);
    for (path, size, _) in entries {
        if total <= max_bytes { break; }
        let _ = std::fs::remove_file(&path);
        let meta_path = path.with_extension("meta.json");
        let _ = std::fs::remove_file(&meta_path);
        total = total.saturating_sub(size);
    }
    Ok(())
}

#[tauri::command]
fn clear_file_cache(app: tauri::AppHandle) -> Result<(), String> {
    let dir = cache_dir(&app);
    if let Ok(rd) = std::fs::read_dir(&dir) {
        for entry in rd.flatten() {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(())
}

// --- LOCAL LISTING ---

#[tauri::command]
fn list_local_files(local_root: String, current_prefix: String, user_path: String) -> Result<Vec<S3Object>, String> {
    let base = PathBuf::from(&local_root);
    let user_base = sanitize_prefix(&user_path);

    let rel_prefix = current_prefix.strip_prefix(&user_base).unwrap_or("").trim_start_matches('/');
    let search_dir = base.join(rel_prefix);

    if !search_dir.exists() { return Ok(vec![]); }

    let mut objects = Vec::new();
    let entries = std::fs::read_dir(&search_dir).map_err(|e| format!("Local read error: {}", e))?;

    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
        if name.starts_with('~') || name == ".DS_Store" { continue; }

        let metadata = entry.metadata().map_err(|e| e.to_string())?;
        let is_folder = metadata.is_dir();
        let key = format!("{}{}{}", current_prefix, name, if is_folder { "/" } else { "" });

        let last_modified = metadata.modified().ok().map(|t| {
            let dt: chrono::DateTime<chrono::Utc> = t.into();
            dt.to_rfc3339()
        });

        objects.push(S3Object {
            key, size: if is_folder { 0 } else { metadata.len() }, is_folder, last_modified,
        });
    }
    Ok(objects)
}

// --- IT SUPPORT (PING IT) ---

#[tauri::command]
async fn send_it_alert(user_name: String, user_org: String, user_dept: String, issue: String) -> Result<(), String> {
    let (client, bucket) = get_s3_client().await?;
    let now = Local::now();
    let file_timestamp = now.format("%Y-%m-%d_%H-%M-%S").to_string();
    let human_timestamp = now.format("%Y-%m-%d %H:%M:%S").to_string();
    let key = format!("{}/it_alerts/{}_{}.json", user_org, file_timestamp, user_name.replace(" ", "_"));

    let payload = serde_json::json!({
        "user_name": user_name, "user_org": user_org, "user_dept": user_dept, "issue": issue, "timestamp": human_timestamp, "status": "open"
    });

    let body = ByteStream::from(serde_json::to_vec(&payload).map_err(|e| e.to_string())?);
    client.put_object().bucket(bucket).key(&key).body(body).content_type("application/json").send().await.map_err(format_s3_error)?;
    log(&format!("IT Alert saved to S3: {}", key));
    Ok(())
}

async fn poll_it_alerts(app: tauri::AppHandle) {
    let mut last_seen_key = String::new();
    tokio::time::sleep(Duration::from_secs(10)).await;

    loop {
        if let Ok((client, bucket)) = get_s3_client().await {
            if let Ok(resp) = client.list_objects_v2().bucket(&bucket).prefix("VSC Mining/it_alerts/").send().await {
                if let Some(contents) = resp.contents {
                    if last_seen_key.is_empty() {
                        if let Some(newest) = contents.last() { if let Some(k) = &newest.key { last_seen_key = k.clone(); } }
                    } else {
                        for obj in contents {
                            if let Some(key) = &obj.key {
                                if key > &last_seen_key && key.ends_with(".json") {
                                    let msg = format!("New IT Alert from {}", key.split('_').next_back().unwrap_or("User").replace(".json", ""));
                                    let _ = app.notification().builder().title("Ubuveil IT Support").body(&msg).show();
                                    last_seen_key = key.clone();
                                }
                            }
                        }
                    }
                }
            }
        }
        tokio::time::sleep(Duration::from_secs(3600)).await;
    }
}

// --- STORAGE USAGE & LISTING ---

#[tauri::command]
async fn get_storage_usage() -> Result<u64, String> {
    let (client, bucket) = get_s3_client().await?;
    let mut total_size = 0u64;
    let mut continuation_token: Option<String> = None;

    loop {
        let mut req = client.list_objects_v2().bucket(&bucket);
        if let Some(token) = &continuation_token { req = req.continuation_token(token); }
        let resp = req.send().await.map_err(format_s3_error)?;

        if let Some(contents) = resp.contents {
            for obj in contents { total_size += obj.size.unwrap_or(0) as u64; }
        }
        if resp.is_truncated == Some(true) { continuation_token = resp.next_continuation_token; } else { break; }
    }
    Ok(total_size)
}

#[tauri::command]
async fn list_files(state: State<'_, AppState>, prefix: Option<String>) -> Result<Vec<S3Object>, String> {
    check_download_allowed(&state)?;
    let raw_prefix = prefix.unwrap_or_default();
    let search_prefix = sanitize_prefix(&raw_prefix);
    let (client, bucket) = get_s3_client().await?;
    let resp = client.list_objects_v2().bucket(bucket).prefix(&search_prefix).delimiter("/").send().await.map_err(format_s3_error)?;

    let mut objects = Vec::new();
    if let Some(prefixes) = resp.common_prefixes {
        for p in prefixes {
            if let Some(p_prefix) = p.prefix {
                let display_name = p_prefix.strip_prefix(&search_prefix).unwrap_or(&p_prefix).to_string();
                if !display_name.is_empty() { objects.push(S3Object { key: p_prefix, size: 0, is_folder: true, last_modified: None }); }
            }
        }
    }
    if let Some(contents) = resp.contents {
        for object in contents {
            let last_mod = object.last_modified().map(|dt| dt.to_string());
            let size = object.size.unwrap_or(0) as u64;
            if let Some(key) = object.key {
                if key == search_prefix { continue; }
                let normalized_key = key.trim_end_matches('/');
                let has_extension = normalized_key.split('/').next_back().unwrap_or("").contains('.');
                let is_folder = key.ends_with('/') || (size == 0 && !has_extension);
                if is_folder {
                    let exists = objects.iter().any(|o| o.key.trim_end_matches('/') == normalized_key);
                    if exists { continue; }
                    objects.push(S3Object { key: format!("{}/", normalized_key), size: 0, is_folder: true, last_modified: last_mod });
                } else {
                    objects.push(S3Object { key, size, is_folder: false, last_modified: last_mod });
                }
            }
        }
    }
    Ok(objects)
}

#[tauri::command]
async fn create_folder(folder_name: String, current_prefix: String) -> Result<(), String> {
    let safe_prefix = sanitize_prefix(&current_prefix);
    let key = format!("{}{}/", safe_prefix, folder_name);
    let (client, bucket) = get_s3_client().await?;
    client.put_object().bucket(bucket).key(&key).body(ByteStream::from_static(b"")).send().await.map_err(format_s3_error)?;
    Ok(())
}

#[tauri::command]
async fn delete_object(key: String) -> Result<(), String> {
    let (client, bucket) = get_s3_client().await?;
    client.delete_object().bucket(bucket).key(&key).send().await.map_err(format_s3_error)?;
    Ok(())
}

#[tauri::command]
async fn get_share_url(state: State<'_, AppState>, key: String) -> Result<String, String> {
    check_download_allowed(&state)?;
    let (client, bucket) = get_s3_client().await?;
    let presigning_config = aws_sdk_s3::presigning::PresigningConfig::builder().expires_in(Duration::from_secs(3600)).build().map_err(|e| format!("Failed to build presigning config: {}", e))?;
    let presigned_req = client.get_object().bucket(bucket).key(key).presigned(presigning_config).await.map_err(|e| format!("Failed to generate URL: {:?}", e))?;
    Ok(presigned_req.uri().to_string())
}

#[tauri::command]
async fn upload_file(app: tauri::AppHandle, file_path: String, current_prefix: String) -> Result<(), String> {
    let safe_prefix = sanitize_prefix(&current_prefix);
    let file_name = Path::new(&file_path).file_name().and_then(|n| n.to_str()).ok_or("Invalid file name")?.to_string();
    let key = format!("{}{}", safe_prefix, file_name);
    tauri::async_runtime::spawn(async move { let _ = upload_local_file(app, file_path, key).await; });
    Ok(())
}

#[tauri::command]
async fn download_file(app: tauri::AppHandle, state: State<'_, AppState>, key: String) -> Result<String, String> {
    check_download_allowed(&state)?;
    let (client, bucket) = get_s3_client().await?;
    let resp = client.get_object().bucket(bucket).key(&key).send().await.map_err(format_s3_error)?;
    let bytes = resp.body.collect().await.map_err(|e| format!("Failed to read body: {}", e))?.into_bytes();
    let file_name = key.split('/').next_back().unwrap_or("downloaded_file");
    let download_dir = app.path().download_dir().map_err(|e| format!("Could not find Downloads folder: {}", e))?;
    let dest_path = download_dir.join(file_name);
    tokio::fs::write(&dest_path, bytes).await.map_err(|e| format!("Failed to save file: {}", e))?;
    Ok(dest_path.to_string_lossy().to_string())
}

// --- COMPANY PROFILE & COMPLIANCE ---

#[tauri::command]
async fn get_company_profile(org_id: String) -> Result<String, String> {
    let (client, bucket) = get_s3_client().await?;
    let key = format!("{}/company_profile.json", org_id);
    match client.get_object().bucket(&bucket).key(&key).send().await {
        Ok(resp) => {
            let bytes = resp.body.collect().await.map_err(|e| e.to_string())?.into_bytes();
            String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string())
        }
        Err(_) => Ok("{}".to_string()),
    }
}

#[tauri::command]
async fn save_company_profile(org_id: String, profile_json: String) -> Result<(), String> {
    let (client, bucket) = get_s3_client().await?;
    let key = format!("{}/company_profile.json", org_id);
    let body = ByteStream::from(profile_json.into_bytes());
    client.put_object().bucket(bucket).key(&key).body(body)
        .content_type("application/json").send().await
        .map_err(format_s3_error)?;
    Ok(())
}

#[derive(serde::Serialize)]
struct ComplianceAlert {
    name: String,
    status: String,
    days_until_expiry: i64,
}

#[tauri::command]
async fn check_compliance_alerts(org_id: String) -> Result<Vec<ComplianceAlert>, String> {
    let (client, bucket) = get_s3_client().await?;
    let key = format!("{}/company_profile.json", org_id);
    let resp = match client.get_object().bucket(&bucket).key(&key).send().await {
        Ok(r) => r,
        Err(_) => return Ok(vec![]),
    };
    let bytes = resp.body.collect().await.map_err(|e| e.to_string())?.into_bytes();
    let json: serde_json::Value = match serde_json::from_slice(&bytes) {
        Ok(v) => v,
        Err(_) => return Ok(vec![]),
    };
    let families = json.get("compliance_docs")
        .and_then(|v| v.as_array()).cloned().unwrap_or_default();

    let mut alerts = Vec::new();
    let today = Local::now().date_naive();

    for family in families {
        let name = family.get("name").and_then(|v| v.as_str()).unwrap_or("Unknown").to_string();

        let versions = family.get("versions").and_then(|v| v.as_array()).cloned().unwrap_or_default();
        let mut best: Option<(String, String, String)> = None;
        for v in versions {
            let issued = v.get("issued_date").and_then(|x| x.as_str()).unwrap_or("").to_string();
            let expiry = v.get("expiry_date").and_then(|x| x.as_str()).unwrap_or("").to_string();
            let uploaded = v.get("uploaded_at").and_then(|x| x.as_str()).unwrap_or("").to_string();
            match &best {
                None => best = Some((issued, expiry, uploaded)),
                Some((bi, _, bu)) => {
                    let cur = chrono::NaiveDate::parse_from_str(&issued, "%Y-%m-%d").ok();
                    let prev = chrono::NaiveDate::parse_from_str(bi, "%Y-%m-%d").ok();
                    let take = match (cur, prev) {
                        (Some(c), Some(p)) => c > p || (c == p && uploaded.as_str() > bu.as_str()),
                        (Some(_), None) => true,
                        _ => false,
                    };
                    if take {
                        best = Some((issued, expiry, uploaded));
                    }
                }
            }
        }

        let expiry_str = match best {
            Some((_, e, _)) => e,
            None => continue,
        };
        if expiry_str.is_empty() { continue; }

        if let Ok(expiry) = chrono::NaiveDate::parse_from_str(&expiry_str, "%Y-%m-%d") {
            let days = (expiry - today).num_days();
            if days < 0 {
                alerts.push(ComplianceAlert { name, status: "expired".to_string(), days_until_expiry: days });
            } else if days <= 30 {
                alerts.push(ComplianceAlert { name, status: "expiring".to_string(), days_until_expiry: days });
            }
        }
    }
    Ok(alerts)
}

#[tauri::command]
async fn upload_compliance_doc(org_id: String, doc_id: String, local_path: String, filename: String) -> Result<String, String> {
    let (client, bucket) = get_s3_client().await?;
    let key = format!("{}/shared/compliance/{}-{}", org_id, doc_id, filename);
    let body = ByteStream::from_path(&local_path).await.map_err(|e| e.to_string())?;
    client.put_object().bucket(bucket).key(&key).body(body)
        .content_type("application/octet-stream").send().await
        .map_err(format_s3_error)?;
    Ok(key)
}

// --- AUTENTICO AUTHENTICATION ---

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct User {
    pub id: String,
    pub name: String,
    pub role: String,
    pub org: String,
    pub orgs: Vec<String>,
    pub dept: String,
    pub path: String,
    pub email: String,
    pub capabilities: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct JwtClaims {
    sub: String,
    exp: i64,
    user_metadata: serde_json::Value,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct LoginResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct ValidateResponse {
    pub status: String,
    pub server_time: String,
    #[serde(default)]
    pub suspended_at: Option<String>,
    #[serde(default)]
    pub revoked_at: Option<String>,
}

fn get_autentico_url() -> Result<String, String> {
    let _ = dotenvy::from_filename("../.env");
    let _ = dotenvy::from_filename(".env");
    Ok(std::env::var("UMS_AUTENTICO_URL")
        .unwrap_or_else(|_| "http://192.168.0.195:8080".to_string()))
}

fn get_last_validate_path(app: &tauri::AppHandle) -> PathBuf {
    let mut path = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
    path.push("last_validate.txt");
    path
}

fn get_last_validate(app: &tauri::AppHandle) -> Option<chrono::DateTime<chrono::Utc>> {
    let path = get_last_validate_path(app);
    let content = std::fs::read_to_string(path).ok()?;
    chrono::DateTime::parse_from_rfc3339(content.trim()).ok()
        .map(|dt| dt.with_timezone(&chrono::Utc))
}

fn set_last_validate(app: &tauri::AppHandle, server_time: &str) {
    let path = get_last_validate_path(app);
    if let Some(parent) = path.parent() { let _ = std::fs::create_dir_all(parent); }
    let _ = std::fs::write(path, server_time);
}

fn verify_jwt(token: &str) -> Result<JwtClaims, String> {
    let pem = include_str!("../keys/autentico-public.pem");
    let decoding_key = jsonwebtoken::DecodingKey::from_rsa_pem(pem.as_bytes())
        .map_err(|e| format!("Bad public key: {}", e))?;

    let mut validation = jsonwebtoken::Validation::new(jsonwebtoken::Algorithm::RS256);
    validation.set_issuer(&["autentico"]);
    validation.set_audience(&["ums-desktop"]);
    validation.validate_exp = true;

    let token_data = jsonwebtoken::decode::<JwtClaims>(token, &decoding_key, &validation)
        .map_err(|e| format!("Invalid token: {}", e))?;

    Ok(token_data.claims)
}

fn translate_to_user(claims: &JwtClaims) -> Result<User, String> {
    let meta = &claims.user_metadata;
    let role = meta.get("role").and_then(|v| v.as_str()).ok_or("Missing role claim")?;
    Ok(User {
        id: claims.sub.clone(),
        name: meta.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        email: meta.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        role: role.to_string(),
        org: meta.get("org").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        orgs: meta.get("orgs").and_then(|v| v.as_array())
            .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
            .unwrap_or_default(),
        dept: meta.get("dept").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        path: meta.get("path").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        capabilities: crate::rbac::capabilities_for_role(role),
    })
}

async fn fetch_validate_and_cache_server_time(
    app: &tauri::AppHandle,
    client: &reqwest::Client,
    base_url: &str,
    token: &str,
) -> Result<ValidateResponse, String> {
    let resp = client
        .post(format!("{}/api/v1/auth/validate", base_url))
        .header("X-Autentico-API-Version", "1")
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| format!("Validate failed: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Validate returned {}", resp.status()));
    }

    let body: ValidateResponse = resp.json().await.map_err(|e| e.to_string())?;
    set_last_validate(app, &body.server_time);
    Ok(body)
}

#[tauri::command]
async fn autentico_login(app: tauri::AppHandle, state: State<'_, AppState>, username: String, password: String) -> Result<LoginResponse, String> {
    let base_url = get_autentico_url()?;
    let client = reqwest::Client::new();

    let resp = client
        .post(format!("{}/api/v1/auth/login", base_url))
        .header("X-Autentico-API-Version", "1")
        .json(&serde_json::json!({"username": username, "password": password}))
        .send()
        .await
        .map_err(|e| format!("Cannot reach auth server: {}", e))?;

    let status = resp.status();
    let body: serde_json::Value = resp.json().await.map_err(|e| format!("Bad response: {}", e))?;

    if !status.is_success() {
        let msg = body.get("message").and_then(|v| v.as_str()).unwrap_or("Login failed").to_string();
        return Err(msg);
    }

    let token = body.get("token").and_then(|v| v.as_str()).ok_or("Missing token in response")?.to_string();
    let claims = verify_jwt(&token)?;
    let user = translate_to_user(&claims)?;

    set_credential(KEYRING_JWT, &token)?;
    *state.sync_mode.lock().unwrap() = SyncMode::Active;

    if let Err(e) = fetch_validate_and_cache_server_time(&app, &client, &base_url, &token).await {
        log(&format!("Post-login validate failed (non-fatal): {}", e));
    }

    Ok(LoginResponse { token, user })
}

#[tauri::command]
async fn autentico_logout(state: State<'_, AppState>) -> Result<(), String> {
    if let Ok(token) = get_credential(KEYRING_JWT) {
        if !token.is_empty() {
            if let Ok(base_url) = get_autentico_url() {
                let client = reqwest::Client::new();
                let _ = client
                    .post(format!("{}/api/v1/auth/logout", base_url))
                    .header("X-Autentico-API-Version", "1")
                    .header("Authorization", format!("Bearer {}", token))
                    .send()
                    .await;
            }
        }
    }
    delete_credential(KEYRING_JWT);
    *state.sync_mode.lock().unwrap() = SyncMode::Active;
    Ok(())
}

#[tauri::command]
async fn autentico_validate(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<ValidateResponse, String> {
    let token = get_credential(KEYRING_JWT).map_err(|_| "No session".to_string())?;
    if token.is_empty() { return Err("No session".to_string()); }
    let base_url = get_autentico_url()?;
    let client = reqwest::Client::new();

    let resp = client
        .post(format!("{}/api/v1/auth/validate", base_url))
        .header("X-Autentico-API-Version", "1")
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| format!("Cannot reach auth server: {}", e))?;

    let status = resp.status();
    let body: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;

    if status.as_u16() == 401 {
        return Err("invalid_token".to_string());
    }
    if !status.is_success() {
        return Err(format!("Auth server error: {}", status));
    }

    let validate: ValidateResponse = serde_json::from_value(body).map_err(|e| e.to_string())?;
    set_last_validate(&app, &validate.server_time);

    let mut mode = state.sync_mode.lock().unwrap();
    if validate.status == "suspended" {
        *mode = SyncMode::UploadOnly;
    } else if validate.status == "revoked" {
        *mode = SyncMode::Disabled;
    } else {
        *mode = SyncMode::Active;
    }

    Ok(validate)
}

#[tauri::command]
async fn autentico_refresh(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<LoginResponse, String> {
    let token = get_credential(KEYRING_JWT).map_err(|_| "No session".to_string())?;
    if token.is_empty() { return Err("No session".to_string()); }
    let base_url = get_autentico_url()?;
    let client = reqwest::Client::new();

    let resp = client
        .post(format!("{}/api/v1/auth/refresh", base_url))
        .header("X-Autentico-API-Version", "1")
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| format!("Cannot reach auth server: {}", e))?;

    let status = resp.status();
    let body: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;

    if !status.is_success() {
        let msg = body.get("message").and_then(|v| v.as_str()).unwrap_or("Refresh failed").to_string();
        return Err(msg);
    }

    let new_token = body.get("token").and_then(|v| v.as_str()).ok_or("Missing token")?.to_string();
    let claims = verify_jwt(&new_token)?;
    let user = translate_to_user(&claims)?;

    set_credential(KEYRING_JWT, &new_token)?;
    *state.sync_mode.lock().unwrap() = SyncMode::Active;

    if let Err(e) = fetch_validate_and_cache_server_time(&app, &client, &base_url, &new_token).await {
        log(&format!("Post-refresh validate failed (non-fatal): {}", e));
    }

    Ok(LoginResponse { token: new_token, user })
}

#[tauri::command]
async fn get_cached_user(app: tauri::AppHandle) -> Result<Option<User>, String> {
    let token = match get_credential(KEYRING_JWT) {
        Ok(t) if !t.is_empty() => t,
        _ => return Ok(None),
    };

    let claims = match verify_jwt(&token) {
        Ok(c) => c,
        Err(e) => {
            log(&format!("Cached JWT verify failed: {}", e));
            return Ok(None);
        }
    };

    let now = chrono::Utc::now().timestamp();
    if claims.exp <= now {
        return Ok(None);
    }

    if let Some(last) = get_last_validate(&app) {
        let elapsed = chrono::Utc::now().signed_duration_since(last);
        if elapsed.num_days() > 30 {
            return Ok(None);
        }
    }

    Ok(Some(translate_to_user(&claims)?))
}

// --- SHARED JSON CACHE HELPERS ---
fn get_shared_json_path(app: &tauri::AppHandle, org_id: &str, file_name: &str) -> PathBuf {
    let mut path = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
    path.push("shared");
    path.push(org_id);
    let _ = std::fs::create_dir_all(&path);
    path.push(file_name);
    path
}

fn get_json_meta_path(app: &tauri::AppHandle, org_id: &str, file_name: &str) -> PathBuf {
    let mut path = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
    path.push("shared");
    path.push(org_id);
    let _ = std::fs::create_dir_all(&path);
    path.push(format!("{}.meta", file_name));
    path
}

// --- TASKS PIPELINE ---

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: String,
    pub category: String,
    pub status: String,
    pub priority: String,
    pub assignee_id: String,
    pub created_by: String,
    pub project_id: Option<String>,
    pub due_date: Option<String>,
    pub completed_at: Option<String>,
    pub archived: bool,
    pub blocked_reason: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TasksData {
    pub schema_version: i32,
    pub tasks: Vec<Task>,
}

#[tauri::command]
async fn read_tasks(app: tauri::AppHandle, org_id: String, force_refresh: bool) -> Result<String, String> {
    let local_path = get_shared_json_path(&app, &org_id, "tasks.json");
    let meta_path = get_json_meta_path(&app, &org_id, "tasks.json");

    let mut json = if !force_refresh && local_path.exists() {
        std::fs::read_to_string(&local_path).unwrap_or_default()
    } else {
        String::new()
    };

    if json.is_empty() {
        let (client, bucket) = get_s3_client().await?;
        let key = format!("{}/shared/tasks/tasks.json", org_id);
        match client.get_object().bucket(&bucket).key(&key).send().await {
            Ok(resp) => {
                let lm = resp.last_modified().map(|t| t.to_string());
                let bytes = resp.body.collect().await.map_err(|e| e.to_string())?.into_bytes();
                json = String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string())?;
                std::fs::write(&local_path, &json).map_err(|e| e.to_string())?;
                if let Some(lm) = lm { let _ = std::fs::write(&meta_path, lm); }
            }
            // File does not exist in the cloud yet: start empty and cache it locally
            Err(e) if e.as_service_error().map_or(false, |se| se.is_no_such_key()) => {
                json = r#"{"schema_version":1,"tasks":[]}"#.to_string();
                let _ = std::fs::write(&local_path, &json);
            }
            // Any other failure: report it and leave the local cache alone
            Err(e) => return Err(format_s3_error(e)),
        }
    }

    let mut data: TasksData = serde_json::from_str(&json).unwrap_or(TasksData { schema_version: 1, tasks: vec![] });
    let now = Utc::now();
    let mut changed = false;

    for task in &mut data.tasks {
        if task.status == "done" && !task.archived {
            if let Some(completed_str) = &task.completed_at {
                if let Ok(completed_dt) = DateTime::parse_from_rfc3339(completed_str) {
                    let elapsed = now.signed_duration_since(completed_dt.with_timezone(&Utc));
                    if elapsed.num_hours() >= 48 {
                        task.archived = true;
                        changed = true;
                    }
                }
            }
        }
    }

    let final_json = serde_json::to_string(&data).map_err(|e| e.to_string())?;

    if changed {
        let _ = std::fs::write(&local_path, &final_json);
    }

    Ok(final_json)
}

#[tauri::command]
async fn write_tasks(app: tauri::AppHandle, state: State<'_, AppState>, org_id: String, tasks_json: String) -> Result<(), String> {
    let local_path = get_shared_json_path(&app, &org_id, "tasks.json");
    std::fs::write(&local_path, &tasks_json).map_err(|e| e.to_string())?;

    let mut queue = state.pending_json_writes.lock().unwrap();
    queue.insert(format!("{}/shared/tasks/tasks.json", org_id), tasks_json);
    let _ = app.emit("sync-status", serde_json::json!({ "status": "pending", "message": "Task changes queued for sync." }));

    Ok(())
}

#[tauri::command]
async fn fetch_autentico_users() -> Result<String, String> {
    let base_url = get_autentico_url()?;
    let admin_token = std::env::var("AUTENTICO_ADMIN_TOKEN").unwrap_or_else(|_| "".to_string());
    
    let client = reqwest::Client::new();
    let resp = client
        .get(format!("{}/api/v1/admin/users", base_url))
        .header("X-Autentico-Admin-Token", admin_token)
        .send()
        .await
        .map_err(|e| format!("Cannot reach auth server: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Failed to fetch users: {}", resp.status()));
    }

    resp.text().await.map_err(|e| e.to_string())
}

// --- CALENDAR PIPELINE ---

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CalendarEvent {
    pub id: String,
    pub title: String,
    pub description: String,
    pub start_time: String,
    pub end_time: String,
    pub all_day: bool,
    #[serde(default = "default_location_type")]
    pub location_type: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub meeting_link: String,
    #[serde(default)]
    pub meeting_notes: String,
    pub dept: String,
    pub created_by: String,
    pub attendees: Vec<String>,
    pub recurrence: Option<String>,
}

fn default_location_type() -> String { "tbd".to_string() }

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CalendarData {
    pub schema_version: i32,
    pub events: Vec<CalendarEvent>,
}

#[tauri::command]
async fn read_calendar(app: tauri::AppHandle, org_id: String, force_refresh: bool) -> Result<String, String> {
    let local_path = get_shared_json_path(&app, &org_id, "events.json");
    let meta_path = get_json_meta_path(&app, &org_id, "events.json");

    if !force_refresh && local_path.exists() {
        if let Ok(local_data) = std::fs::read_to_string(&local_path) {
            return Ok(local_data);
        }
    }

    let (client, bucket) = get_s3_client().await?;
    let key = format!("{}/shared/calendar/events.json", org_id);

    let json = match client.get_object().bucket(&bucket).key(&key).send().await {
        Ok(resp) => {
            let lm = resp.last_modified().map(|t| t.to_string());
            let bytes = resp.body.collect().await.map_err(|e| e.to_string())?.into_bytes();
            let json = String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string())?;
            std::fs::write(&local_path, &json).map_err(|e| e.to_string())?;
            if let Some(lm) = lm { let _ = std::fs::write(&meta_path, lm); }
            json
        }
        // File does not exist in the cloud yet: start empty and cache it locally
        Err(e) if e.as_service_error().map_or(false, |se| se.is_no_such_key()) => {
            let json = r#"{"schema_version":1,"events":[]}"#.to_string();
            let _ = std::fs::write(&local_path, &json);
            json
        }
        // Any other failure: report it and leave the local cache alone
        Err(e) => return Err(format_s3_error(e)),
    };

    Ok(json)
}

#[tauri::command]
async fn write_calendar(app: tauri::AppHandle, state: State<'_, AppState>, org_id: String, calendar_json: String) -> Result<(), String> {
    let local_path = get_shared_json_path(&app, &org_id, "events.json");
    std::fs::write(&local_path, &calendar_json).map_err(|e| e.to_string())?;

    let mut queue = state.pending_json_writes.lock().unwrap();
    queue.insert(format!("{}/shared/calendar/events.json", org_id), calendar_json);
    let _ = app.emit("sync-status", serde_json::json!({ "status": "pending", "message": "Calendar changes queued for sync." }));

    Ok(())
}

// --- PROJECTS PIPELINE (Stage 08) ---

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub description: String,
    pub status: String,
    pub priority: String,
    pub client_name: String,
    pub project_manager_id: String,
    pub start_date: Option<String>,
    pub target_end_date: Option<String>,
    pub created_by: String,
    pub created_at: String,
    pub updated_at: String,
    pub archived: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectsData {
    pub schema_version: i32,
    pub projects: Vec<Project>,
}

#[tauri::command]
async fn read_projects(app: tauri::AppHandle, org_id: String, force_refresh: bool) -> Result<String, String> {
    let local_path = get_shared_json_path(&app, &org_id, "projects.json");
    let meta_path = get_json_meta_path(&app, &org_id, "projects.json");

    let mut json = if !force_refresh && local_path.exists() {
        std::fs::read_to_string(&local_path).unwrap_or_default()
    } else {
        String::new()
    };

    if json.is_empty() {
        let (client, bucket) = get_s3_client().await?;
        let key = format!("{}/shared/projects/projects.json", org_id);
        match client.get_object().bucket(&bucket).key(&key).send().await {
            Ok(resp) => {
                let lm = resp.last_modified().map(|t| t.to_string());
                let bytes = resp.body.collect().await.map_err(|e| e.to_string())?.into_bytes();
                json = String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string())?;
                std::fs::write(&local_path, &json).map_err(|e| e.to_string())?;
                if let Some(lm) = lm { let _ = std::fs::write(&meta_path, lm); }
            }
            Err(e) if e.as_service_error().map_or(false, |se| se.is_no_such_key()) => {
                json = r#"{"schema_version":1,"projects":[]}"#.to_string();
                let _ = std::fs::write(&local_path, &json);
            }
            Err(e) => return Err(format_s3_error(e)),
        }
    }

    Ok(json)
}

#[tauri::command]
async fn write_projects(app: tauri::AppHandle, state: State<'_, AppState>, org_id: String, projects_json: String) -> Result<(), String> {
    let local_path = get_shared_json_path(&app, &org_id, "projects.json");
    std::fs::write(&local_path, &projects_json).map_err(|e| e.to_string())?;

    let mut queue = state.pending_json_writes.lock().unwrap();
    queue.insert(format!("{}/shared/projects/projects.json", org_id), projects_json);
    let _ = app.emit("sync-status", serde_json::json!({ "status": "pending", "message": "Project changes queued for sync." }));

    Ok(())
}

// --- TAURI RUN ---

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::new()
            .targets([
                tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir { file_name: Some("ums".into()) }),
                tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Webview),
            ])
            .build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .manage(AppState {
            watchers: Mutex::new(HashMap::new()),
            pending_uploads: Mutex::new(HashMap::new()),
            pending_json_writes: Mutex::new(HashMap::new()),
            sync_mode: Mutex::new(SyncMode::Active),
        })
        .invoke_handler(tauri::generate_handler![
            list_files, list_local_files, create_folder, delete_object, get_share_url, read_local_file_as_base64,
            cache_file_from_cloud, open_file_natively, clear_file_cache, upload_file, download_file, get_all_sync_configs,
            save_sync_config, get_storage_usage, set_filelu_credentials, get_filelu_credentials_status,
            clear_filelu_credentials, start_sync_for_user, stop_sync_for_user, send_it_alert, open_local_folder,
            flush_pending_uploads, open_devtools,
            get_company_profile, save_company_profile, check_compliance_alerts, upload_compliance_doc,
            autentico_login, autentico_logout, autentico_validate, autentico_refresh, get_cached_user,
            read_tasks, write_tasks, fetch_autentico_users,
            read_calendar, write_calendar,
            read_projects, write_projects
        ])
        .setup(|app| {
            log("UMS backend ready");
            let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let show_i = MenuItem::with_id(app, "show", "Open Ubuveil MS", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => app.exit(0),
                    "show" => { if let Some(window) = app.get_webview_window("main") { let _ = window.show(); let _ = window.set_focus(); } }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") { let _ = window.show(); let _ = window.set_focus(); }
                    }
                }).build(app)?;

            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                poll_it_alerts(handle.clone()).await;
            });

            // Background Loop: Flushes File Uploads (every 60s) and JSON Saves (every 60s)
            let flush_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(Duration::from_secs(60)).await;
                    let state = flush_handle.state::<AppState>();
                    
                    let has_json = {
                        let guard = state.pending_json_writes.lock().unwrap();
                        !guard.is_empty()
                    };
                    if has_json {
                        flush_pending_json(flush_handle.clone(), flush_handle.state::<AppState>()).await;
                    }

                    let mut to_flush = Vec::new();
                    {
                        let mut guard = state.pending_uploads.lock().unwrap();
                        let now = Instant::now();
                        let mut keys_to_remove = Vec::new();
                        for (k, (path, time)) in guard.iter() {
                            if now.duration_since(*time) >= Duration::from_secs(3600) {
                                to_flush.push((k.clone(), path.clone()));
                                keys_to_remove.push(k.clone());
                            }
                        }
                        for k in keys_to_remove {
                            guard.remove(&k);
                        }
                    }
                    if !to_flush.is_empty() {
                        let _ = flush_handle.emit("sync-status", serde_json::json!({ "status": "flushing", "message": format!("Syncing {} files...", to_flush.len()) }));
                        for (k, path) in to_flush {
                            let _ = upload_local_file(flush_handle.clone(), path.to_string_lossy().to_string(), k).await;
                        }
                        let _ = flush_handle.emit("sync-status", serde_json::json!({ "status": "success", "message": "Background sync complete." }));
                    }
                }
            });

            // Hourly Multi-User Sync Poller (tasks, calendar, projects)
            let poll_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(Duration::from_secs(3600)).await;

                    let has_pending = {
                        let state = poll_handle.state::<AppState>();
                        let guard = state.pending_json_writes.lock().unwrap();
                        !guard.is_empty()
                    };
                    if has_pending { continue; }

                    let token = match get_credential(KEYRING_JWT) {
                        Ok(t) if !t.is_empty() => t,
                        _ => continue,
                    };
                    let user = match verify_jwt(&token).and_then(|c| translate_to_user(&c)) {
                        Ok(u) => u,
                        Err(_) => continue,
                    };
                    let org_id = user.org.replace(" ", "_");
                    let (client, bucket) = match get_s3_client().await {
                        Ok(c) => c,
                        Err(_) => continue,
                    };

                    for (file_name, s3_path, event) in [
                        ("tasks.json", "tasks/tasks.json", "tasks"),
                        ("events.json", "calendar/events.json", "calendar"),
                        ("projects.json", "projects/projects.json", "projects"),
                    ] {
                        let key = format!("{}/shared/{}", org_id, s3_path);
                        let head = match client.head_object().bucket(&bucket).key(&key).send().await {
                            Ok(h) => h,
                            Err(_) => continue,
                        };
                        let remote_lm = match head.last_modified() {
                            Some(lm) => lm.to_string(),
                            None => continue,
                        };
                        let meta_path = get_json_meta_path(&poll_handle, &org_id, file_name);
                        if std::fs::read_to_string(&meta_path).unwrap_or_default().trim() == remote_lm {
                            continue;
                        }

                        let resp = match client.get_object().bucket(&bucket).key(&key).send().await {
                            Ok(r) => r,
                            Err(_) => continue,
                        };
                        let bytes = match resp.body.collect().await {
                            Ok(b) => b.into_bytes(),
                            Err(_) => continue,
                        };
                        let json = match String::from_utf8(bytes.to_vec()) {
                            Ok(s) => s,
                            Err(_) => continue,
                        };
                        if serde_json::from_str::<serde_json::Value>(&json).is_err() { continue; }

                        let queued = {
                            let state = poll_handle.state::<AppState>();
                            let guard = state.pending_json_writes.lock().unwrap();
                            guard.contains_key(&key)
                        };
                        if queued { continue; }

                        let local_path = get_shared_json_path(&poll_handle, &org_id, file_name);
                        if std::fs::write(&local_path, &json).is_ok() {
                            let _ = std::fs::write(&meta_path, &remote_lm);
                            let _ = poll_handle.emit("pipeline-updated", event);
                        }
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event { window.hide().unwrap(); api.prevent_close(); }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}