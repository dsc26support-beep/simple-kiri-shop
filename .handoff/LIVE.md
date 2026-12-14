# LIVE handoff (telegraphic)
updated: 2026-12-14
goal: owner asked: update Guides/privacy/terms (done+merged), then tidy tests. Now: land PR #233 (verify-footer fix).

## state
- MERGED: #231 policy/Help/privacy/terms/data-deletion (sw v259); POS #4 (guides g-privacy, g-terms, sw v36); #232 TASKS.md line.
- POS repo mwakete-pos: main fast-forwarded to 34af3a5 (= old default claude/pensive-curie-l1iir1); owner set main as default; old branch identical, owner may delete.
- OPEN: draft PR #233 (branch claude/fix-pos-sync-flaky-1214, test-only tests/verify-footer.js): cookie consent pre-set in desktop ctx (banner covered Terms link -> click timeout) + expects Free POS link on index.html only (#228). verify-footer 114/114 local.
- CI on #233 at last check: test, gitleaks, CodeQL green; Analyze JavaScript in_progress. Owner said "Merge 233" (twice, last "when green"). This handoff commit adds a push, so CI reruns on new head.
- test-pos-sync flake: nothing to fix; fixed in #225, test deleted in #229.

## next-steps
1. Wait for all checks green + mergeable_state clean on #233 head, then ready_for_review (POST pulls/233/ccr/ready_for_review) and squash merge with sha=<current head>. Owner already authorised.
2. Owner items: lawyer review of indefinite-retention clauses; confirm deletion routine clears StoreFollows/StoreLikes/StoreMarketingConsents/PushSubscriptions; OK on "MainKT can see records" wording + email-help offer for POS customer removal; phone/tablet check of #227 store header (31px taps); Switch-account pill (#208) unconfirmed on real phone.
3. Older: Apps Script deploy workflow (#222), backend deploy #217-#220 unconfirmed (needs ?action=getVersion). Not re-verified.

## decisions (why)
- Never merge unasked; wait for all checks green even when owner repeats "Merge N".
- POS text: records permanent (append-only ledger), no deletion promise; plain language; no secrets.
- Never force-push; new branch names for new work (ccr-d3214b0a-auhf97 on remote is stale).
- Test-only fix for footer: did not change site code.

## gotchas
- Bash hook: <=500 chars, <=10 separators: put commands in scratchpad scripts. Formatter rewrites JS on Edit: patch via python.
- Browser tests need python3 -m http.server 8099 --bind 127.0.0.1 from repo root (server may still be running).
- API cannot write refs/settings; direct fast-forward git push needed owner permission.
- Help is generated: edit assets/js/help-content.js then npm run build.

## open-questions
- Does live POS deploy from main? (owner moved default to main; deploy trigger unverified)
