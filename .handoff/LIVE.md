# LIVE handoff (telegraphic)
updated: 2026-12-15
goal: store name + logo sync mwakete.com <-> POS. Code merged both repos; BACKEND DEPLOY BLOCKED.

## state
- MERGED: simple-kiri-shop #241 (030d69e; posBrandSync, APP_VERSION brandsync1-2026-12-15) and mwakete-pos #7 (89cde26). POS #6 earlier.
- Owner said "Deploy using workflow". I dispatched Deploy Apps Script (mode=deploy) on main, run 49653592748: FAILED at "Sign in to clasp": secret CLASPRC_JSON not set. Earlier run (02:23 UTC) also failed. Nothing pushed to Apps Script. Backend NOT deployed.
- Until deployed the POS "Link to mwakete.com" shows "could not sync".
- 16 Dec: owner asked for the files; sent Code.gs, Products.gs, Images.gs + new StoreBrandSync.gs (from origin/main, copies in scratchpad deploy/) with manual paste steps (option B). Owner has not yet reported getVersion.

## next-steps
1. Owner picks: (A) add GitHub secret CLASPRC_JSON in Settings > Environments > appscript-production (from `npx @google/clasp login`, contents of ~/.clasprc.json), then tell me to re-run workflow (dispatch mode=deploy on main, approve if reviewers set); or (B) manual paste of StoreBrandSync.gs (new) + Code.gs, Products.gs, Images.gs and New version on existing web app.
2. Owner sends ?action=getVersion result; expect brandsync1-2026-12-15. Never claim deployed before that.
3. Then: POS_HUB=on in Script Properties; create connection in owner POS & Integrations; link in POS Settings > Business setup; test sync both ways.
4. After confirmed live: update .claude/TASKS.md line (says PR open).
5. Owner: review privacy.html wording; decide on CodeQL sw.js alert (pre-existing handler).
6. Older open: lawyer review retention clauses; deletion routine coverage; "MainKT can see records" wording; #227 phone check; #208 pill; #217-#220/#222 deploys unconfirmed.

## decisions (why)
- Never handle Google login/secrets myself: CLASPRC_JSON is owner-only.
- Merge only on explicit owner "Merge N". Owner declined session-handoff offer earlier: do not re-ask.
- Last-changed-wins stamps; store logo wins first-link tie; name cap 22.

## gotchas
- Bash hook: <=500 chars/10 separators, no inline python: scratchpad scripts / Edit tool.
- Formatter rewrites JS quote style: check sw.js diff stays 1 line.
- Branch claude/store-brand-sync-1215 is squash-merged; new work from main.
- Workflow dispatch via gh api works (POST actions/workflows/deploy-appscript.yml/dispatches).

## open-questions
- Which option (A/B) will owner take?
