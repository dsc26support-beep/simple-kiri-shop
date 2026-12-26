# LIVE handoff (telegraphic)
updated: 2026-12-26 (till pairing by code built; awaiting owner "Merge and deploy")

## goal
Owner: website + POS functional, in sync immediately; now also: link tills safely with no secret to copy, for all existing and future stores. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Asked owner: merge simple-kiri-shop#269, deploy backend, merge mwakete-pos#29. NOT answered. Wait for green checks on #269 (CodeQL + Core Web Vitals were running).
2. Deploy = dispatch deploy-appscript.yml (check, then deploy); log must confirm postill1-2026-12-26.
3. Owner then: Add a till on mwakete.com, type code on a real till, test sale, Fulfilled test, printer test page.
4. After #29: merge main into mwakete-pos#24 again (cache name must be newer than v48).
5. Check mode of deploy-appscript.yml compares .gs with clasp's .js names: lists all as new, cannot see live-only files. Fix.
6. Website: 16/172 browser tests untriaged. Start `gis is not defined`. List: 20261226-0322-site-pos-health-check.md.
7. mwakete-pos#28 + simple-kiri-shop#268 (other session, categories): #28 conflicts with main; that session updates it.

## state
- live: backend posstock1-2026-12-26 (owner confirmed getVersion); POS #25, #26, #27, cache v47
- ready, not merged: #269 (PosPairing.gs, seller page "Mwakete POS tills", sw v264, tasks, notes); mwakete-pos#29 (code form, one-tap "Keep this till linked", cache v48)
- verified: 23 pairing checks, 88 backend suites, 492 POS unit, 27 POS browser suites (invoices failed once under load, then 3/3), verify-pos-hub 15/15, real seller page + real till vs real backend sources in memory
- unverified: live site, real till, real printer; verify-minified.js was still running (all PASS so far)

## decisions (why)
- One-time code swapped for a per-till key: no secret to copy, one till removable without relinking the rest, history names the till.
- Row type posTill accepted by stock + name/logo only; posPush still pushApi only: least privilege.
- Key kept as non-extractable CryptoKey. Code held as hash in cache, 10 min, single use.
- Old Connection ID + Secret links keep working.
- Tills send deltas with ids, never counts. Matched products take the online count. Each variety = one POS product.
- #2 NOT closed: unshipped finished work (PIN security, admin role, customer prices, compact till, phone home).

## gotchas
- POS_HUB is one global switch, not per store; pairing and seller page need it on.
- Every till must be updated: older versions send whole counts.
- Previews (pr-NN .web.app) hit the REAL store: do not link or publish there.
- clasp invalid_grant = owner renews env secret CLASPRC_JSON as admin@mwakete.com. Never secrets in chat. Any cost: ASK.
- Other sessions push to the same repos: fetch before push. Worktree /home/user/pos-pr24 = PR #24 branch.
- Bash hook: <=10 separators, <=500 chars; use scratchpad scripts. gh api REST only. Keep commands under about a minute.

## open-questions
- Merge #269, deploy, merge #29?
- #24: merge + pilot? #2: which parts to bring over? #258: out of date, close?
