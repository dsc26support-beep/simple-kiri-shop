# handoff: till-pairing-live
project: simple-kiri-shop
type: code (+ apps-script backend, POS repo mwakete-pos)
generated: 2026-12-26 06:00 UTC

## goal
Owner: website + POS functional, in sync immediately; now also: link tills safely with no secret to copy, for all existing and future stores. Repos: simple-kiri-shop (Apps Script + Pages), mwakete-pos (Firebase PWA).

## next-steps  <!-- resume here -->
1. Owner: on mwakete.com press Add a till, type the code on a real till, test sale, Fulfilled test, printer test page. Await result.
2. Wrong number = untick Share stock on that till; get product + both counts.
3. Check mode of deploy-appscript.yml compares .gs with clasp's .js names: lists all as new, cannot see live-only files. Fix.
4. Website: 16/172 browser tests untriaged. Start `gis is not defined`. List: 20261226-0322-site-pos-health-check.md.
5. mwakete-pos#28 + simple-kiri-shop#268 (other session, categories): #28 conflicts with main; that session updates it.

## state
- live: backend postill1-2026-12-26 (deploy run 51905556310, version 114, confirmed); seller page #269; POS #25-#27, #29, cache v48
- mwakete-pos#24: main merged in again, 503 unit pass, cache v49, draft, flag off
- simple-kiri-shop#270: notes only, draft, owner may merge
- verified: 23 pairing checks, 88 backend suites, 492 POS unit, 27 POS browser suites (invoices failed once under load, then 3/3), verify-pos-hub 15/15, real seller page + real till vs real backend sources in memory
- unverified: live site, real till, real printer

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
- #24: merge + pilot? #2: which parts to bring over? #258: out of date, close?
