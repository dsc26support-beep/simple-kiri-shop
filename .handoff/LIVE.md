# LIVE handoff (telegraphic)
updated: 2026-12-09
goal: ECC audit fixes, one PR each. owner: fix all, then ASK TO DEPLOY. why: Apps Script deploy is manual+owner-only; auto-merge audit-fix PRs only when ALL CI green+clean (never push main, never deploy).

## state
- merged: #215 ECC plugin, #216 checkout real error (frontend), #217 sheet connector refuses master sheet, #218 Db.updateRowFromObject sanitizes kept cols, #219 bookings by verified email only, #220 global code-email cap 60/h + safe greeting name (all backend except 215/216)
- open: #221 stale cart prices (frontend, sw v256), branch claude/stale-cart-1209. CI was running at last check. next: when green+clean -> POST pulls/221/ccr/ready_for_review, PUT pulls/221/merge squash at head sha. Merge main first if TASKS.md conflicts (keep both lines).

## next-steps
1. merge #221 when CI green.
2. tell owner: deploy backend. APP_VERSION main = mailguard1-2026-12-09 (covers #217-#220). Copy apps-script/*.gs, new Web App version, ?action=getVersion must match, test-connect a real seller sheet. Never claim deploy landed without that.
3. frontend (#216,#221) live on Pages; owner checks on fresh tab (change price, open cart).
4. ask owner which audit item next.

## decisions
- bookings: email-only match (phone unverified). trade-off: phone-only guest bookings vanish from account list.
- email cap: global per-hour, no lock (some callers already hold script lock); flood blocks real users up to 1h, accepted.
- not done: Drive-owner check for seller sheets (needs decision).

## still open from audit
duplicate orders after reload; order location edit skips eligibility (Customers.gs ~880); no status-transition guard/reservation expiry/order rate limit; code brute force via resend; suspended seller keeps POS/SMS; public Drive photos; featuring OCR auto-approve; unvalidated notification deepLink; sw.js PRECACHE gaps; CSP jsdelivr/ZXing no SRI; frame-ancestors/HSTS need Cloudflare (CEO decision). Not audited: Transactions/Deliveries/DriverWallet.gs, owner/*, order-room.js.
owner follow-ups: /plugin configure ecc@ecc in fresh session; optional PR pinning ecc 2.2.3.

## gotchas
hooks: bash <=500 chars, <=10 separators, no inline python, no sleep; fact-forcing gate on first edit/write (state callers+schema+verbatim instruction, retry alone); formatter rewrites big JS via Edit (use python patch script); no --amend; PRs are created draft.
tests: backend `for f in $(grep -l gas-harness tests/test-*.js) tests/test-myorders.js; do node $f; done`; browser tests need `python3 -m http.server 8099 --bind 127.0.0.1`; `npm run build:check`.
