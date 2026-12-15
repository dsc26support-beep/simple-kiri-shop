# LIVE handoff (telegraphic)
updated: 2026-12-15
goal: owner asked: vendors change store name + logo on mwakete.com OR POS, syncs automatically (1-2 min), POS shows own logo instead of M mark. Owner said "Merge 6 then do Phase 2".

## state
- MERGED: POS #6 (Phase 1: logo/initials in header, receipts, sign-in). Earlier: #231-#238, POS #4/#5.
- DRAFT simple-kiri-shop #241 (branch claude/store-brand-sync-1215): backend action posBrandSync (apps-script/StoreBrandSync.gs), APP_VERSION brandsync1-2026-12-15, privacy.html sentence, docs/pos-brand-sync.md, sw v261, TASKS line. All tests/test-*.js + build:check green. Subscribed.
- DRAFT mwakete-pos #7 (same branch name): "Link to mwakete.com" panel, brand-sync.js/brand-sync-ui.js, sw v39. npm test 411 pass, all e2e pass (firebase-cloud needs emulator, not run). Subscribed.
- Real POS vs real .gs harness check: 14 pass.

## next-steps
1. Owner: deploy backend manually, confirm ?action=getVersion = brandsync1-2026-12-15; set POS_HUB=on; link a store (POS & Integrations -> POS Business setup).
2. On "Merge 241" then "Merge 7": check checks green on CURRENT head, ready_for_review, squash merge with sha. Never merge unasked. Backend first.
3. Owner to review privacy wording.
4. Older open: lawyer review of retention clauses; deletion routine coverage; "MainKT can see records" wording; #227 phone check; #208 pill; #217-#220/#222 deploys unconfirmed.

## decisions (why)
- Last-changed-wins via NameUpdatedAt/LogoUpdatedAt stamps; ties keep store value; first link: store logo wins.
- Reuse signed POS hub connection (HMAC, 5 min) - no new secret type; secret never sent, signed in browser.
- Name cap 22 (site rule); longer stays POS-only. Logo 256px, PNG/JPEG/WebP only.
- Treated "then do Phase 2" as build approval (costs nothing). Never merge unasked.
- Owner declined session-handoff offer earlier: do not re-ask.

## gotchas
- Bash hook: <=500 chars/10 separators, no inline python: use scratchpad scripts / Edit tool.
- Formatter rewrites JS on write (double quotes).
- Never claim backend deploy landed without owner getVersion confirmation.

## open-questions
- Owner has not seen Phase 1 live at mwakete-pos.web.app (hard refresh may be needed).
