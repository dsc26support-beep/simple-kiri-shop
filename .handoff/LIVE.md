# LIVE handoff (telegraphic)
updated: 2026-12-26 05:20 UTC (shared stock LIVE; owner setting up tills)

## goal
Owner: website + POS functional, and POS + marketplace "in sync immediately". Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Owner per till: check online counts, reopen POS, link in Business setup, tick Share stock, test sale, Fulfilled test, printer test page. Await result; wrong number = untick Share stock, get product + both counts.
2. Website: 16/172 browser tests failed in a sweep, none re-run alone. Start `gis is not defined`. List: 20261226-0322-site-pos-health-check.md.
3. Fix deploy-appscript.yml check mode: compares .gs with clasp's .js names, so it lists all files as new and cannot see live-only files.
4. mwakete-pos#28 (other session, categories) conflicts with live main; pairs with simple-kiri-shop#268. That session should update it; its category list overlaps MWAKETE_CATEGORIES in js/integrations/mwakete.js.
5. simple-kiri-shop#269 (tasks + this note, docs only): owner may merge.

## state
- live: backend posstock1-2026-12-26 (deploy run 51900905908, version 113, confirmed by getVersion)
- live: mwakete-pos #25, #26, #27 (Hosting run 51900993739). Cache v47
- updated: mwakete-pos#24 (Phase A, draft, flag off): main merged in, 499 unit pass; rules tests 66 pass before this last merge, rules file unchanged by it. Cache v48
- verified for #27: 488 unit, 27 browser suites, two tills vs real backend sources in memory, simulated printer
- unverified: real store, real tills, real printer

## decisions (why)
- Tills send deltas with ids, never counts: absolute counts undid others' sales. Ids kept in StockMovements ledger, so lost answers are safe.
- Signed Connection ID + Secret, not owner session: works on cashier tills, no 2FA.
- Matched products (id, unique barcode/SKU) take the online count. Each variety = one POS product.
- Share stock opt-in: earlier link promised only name + logo.
- Poll 5 s in use / 15 s idle: Apps Script cannot push.
- #2 NOT closed: unshipped finished work (PBKDF2 PIN, PIN recovery, approval guard, admin role, customer prices, compact till, phone home, 16 categories). Suggested PIN security first.

## gotchas
- Every till must be updated: older versions send whole counts.
- Previews (pr-NN .web.app) hit the REAL store: do not link or publish there.
- Two tills can both sell the last unit within seconds; stops at 0. Shops without a store still count per till.
- clasp sign-in expires: invalid_grant = owner renews env secret CLASPRC_JSON (appscript-production) as admin@mwakete.com. Never in chat.
- Never handle the hub Secret. Any cost: ASK.
- Other sessions push to the same repos: fetch before push. Worktree /home/user/pos-pr24 = PR #24 branch.
- Bash hook: <=10 separators, <=500 chars; use scratchpad scripts. gh api REST only. Keep commands under about a minute.

## open-questions
- #24: merge + pilot? #2: which parts to bring over? #258: out of date, close?
