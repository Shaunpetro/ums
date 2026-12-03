import json, datetime
from pathlib import Path
p = Path("project.sop.json")
d = json.loads(p.read_text(encoding="utf-8-sig"))
print("Entries found:", ", ".join(d.keys()))
defaults = {
    "schema_version": 1,
    "name": "Ubuveil UMS",
    "type": "tauri",
    "packs": ["web", "tauri"],
    "prefix": "ums",
    "roles": {"owner": "Owner (signs off decisions and releases)", "architect": "You (decides structure and stages)", "executor": "Claude Code"},
    "rules": {"disabled": [], "params": {}},
    "deviations": [],
    "locations": {"repo": str(Path.cwd()), "backup": "E:\\UbuveilBackup", "environments": ["local", "staging", "production"], "secrets": "docs/dev/DEV-GUIDE.md (gitignored)", "assets": "assets/"},
    "asset_strategy": {"mode": "undecided", "options": ["licensed", "own-svg", "own-animated", "mixed"], "notes": ""},
    "model": {"provider": "ollama", "coder": "qwen2.5-coder:7b", "planner": "deepseek-r1:8b", "num_ctx": 16384},
    "limits": {"brief_max_tokens": 2500},
    "kit_path": "C:/Dev/kit",
    "kit_version": "0.7.1",
}
added = []
for k, v in defaults.items():
    if k not in d:
        d[k] = v
        added.append(k)
have = {x.get("rule") for x in d.get("deviations", []) if x.get("reason")}
for rid in d.get("rules", {}).get("disabled", []):
    if rid not in have:
        if rid == "C13":
            d.setdefault("deviations", []).append({"rule": "C13", "reason": "Adopted mid-development. No proof existed before this code, so the proof gate cannot apply to the existing work. Remove this when a new feature stage starts.", "date": datetime.date.today().isoformat(), "by": "repair"})
            print("Added the missing reason for C13.")
        else:
            print("WARNING: rule " + rid + " is switched off with no reason. Tell Claude in chat before going on.")
p.write_text(json.dumps(d, indent=2) + "\n", encoding="utf-8")
print("Added:", ", ".join(added) or "nothing")
