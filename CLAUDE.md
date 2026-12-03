<!-- CLAUDE.md : how Claude Code works in this project. Static. The live parts are the imported files. -->
# Working in this project

You are operating in the Ubuveil Management System workspace. The kit regenerates these files. They are the source of truth:
@PROJECT-BRIEF.md
@PROJECT-MAP.md

## How to work here
- You can read and edit files directly. Read a file in full before changing it. (Rule 32 of the SOP).
- Edit with your tools, but NEVER leave placeholders like "rest unchanged" or "/* same as before */". Full replacements only (Rule 1).
- Keep the path comment on the first lines of each source file.
- One stage at a time. Stay inside the current stage's scope and expected files. If the work needs anything else, stop and tell me.
- At the start of a stage, propose the small tasks and wait for my OK. After that, build task by task.
- Never run git commit, push, checkout or merge. I do those. You may run git status, diff and log.
- Never open or print credential files (the map lists them). Secrets live in docs/dev/DEV-GUIDE.md only.
- Before you say a task is done, run: python KIT_PATH/scripts/kit.py check --changed --project . (KIT_PATH is the kit_path value in project.sop.json). Fix what it reports.
- When a task is done, update the State section of docs/handover/CURRENT.md in 25 lines or fewer. Open work goes in docs/backlog/BACKLOG.md only.
- Never invent facts, names or numbers. If something is unknown, ask.
- Plain hyphens only. No long dashes or emoji in files or commit messages.
