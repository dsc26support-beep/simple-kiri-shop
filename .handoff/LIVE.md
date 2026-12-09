# LIVE handoff (telegraphic)
updated: 2026-12-09
task: ECC audit fixes, one PR each. owner wants: fix all, then ASK TO DEPLOY. auto-merge audit-fix PRs only when ALL CI green + clean (never main push, never deploy).

## done
- #215 ECC plugin enabled (merged)
- #216 checkout shows real store error (merged, frontend)
- #217 sheet connector refuses master sheet (merged, backend)
- #218 Db.updateRowFromObject sanitizes kept cols (merged, backend)
- #219 bookings matched by verified email only (merged, backend)
- #220 global code-email cap 60/h + safe greeting name (merged, backend)

## open
- #221 stale cart prices (frontend, sw v256) branch claude/stale-cart-1209. CI running; merge when green+clean (ready_for_review POST, squash PUT at head sha).

## deploy (owner, manual)
APP_VERSION on main = mailguard1-2026-12-09 (covers #217-#220 backend).
steps: copy apps-script/*.gs into Apps Script project -> Deploy > Manage deployments > edit > new version -> then open ?action=getVersion, must equal mailguard1-2026-12-09. also test-connect a real seller sheet (#217). never claim deploy landed without that.
frontend (#216, #221) live on Pages after merge; owner checks on fresh tab.

## still open from audit (not started)
duplicate orders after reload; order location edit skips eligibility (Customers.gs ~880); no status-transition guard / reservation expiry / order rate limit; code brute force via resend resetting attempts; suspended seller keeps POS/SMS; public Drive photos; featuring OCR auto-approve; notification deepLink unvalidated; sw.js PRECACHE gaps; CSP cdn.jsdelivr/ZXing no SRI; frame-ancestors/HSTS need Cloudflare (CEO decision). not audited: Transactions/Deliveries/DriverWallet.gs, owner/*, order-room.js.
owner follow-ups: /plugin list + configure ecc@ecc fresh session; optional PR pinning ecc 2.2.3 + marketplace entry.

## gotchas
hooks: bash <=500 chars, <=10 separators, no inline python, no sleep; fact-forcing gate on first edit/write (state callers+schema+verbatim instruction, retry alone); formatter rewrites big JS via Edit (use python patch script); no --amend without destructive-facts; PRs created draft, mark ready first.
tests: backend `for f in $(grep -l gas-harness tests/test-*.js) tests/test-myorders.js; do node $f; done`; browser tests need `python3 -m http.server 8099 --bind 127.0.0.1`; `npm run build:check`.
TASKS.md conflicts: both sides append -> keep both lines.
