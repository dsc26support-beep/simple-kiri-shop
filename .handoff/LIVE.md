# LIVE handoff (telegraphic)
updated: 2026-12-26 04:50 UTC (backend deploy blocked on expired clasp sign-in)

## goal
Owner: website + POS functional, and POS + marketplace "in sync immediately". Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Owner renews env secret CLASPRC_JSON (appscript-production) after `npx @google/clasp@2 login` as admin@mwakete.com. Then says so.
2. Owner already said "Merge and deploy" (26 Dec): dispatch deploy-appscript.yml mode=check, read add/change/DELETE lists; then mode=deploy; log must confirm posstock1-2026-12-26.
3. Then merge mwakete-pos#27 (CI green, clean). Same approval, in that order.
4. Then update PR #24 again: conflicts with #27 (service-worker cache name + test string; use v48).
5. Owner per till: reopen POS, link in Business setup, tick Share stock, test sale, printer test page. Check online counts first.
6. TASKS.md: line says #267 open; it is merged. Website: 16/172 browser tests still untriaged (20261226-0322-site-pos-health-check.md).

## state
- live: mwakete-pos #25 (stock sync, safe Publish), #26 (photos, refunds, packs). Cache v46
- merged, NOT deployed: simple-kiri-shop#267 (PosStockSync.gs). Live backend still nodiag1-2026-12-16
- check run 51898608280 failed at clasp pull: invalid_grant. Nothing pushed
- ready: mwakete-pos#27 (js/stock-link.js, js/printer.js, varieties as own products, held units). Cache v47
- updated + retested: #24 (485 unit, 66 rules), draft, flag off
- verified for #27: 488 unit, 27 browser suites, two tills vs real backend sources in memory, simulated printer. NOT live site, NOT real printer

## decisions (why)
- Tills send deltas with ids, never counts: absolute counts undid others' sales. Ids stored in StockMovements ledger, so lost answers are safe.
- Signed Connection ID + Secret, not owner session: works on cashier tills, no 2FA.
- Matched products take the online count; POS keeps one stock per product, so each variety = one product.
- Share stock is opt-in: earlier link promised only name + logo.
- Poll 5 s in use / 15 s idle: Apps Script cannot push.
- #27 held until backend deploy: owner approved that order. Old sync stays as fallback.
- #2 NOT closed: holds unshipped finished work (PBKDF2 PIN, PIN recovery, approval guard, admin role, customer prices, compact till, phone home, 16 categories). Suggested PIN security first.

## gotchas
- All tills must be updated: old versions send whole counts.
- Previews (pr-NN .web.app) hit the REAL store: do not link or publish there.
- Two tills can both sell the last unit within seconds; stops at 0. Shops without a store still count per till.
- Never handle the hub Secret or CLASPRC_JSON in chat. Any cost: ASK.
- Worktree /home/user/pos-pr24 holds PR #24 branch.
- Bash hook: <=10 separators, <=500 chars; use scratchpad scripts. gh api REST only. Keep commands under about a minute.

## open-questions
- Has the owner replaced CLASPRC_JSON?
- #24: merge + pilot? #2: which parts to bring over? #258: out of date, close?
