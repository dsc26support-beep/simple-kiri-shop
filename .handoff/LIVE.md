# Handoff: ECC installed (#215 merged) + ECC audit of mwakete.com

## Goal
Owner (9 Dec 2026): install github.com/affaan-m/ECC; then "let ecc check mwakete.com code for gaps/bugs/vulns"; then "review the ECC hooks too". All three done, audit-only. NO code fixed yet.

## Next steps
1. Owner picks which findings to fix. Proposed: checkout error bug first (small), then backend batch 1-4.
2. Optional small PR: add extraKnownMarketplaces.ecc + pin ecc 2.2.3 in .claude/settings.json (asked, no answer yet).
3. Owner: /plugin list in fresh session; /plugin configure ecc@ecc (2 options unset); consider hook profile minimal.
4. Add TASKS.md lines (#215 done, audit findings, #211 open) on a NEW branch.
5. Old: PR #211 coloured Saving dots - merge only on explicit "merge 211"; check state first.

## State
- #215 merged (settings.json enabledPlugins ecc@ecc). Pushed handoff commits to claude/beautiful-carson-8ej6ny (its PR is merged; new work needs new branch).
- Audit findings (agent output, NOT independently verified):
  - HIGH backend: InventorySync.gs:150-163,833-845 seller sheet connector can open master sheet (Sessions/codes plaintext); Db.gs:120-127 updateRowFromObject re-arms sanitized formulas; Customers.gs:824-828,1154-1172 booking IDOR via unverified phone; Customers.gs:323 + Utils.gs:371 email quota exhaustion.
  - HIGH bug: checkout.js:617-621,761-778 hides real server error, shows "couldn't reach store" fallback.
  - MED: stale cart prices; dup order on reload (idempotency id memory-only); post-commit failure retry; Customers.gs:880-923 order location edit skips eligibility; no status-transition guard/reservation expiry/order rate limit; suspended seller keeps POS/SMS (PosStaff.gs:230,295); code brute-force (resend resets attempts); public Drive ID photos; featuring OCR auto-approve; unvalidated notification deepLink; sw.js PRECACHE missing scripts; no frame-ancestors/HSTS (needs Cloudflare - CEO decision); CSP allows cdn.jsdelivr.net, ZXing no SRI.
  - Clean: no secrets in client, no DOM XSS found, admin actions server-checked, prices recomputed server-side.
  - Not covered: Transactions/Deliveries/DriverWallet.gs, owner/*, order-room.js; .min.js sync unverified.
- ECC hooks: no exfiltration found. mcp-health-check only network hook (spawns configured MCP cmds with full env, reads cwd .claude.json). governance-capture/observe log activity locally (scrubbed). gateguard blocks first Bash/Write until facts stated. Plugin also ships chrome-devtools MCP (not reviewed).

## Decisions (why)
- Audit only: CLAUDE.md "audit first, wait for approval".
- Project scope plugin; kept ECC after hooks review (moderate risk, no upload).
- Owner chose "keep going" over handoff at 229k context.

## Gotchas
- Fixes in apps-script/ need manual deploy + ?action=getVersion; assets/js/html fixes need sw.js CACHE bump (v254).
- Hooks: Bash <=500 chars/<=10 statements; gateguard/Write gate needs facts + Glob/Grep first; ready_for_review is POST; merge via PUT pulls/N/merge.

## Open questions
- Which findings to fix, in what order? Follow-up PR for marketplace/pin?
- Cloudflare in front for headers (cost/CEO decision)?
