// Path: ums-app/src-tauri/src/rbac.rs
// Purpose: Role-to-capability mapping per DEC-055, DEC-057, and DEC-060.

pub fn capabilities_for_role(role: &str) -> Vec<String> {
    let caps: &[&str] = match role {
        "super_admin" => &[
            "read:all", "write:all", "admin:profile", "admin:finance", "admin:users",
            "write:accounting", "write:executive", "write:finance",
            "write:tenders", "write:management", "write:hr",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        "devops_admin" => &[
            "read:all", "write:all", "admin:profile", "admin:finance", "admin:users",
            "write:accounting", "write:executive", "write:finance",
            "write:tenders", "write:management", "write:hr",
            "read:devops", "write:devops",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        "finance_manager" => &[
            "read:all", "write:accounting", "write:finance",
            "write:management", "write:executive",
            "admin:profile", "admin:finance", "admin:users",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        "accountant" => &[
            "read:all", "write:accounting", "write:finance",
            "admin:finance", "read:profile",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks", 
        ],
        "pa" => &[
            "read:all", "write:executive", "write:finance",
            "write:tenders", "write:management", "read:profile",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        "pm" => &[
            "read:all", "write:management", "read:tenders", "read:finance",
            "admin:profile", "admin:finance", "admin:users", "read:profile",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        "technical_manager" => &[
            "read:all", "write:management", "write:tenders",
            "read:finance", "read:profile",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        "hr" => &[
            "read:all", "write:hr", "read:profile",
            "read:calendar", "write:calendar",
            "read:tasks", "write:tasks",
        ],
        _ => &["read:all"],
    };
    caps.iter().map(|s| s.to_string()).collect()
}