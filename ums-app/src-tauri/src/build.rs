// Path: ums-app/src-tauri/build.rs
// Purpose: Tauri build script. Embeds AUTENTICO_ADMIN_TOKEN at compile time so installed builds
// can load the team roster without a .env next to the executable (BACKLOG DOC-068).
// Source order: build environment variable (CI secret) first, then the gitignored .env files in
// the same order lib.rs uses at runtime: ../../.env, ../.env, .env (relative to src-tauri).
// No value found = build warning, never a hard failure (cargo check and clippy must still pass).

use std::path::{Path, PathBuf};

const TOKEN_KEY: &str = "AUTENTICO_ADMIN_TOKEN";
const EMBED_KEY: &str = "UMS_BUILD_ADMIN_TOKEN";

fn read_env_key(path: &Path, key: &str) -> Option<String> {
    let content = std::fs::read_to_string(path).ok()?;
    for raw in content.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((k, v)) = line.split_once('=') else {
            continue;
        };
        if k.trim() != key {
            continue;
        }
        let v = v.trim().trim_matches('"').trim_matches('\'');
        if !v.is_empty() {
            return Some(v.to_string());
        }
    }
    None
}

fn main() {
    let manifest_dir = PathBuf::from(
        std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR not set by cargo"),
    );
    let candidates = [
        manifest_dir.join("..").join("..").join(".env"),
        manifest_dir.join("..").join(".env"),
        manifest_dir.join(".env"),
    ];

    println!("cargo:rerun-if-env-changed={}", TOKEN_KEY);
    for c in &candidates {
        if c.exists() {
            println!("cargo:rerun-if-changed={}", c.display());
        }
    }

    let from_env = std::env::var(TOKEN_KEY)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty());
    let token = from_env.or_else(|| candidates.iter().find_map(|p| read_env_key(p, TOKEN_KEY)));

    match token {
        Some(t) => println!("cargo:rustc-env={}={}", EMBED_KEY, t),
        None => println!(
            "cargo:warning={} not found in build environment or .env - installed app will not load the team roster",
            TOKEN_KEY
        ),
    }

    tauri_build::build()
}