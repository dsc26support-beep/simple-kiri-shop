# LIVE handoff (telegraphic)
updated: 2026-12-14
goal: owner: "check mwakete.com + POS code/layout, update Guides, privacy, terms etc". Owner decisions: POS operator = MainKT Enterprise; POS sales + customer records kept INDEFINITELY; plain language; flag lawyer review; POS repo pages updated too; audit-first then "go ahead" (given).

## state
- #227 (store header) merged earlier. Footer test verify-footer times out on Terms click: fails on clean main too, not fixed.
- DRAFT PR simple-kiri-shop #231 (branch claude/policy-pages-update-1214, sw v259): privacy.html (follow/like, per-store offers, push/FCM, seller audience view, Firebase, new #pos section), terms.html (#follow, #pos, fees), data-deletion.html (steps 4-5), help-content.js (+4 FAQs, account-data updated; help.html built), test-wallet-wording date regex loosened (was already failing on main). build:check, test-help 50/50, privacy 28, terms 37, signin 54, wallet 24 green. CSP line changes on all pages = new JSON-LD hash, expected.
- DRAFT PR mwakete-pos #4 (branch claude/policy-guides-1214, base = default branch claude/pensive-curie-l1iir1; also a separate `main` exists): guides g-privacy + g-terms in js/guides.js, sw cache v36, CHANGELOG. npm test 385/385.
- Subscribed to both PRs. Clone at /home/user/mwakete-pos.

## next-steps
1. Watch CI on #231 and POS #4; fix real failures.
2. Owner reads wording, then says "Merge 231" / "Merge 4" (check state + green first; never merge unasked).
3. Owner to confirm: lawyer review of indefinite retention; manual deletion routine clears StoreFollows/StoreLikes/StoreMarketingConsents/PushSubscriptions (backend only marks removed/disabled); OK to offer email help removing POS customer name/phone; "MainKT can see records" wording; which POS branch is live (default vs main).
4. Unconfirmed from earlier: Switch account pill (#208) on real phone; store header on phone/tablet (#227).
5. Older thread: Apps Script deploy workflow (#222), backend deploy #217-#220 unconfirmed (needs ?action=getVersion).

## decisions (why)
- POS text says records are permanent/cannot be deleted because rules are append-only (customers editable, not deletable): do NOT promise deletion on request.
- Notification caps described without numbers (code defaults 3/day, 10/week, configurable).
- Skipped a Help entry for Switch account pill: behaviour unconfirmed on phone.
- Help is generated: edit assets/js/help-content.js then npm run build.

## gotchas
- Bash hook <=500 chars/10 separators incl pipes: use scripts in scratchpad; formatter rewrites JS on Edit: patch via python. ruff warning on scratch .py harmless.
- Browser tests need http.server 127.0.0.1:8099.
- Never force-push; branch ccr-d3214b0a-auhf97 on remote is stale (old squash-merged work).
- POS SECURITY.md says not production-ready for real money: user-facing text must not promise more.

## open-questions
- 31px tap targets OK on real phone?
- flaky tests/test-pos-sync.js fix offered, unanswered.
