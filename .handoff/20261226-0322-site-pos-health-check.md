# handoff: site-pos-health-check
project: simple-kiri-shop
type: code (+ apps-script backend, Firebase POS repo mwakete-pos)
generated: 2026-12-26 03:22 UTC
goal: Owner: "I want the website and associated pos to be functional". Health check of both; diagnosis only so far, no code changed.

## next-steps  <!-- resume here -->
1. Triage browser failures: re-run each ALONE (tests/README.md: sweeps give false crashes). First: `gis is not defined` (possible real sign-in page error, or a side effect of Google's script being blocked here).
2. POS stock-sync overwrite (see broken). Check repro with a test, agree rule with owner, fix in mwakete-pos.
3. Hub push gaps in mwakete-pos js/integrations/mwakete-push.js + js/sync.js (see broken).
4. Live check: update_environment add_allowed_hosts mwakete.com, www.mwakete.com, mwakete-pos.web.app (approval card goes to owner; not sent yet). Then load both sites.
5. PR #258 (simple-kiri-shop, draft) is stale: says Firebase sign-in undeployed; it is live. Tell owner / close on their word.
6. .claude/TASKS.md has stale lines too (backend status); update with this task.

## state
- done: attached + cloned dsc26support-beep/mwakete-pos (shallow) at /home/user/mwakete-pos, main 120005d
- done: full test sweep both repos (results under verified)
- wip: failure triage - none re-run alone, none root-caused
- todo: all fixes; live-site check

## decisions  <!-- carried forward -->
- POS = stock authority, marketplace = catalogue; periodic sync (owner, 15 Dec; docs/pos-marketplace-funnel-impl.md Milestone E). Any stock fix changes behaviour under this rule, so owner should agree.
- Phase A on free Firebase Spark, invite codes; no Functions/billing. Locked in #265; built in mwakete-pos PR #24 (draft, flag OFF, 455 unit + 66 rules tests per its PR body).
- Hub push: secret only in POS Apps Script properties; off by default; match by SKU/barcode/variant, never name.
- Costs: always ask owner first.

## verified
- works: site build:check; 86/86 site unit suites; 444/444 POS unit tests
- works: site browser suites 156/172 pass; POS browser suites 27/28 pass
- works: live backend = nodiag1-2026-12-16 = repo APP_VERSION (Deploy Apps Script run 51205561612, 23 Dec, "Deploy confirmed"); no apps-script commits after it
- works: latest main runs green in both repos (Pages, CodeQL, secret scan, POS Hosting deploy 25 Dec)
- works: free-pos.html APK link has a target: release android-25 is latest and holds mwakete-pos.apk (download itself not tried)
- unverified: live sites (proxy 403); hub push end to end
- broken (tests, cause unknown):
  - `gis is not defined`: verify-auth-account, -auth-split, -fb-help, -hints-flows, -messenger
  - verify-header-bar: product.html Tips/My Account not clickable at 701 + 820px
  - verify-perf: offline nav to unvisited page (TASKS.md #180 calls this known)
  - verify-logout CLS 0.0077; verify-more-colors new purple hex; verify-deletedmsg admin email in StoreExpiry.gs:28
  - timeouts/crashes: verify-badges-ui, -home-search, -inventory-page, -post-order-account, -searchbtn2, -store-flow-cover
  - POS firebase-cloud.e2e: sign-in timed out; PR #2 body says it needs Firebase emulators + Java, none started here
- broken (from code reading, not reproduced):
  - online order lowers marketplace stock, POS never learns, next sync pushes POS absolute count over it -> online sale undone, oversell risk. mwakete-pos js/integrations/mwakete.js reconcileSync + setVariantStock (adjustStock reason "count")
  - turning on mwaketeHubPush sends ALL past synced sales (no start date) -> online stock could drop for old sales
  - failed hub push not retried until a new sale when only the Google backend is used: sync.js returns early if nothing pending
  - buildSaleEvent sends type "sale" only; no refund event seen, though hub has hubIngestRefund

## gotchas
- Two stock paths (hub delta + account sync absolute). A delta-merge fix would double count if both are on.
- Hub push needs the shop's own Apps Script backend (apiUrl); a Firebase-only shop gets "no-backend".
- Site browser tests need servers: python3 -m http.server 8099 and node performance-audit/scripts/gzip-server.js (8100); NODE_PATH=$(npm root -g).
- Bash hook: <=10 separators, <=500 chars; put scripts in scratchpad. gh api REST only.
- Merge to mwakete-pos main deploys the live POS. Auto-merge permission covers ECC-audit fixes only.
- Earlier handoff: mwakete-pos git fetch once served a stale main; compare with gh api commits/main.
- Logs in this session's scratchpad (web/, pos/, *.results) go when the container does.

## git
- branch: claude/trusting-goldberg-yg3htf (both code trees clean before this file)
- recent: 193660f Phase A decisions (#265); a0b3dd8 Phase A plan (#264); 205b549 connect guide (#263)

## open-questions
- When an online order sells an item, should the POS count drop too? (recommended: yes)
- mwakete-pos PR #24 (Phase A) and old draft PR #2: merge, keep or close?
