# LIVE handoff (telegraphic)
updated: 2026-12-09
goal: owner wants Claude able to deploy Apps Script ("Option B"). why: deploys were manual+owner-only; 4 backend fixes (#217-#220) await deploy. ECC audit fixes 1-6 merged (#216-#221).

## state
- #222 MERGED: .github/workflows/deploy-appscript.yml (manual, mode check|deploy, env appscript-production, secret CLASPRC_JSON, verifies ?action=getVersion == APP_VERSION) + DEPLOY.md section.
- #223 OPEN (draft, branch claude/appscript-manifest-1209): apps-script/appsscript.json = owner's pasted live manifest verbatim (no secrets). Waiting CI + owner "merge 223" (not an audit fix, so ask; owner merged #222 on explicit ask).
- owner ran `clasp login` in Termux (Android): ~/.clasprc.json exists there. Not yet confirmed that GitHub env appscript-production + secret CLASPRC_JSON are saved.
- APP_VERSION main = mailguard1-2026-12-09; backend NOT deployed/confirmed.
- scriptId in .clasp.json; deployment id AKfycby70Y... public (config.js + workflow env).

## next-steps
1. owner: merge #223 (or tell Claude); create env appscript-production (required reviewer) + secret CLASPRC_JSON (whole ~/.clasprc.json; never in chat); Apps Script API on.
2. Claude: trigger check run (`gh api -X POST repos/dsc26support-beep/simple-kiri-shop/actions/workflows/deploy-appscript.yml/dispatches -f ref=main -f inputs[mode]=check`; untested, else owner taps Run workflow). Show add/change/DELETE lists; stop if live has files repo lacks.
3. deploy mode only after owner OKs; owner approves in GitHub; report getVersion result. Never claim deploy landed without it.
4. optional: owner can run `clasp pull` in Termux (~/live) and paste `ls` to preview live files.

## decisions
- GitHub Actions not sandbox clasp: secret stays in GitHub, approval gate via environment reviewers, no new sandbox hosts.
- deploys always owner-approved (CLAUDE.md). standing merge permission only for audit-fix PRs.

## open-questions
- workflow_dispatch via gh api allowed from sandbox? untested.
- live project may hold .gs files not in repo (check run will say).
- offered owner a tiny fix PR for flaky tests/test-pos-sync.js (fails ~12:00-15:00 UTC: Tarawa UTC+12 "today" vs offline sale dated now-3h, line ~109/179); unanswered. Fails without my changes too.

## still open from audit
duplicate orders after reload; order location edit skips eligibility; no status-transition guard/reservation expiry; code brute force via resend; suspended seller keeps POS/SMS; public Drive photos; featuring OCR auto-approve; notification deepLink; sw.js PRECACHE gaps; CSP jsdelivr/ZXing no SRI; frame-ancestors/HSTS need Cloudflare (CEO decision). Not audited: Transactions/Deliveries/DriverWallet.gs, owner/*, order-room.js.

## gotchas
hooks: bash <=500 chars, <=10 separators, no inline python/node -e, no sleep; fact-forcing gate on first edit/write (state facts + verbatim instruction, retry); formatter rewrites big JS via Edit (use python patch script); no --amend; PRs created draft, POST ccr/ready_for_review then PUT merge squash at head sha.
tests: backend `for f in $(grep -l gas-harness tests/test-*.js) tests/test-myorders.js; do node $f; done`; browser tests need http.server 8099; `npm run build:check`.
