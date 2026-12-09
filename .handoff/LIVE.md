# LIVE handoff (telegraphic)
updated: 2026-12-09
goal: owner wants Claude able to deploy Apps Script ("Option B"). why: deploys were manual+owner-only; owner has 4 backend fixes (#217-#220) waiting. ECC audit fixes 1-6 all merged (#216-#221).

## state
- #222 MERGED: .github/workflows/deploy-appscript.yml (manual, mode check|deploy, env appscript-production, secret CLASPRC_JSON, verifies ?action=getVersion == APP_VERSION) + DEPLOY.md section.
- chose GitHub Actions over clasp-in-sandbox: credential stays in GitHub secret, no new sandbox hosts, owner approval gate via environment reviewers.
- NOT active yet. APP_VERSION on main = mailguard1-2026-12-09 (backend not yet deployed, owner hasn't confirmed getVersion).
- .clasp.json already has scriptId; deployment id = AKfycby70Y... (public, in config.js + workflow env).
- apps-script/appsscript.json MISSING in repo -> clasp push needs it.

## next-steps (owner-only first)
1. owner: enable Apps Script API (script.google.com/home/usersettings).
2. owner: `npx @google/clasp@2 login` on own computer -> ~/.clasprc.json.
3. owner: GitHub env `appscript-production` w/ required reviewer + secret CLASPRC_JSON (never paste in chat).
4. owner: paste appsscript.json manifest in chat (no secrets); Claude commits to apps-script/appsscript.json via PR.
5. Claude: trigger workflow check (try `gh api -X POST repos/.../actions/workflows/deploy-appscript.yml/dispatches -f ref=main -f inputs[mode]=check`; unverified if allowed, else owner clicks Run workflow). Show add/change/DELETE lists.
6. then deploy mode, owner approves in GitHub, report getVersion result. Never claim deploy landed without it.

## latest
owner asked how to find CLASPRC_JSON: told them it is created by `npx @google/clasp@2 login` (writes ~/.clasprc.json; Windows %USERPROFILE%), pasted whole into GitHub env secret on appscript-production, never into chat. Waiting on owner: secret saved + manifest pasted.

## decisions
- deploy always needs owner approval (CLAUDE.md: deploys are approval-gated). merge of #222 was explicitly asked by owner.
- standing merge permission only for audit-fix PRs (CI green, clean, non-draft); other PRs ask first.
- workflow refuses if live has .gs files repo lacks (push would delete them).

## open-questions
- does gh api allow workflow_dispatch from sandbox? untested.
- live project may hold files not in repo (DEPLOY.md lists Transactions.gs etc.; check run will tell).

## still open from audit
duplicate orders after reload; order location edit skips eligibility; no status-transition guard/reservation expiry; code brute force via resend; suspended seller keeps POS/SMS; public Drive photos; featuring OCR auto-approve; notification deepLink; sw.js PRECACHE gaps; CSP jsdelivr/ZXing no SRI; frame-ancestors/HSTS need Cloudflare (CEO decision). Not audited: Transactions/Deliveries/DriverWallet.gs, owner/*, order-room.js.

## gotchas
hooks: bash <=500 chars, <=10 separators, no inline python, no sleep; fact-forcing gate on first edit/write (state facts + verbatim instruction, retry); formatter rewrites big JS via Edit (use python patch script); no --amend; PRs created draft, POST ccr/ready_for_review then PUT merge squash at head sha.
tests: backend `for f in $(grep -l gas-harness tests/test-*.js) tests/test-myorders.js; do node $f; done`; browser tests need http.server 8099; `npm run build:check`.
