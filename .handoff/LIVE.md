# Handoff: ECC plugin install (PR #215, merged)

## Goal
Owner (9 Dec 2026): "Install https://github.com/affaan-m/ECC". Done via official path: plugin ecc@ecc v2.2.3 enabled at project scope.

## Next steps
1. Owner: fresh Claude Code session in repo -> /plugin list, confirm ecc@ecc enabled.
2. Owner: /plugin configure ecc@ecc (2 userConfig options unset).
3. Optional: copy ECC rule packs (plugins can't ship rules): rules/common + one stack pack into ~/.claude/rules/ecc/. Not done.
4. Optional: review ECC hooks (not reviewed in detail). Add TASKS.md line on a NEW branch.
5. Unrelated, still open from prior handoff: PR #211 (coloured Saving dots) - merge only on explicit "merge 211"; check state first.

## State
- #215 squash-merged to main (head 77ff631). Only change: .claude/settings.json enabledPlugins {"ecc@ecc": true}. No app code, no backend deploy, no getVersion check needed.
- Marketplace "ecc" added in user settings (container-local, ephemeral). ECC repo cloned read-only at /home/user/affaan-m/ecc (ephemeral).
- Install notice: package.json overrides -> listed packages not installed; some ECC features may not work.
- Unsubscribed from #215.

## Decisions (why)
- Project scope (not user): container is ephemeral; repo settings carry over to owner's future sessions.
- Native plugin install, not install.sh: README says don't stack manual installs on plugin.
- Free install, so no cost approval needed (CLAUDE.md).
- Marked draft PR ready, then squash-merged only after owner said "Merge 215".

## Gotchas
- Bash hook blocks >500 chars / >10 statements and demands "facts" before first Bash call: state request + purpose, retry. Write hook wants a Glob/Grep search first.
- ready_for_review route is POST; merge is PUT pulls/N/merge (gh pr/GraphQL refused).
- add_repo needed to read affaan-m/ecc (read-only, git proxy).
- Branch claude/beautiful-carson-8ej6ny's PR is merged; further work needs a new branch.

## Open questions
- Does ECC load cleanly in a fresh owner session (hooks, skipped packages)?
- Did Switch account pill (#208) work on phone? (never confirmed)
