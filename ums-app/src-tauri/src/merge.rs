// Path: ums-app/src-tauri/src/merge.rs
// Purpose: Merge-on-write for the shared JSON pipelines (DEC-065), with a recoverable delete.
// Records are never removed by a merge. Projects are deleted by stamping deleted_at,
// and restored by stamping restored_at. The later of the two stamps wins on every device,
// so an edit made elsewhere cannot silently bring a deleted record back.

use serde_json::Value;
use std::collections::{HashMap, HashSet};

fn text<'a>(item: &'a Value, field: &str) -> &'a str {
    item.get(field).and_then(|v| v.as_str()).unwrap_or("")
}

fn merge_one(local: &Value, remote: &Value, ts_field: &str) -> Value {
    // Newest content wins. A tie goes to the local copy.
    let mut chosen = if text(remote, ts_field) > text(local, ts_field) {
        remote.clone()
    } else {
        local.clone()
    };

    let deleted_side = if text(local, "deleted_at") >= text(remote, "deleted_at") {
        local
    } else {
        remote
    };
    let deleted_at = text(deleted_side, "deleted_at");
    let restored_at = text(local, "restored_at").max(text(remote, "restored_at"));

    // Records that were never deleted (tasks, events, most projects) are left untouched.
    if deleted_at.is_empty() && restored_at.is_empty() {
        return chosen;
    }

    if let Some(obj) = chosen.as_object_mut() {
        if !restored_at.is_empty() {
            obj.insert("restored_at".into(), Value::from(restored_at));
        }
        if deleted_at > restored_at {
            obj.insert("deleted_at".into(), Value::from(deleted_at));
            obj.insert(
                "deleted_by".into(),
                Value::from(text(deleted_side, "deleted_by")),
            );
            obj.insert("archived".into(), Value::from(true));
        } else if obj.remove("deleted_at").is_some() {
            obj.remove("deleted_by");
            obj.insert("archived".into(), Value::from(false));
        }
    }
    chosen
}

pub fn merge_records(
    local_json: &str,
    remote_json: &str,
    array_field: &str,
    id_field: &str,
    ts_field: &str,
) -> String {
    let mut local: Value = match serde_json::from_str(local_json) {
        Ok(v) => v,
        Err(_) => return local_json.to_string(),
    };
    let remote: Value = match serde_json::from_str(remote_json) {
        Ok(v) => v,
        Err(_) => return local_json.to_string(),
    };

    let local_arr = match local.get(array_field).and_then(|v| v.as_array()) {
        Some(a) => a.clone(),
        None => return local_json.to_string(),
    };
    let remote_arr = match remote.get(array_field).and_then(|v| v.as_array()) {
        Some(a) => a.clone(),
        None => return local_json.to_string(),
    };

    let mut local_by_id: HashMap<&str, &Value> = HashMap::new();
    for item in &local_arr {
        if let Some(id) = item.get(id_field).and_then(|v| v.as_str()) {
            local_by_id.insert(id, item);
        }
    }

    let mut result: Vec<Value> = Vec::new();
    let mut seen_ids: HashSet<&str> = HashSet::new();

    for remote_item in &remote_arr {
        let Some(remote_id) = remote_item.get(id_field).and_then(|v| v.as_str()) else {
            result.push(remote_item.clone());
            continue;
        };
        seen_ids.insert(remote_id);
        match local_by_id.get(remote_id) {
            Some(local_item) => result.push(merge_one(local_item, remote_item, ts_field)),
            None => result.push(remote_item.clone()),
        }
    }

    for local_item in &local_arr {
        if let Some(id) = local_item.get(id_field).and_then(|v| v.as_str()) {
            if !seen_ids.contains(id) {
                result.push(local_item.clone());
            }
        }
    }

    local[array_field] = Value::Array(result);
    serde_json::to_string(&local).unwrap_or_else(|_| local_json.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn run(local: Value, remote: Value) -> Vec<Value> {
        let l = json!({ "schema_version": 1, "projects": local }).to_string();
        let r = json!({ "schema_version": 1, "projects": remote }).to_string();
        let out: Value =
            serde_json::from_str(&merge_records(&l, &r, "projects", "id", "updated_at")).unwrap();
        out["projects"].as_array().unwrap().clone()
    }

    fn live(id: &str, name: &str, ts: &str) -> Value {
        json!({ "id": id, "name": name, "client_name": "Anglo", "updated_at": ts, "archived": false })
    }

    fn deleted(id: &str, at: &str) -> Value {
        json!({ "id": id, "name": "A", "updated_at": at, "archived": true, "deleted_at": at, "deleted_by": "u1" })
    }

    #[test]
    fn delete_survives_an_older_cloud_copy() {
        let out = run(json!([deleted("a", "2")]), json!([live("a", "A", "1")]));
        assert_eq!(out[0]["deleted_at"], "2");
        assert_eq!(out[0]["archived"], true);
    }

    #[test]
    fn delete_survives_a_later_edit_and_keeps_the_edit() {
        for out in [
            run(
                json!([deleted("a", "2")]),
                json!([live("a", "Edited", "3")]),
            ),
            run(
                json!([live("a", "Edited", "3")]),
                json!([deleted("a", "2")]),
            ),
        ] {
            assert_eq!(out[0]["name"], "Edited");
            assert_eq!(out[0]["deleted_at"], "2");
            assert_eq!(out[0]["deleted_by"], "u1");
            assert_eq!(out[0]["archived"], true);
        }
    }

    #[test]
    fn restore_beats_the_deleted_cloud_copy() {
        let mut restored = live("a", "A", "3");
        restored["restored_at"] = json!("3");
        let out = run(json!([restored]), json!([deleted("a", "2")]));
        assert!(out[0].get("deleted_at").is_none());
        assert_eq!(out[0]["archived"], false);
    }

    #[test]
    fn same_name_and_client_are_both_kept_in_a_stable_order() {
        let out = run(
            json!([live("new", "Conveyor", "2")]),
            json!([live("old", "Conveyor", "1")]),
        );
        let ids: Vec<&str> = out.iter().map(|p| p["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["old", "new"]);
    }

    #[test]
    fn newest_edit_wins_and_other_records_are_untouched() {
        let out = run(
            json!([live("a", "Old", "1")]),
            json!([live("a", "New", "2")]),
        );
        assert_eq!(out, vec![live("a", "New", "2")]);
    }
}
