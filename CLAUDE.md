@AGENTS.md

# Claude Code notes

- `.claude/skills` is a symlink to `../.agents/skills`; edit skills in `.agents/skills/`.
- Hooks registered in `.claude/settings.json` apply only to Claude Code: worktree path check, force-push block, and manual-launch check in worktrees.
- `scripts/set-role.sh` appends a `<!-- role: <role> -->` marker to the bottom of this file in worker worktrees (the spawn scripts launch Claude Code).

<!-- role: implement -->
