# LIVE handoff (telegraphic)
updated: 2026-12-15
goal: owner asked: vendors change store name + logo on mwakete.com OR POS, syncs automatically (1-2 min), POS shows own logo instead of M mark. DONE in code, both repos merged.

## state
- MERGED on owner "Merge 241 then Merge 7": simple-kiri-shop #241 (squash 030d69e; backend posBrandSync, APP_VERSION brandsync1-2026-12-15, privacy sentence, docs/pos-brand-sync.md, sw v261) and mwakete-pos #7 (squash 89cde26; Link to mwakete.com panel, sw v39). POS #6 (Phase 1) merged earlier.
- CI on #241 was 6/6 green on head 4ed52e4. POS repo has no CI.
- CodeQL flagged pre-existing sw.js postMessage handler (not my change); alert left for owner.
- BACKEND NOT DEPLOYED / UNCONFIRMED. Until deployed the POS link shows "could not sync".

## next-steps
1. Owner: deploy Apps Script (paste .gs or run Deploy workflow, new version of existing web app); send ?action=getVersion result, expect brandsync1-2026-12-15. Never claim deployed before that.
2. Owner: Script Property POS_HUB=on; create connection in owner POS & Integrations; paste ID+Secret+address in POS Settings > Business setup > Link.
3. Owner: change name/logo on one side, confirm it appears on the other in 1-2 min; confirm Phase 1 logo live at mwakete-pos.web.app (hard refresh).
4. Owner: review privacy.html wording; decide on CodeQL sw.js alert.
5. After owner confirms live: update .claude/TASKS.md line (still says PR open).
6. Older open: lawyer review of retention clauses; deletion routine coverage; "MainKT can see records" wording; #227 phone check; #208 pill; #217-#220/#222 deploys unconfirmed.

## decisions (why)
- Last-changed-wins via NameUpdatedAt/LogoUpdatedAt; ties keep store value; first link store logo wins.
- Reused signed POS hub connection (HMAC, 5 min); secret signed in browser, never sent.
- Name cap 22; logo 256px PNG/JPEG/WebP.
- Merged only on explicit owner "Merge N". Owner declined session-handoff offer earlier: do not re-ask.

## gotchas
- Bash hook: <=500 chars/10 separators, no inline python: use scratchpad scripts / Edit tool.
- Formatter rewrites JS on write (quote style): after editing sw.js check git diff is 1 line.
- Branch claude/store-brand-sync-1215 is squash-merged; start new work from main.

## open-questions
- Does owner want TASKS.md line moved to merged-awaiting-deploy now?
