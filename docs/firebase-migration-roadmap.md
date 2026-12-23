# Apps Script → Firebase migration roadmap

Incremental, weekly, reversible. Move the **mwakete.com marketplace** off Google Apps Script +
Sheets onto Firebase **one domain at a time**, with both systems running in parallel until each
piece is proven — never a big-bang cutover, never a week that can't be rolled back.

**Hard rules for this migration**
- **Free tier only.** Every step stays inside Firebase's free tier (Auth, Firestore, Hosting,
  Cloud Functions free quotas) until the owner explicitly approves a paid step. Any step that
  could cross into a paid tier is **flagged and paused for approval** — see [§7](#7-cost-ladder).
- **Apps Script + the Google Sheet stay as the live fallback** until a domain has run clean on
  Firebase for several weeks. Nothing in the Sheet is deleted on cutover.
- **The response contract never changes.** Handlers keep returning the same `{ok:true, …}` /
  `{ok:false, error}` envelope, so the frontend never knows which backend answered.

Context: the POS already runs on Firebase (Auth + Firestore + Hosting), and the marketplace
already verifies Firebase ID tokens (`apps-script/FirebaseAuth.gs`, Phase 0). See
[`system-map.md`](system-map.md), [`architecture.md`](architecture.md) and
[`pos-marketplace-funnel.md`](pos-marketplace-funnel.md).

---

## 1. The strategy: strangler fig behind a seam

Replace the backend piece by piece *behind a stable seam* while both run in parallel. The
frontend already talks to the backend through one object — `Api.get` / `Api.post` in
`assets/js/api.js`. That is the seam. Migration happens behind it; pages never change.

```
page → Api.post(action, payload) → [router] → Apps Script (/exec)   ← default
                                             ↘ Firebase (Functions / Firestore)  ← per-flag
```

A per-domain flag decides which backend serves each `action`. Flip forward to migrate; flip
back to roll back.

## 2. The per-domain migration recipe

Every domain follows the **same five reversible steps**, one per week (small domains combine
steps in a week; large ones take several):

1. **Dual-write** — the existing Apps Script handler keeps writing the Sheet *and* mirrors the
   write into Firestore. Reads still come from the Sheet. (If Firestore write fails, the Sheet
   write still succeeds — Firestore is secondary this step.)
2. **Parity check** — a nightly job compares Sheet rows against Firestore docs for that domain
   and reports drift. Do not proceed while drift is non-zero.
3. **Switch reads (canary)** — flip the read flag to Firestore for **one test store only**,
   verify against the Sheet, then widen to a few vendors, then all.
4. **Stop old writes** — once reads have been on Firestore cleanly, make Firestore the primary
   write and stop writing the Sheet (keep the Sheet copy frozen as backup).
5. **Retire** — remove the Apps Script handler for that action (or leave it dark behind the
   flag). Only after several clean weeks, archive the Sheet tab.

**Rollback at any step = flip the flag back.** Because of dual-write, both stores are current.

## 3. Order of migration — safest first, money last

| # | Domain | Why here | Risk |
|---|--------|----------|------|
| 1 | **Identity** (customers) | Already half-built (Firebase token bridge); unlocks everything | low |
| 2 | **Reference reads** — stores directory, product catalogue | Read-heavy, low-stakes, easy to parity-check | low |
| 3 | **Engagement counters** — views/visits | Tolerant of eventual consistency; offloads the Sheet | low |
| 4 | **Chat / messages** | Polling → Firestore realtime is a UX win; self-contained | medium |
| 5 | **Orders / bookings / inventory** | Money + atomicity; **do last** | high |

**Vendor identity is deliberately *not* step 1.** A Firebase/Google takeover of a vendor would
be a store takeover with no second factor (`CustomerOAuth.gs` already refuses vendor Google
sign-in for this reason). Decide step-up auth before migrating vendor login; customers first.

## 4. The safety net (every week, non-negotiable)

- **Per-domain flag** — a `BACKEND` map in `assets/js/config.js` (and/or Firebase Remote
  Config), e.g. `{ catalogueReads: 'appsscript' | 'firebase' }`. Mirrors the existing
  Script-Property flag pattern (`POS_HUB`, `WHOLESALE_TIERS`).
- **Dual-write + nightly parity check** with a drift alert. Parity = 0 is the gate to advance.
- **Canary ladder** — test store → handful of vendors → all. Never flip 100% in one move.
- **Rollback drill** — every migration PR states its exact rollback (which flag, back to which
  value) and is tested once on the canary before widening.
- **Keep the Sheet** — frozen as backup after cutover; archived only after N clean weeks.
- **Identical `{ok}` contract** — verified by running the existing frontend against the new
  backend with no page changes.

## 5. Where the server logic lives (decided: hybrid)

- **Direct Firestore + Security Rules** for catalogue/reference **reads** and simple
  per-user data — less code, cheap, fast.
- **Cloud Functions (callable)** for anything touching **money, stock, or cross-record
  invariants** — `createOrder`, checkout pricing, stock deltas, booking confirms. Firestore
  **transactions** replace the single `LockService` lock; server-authoritative pricing stays
  on the server, never the client (same rule as today).

## 6. Weekly plan (first quarter)

Each week = one shippable, reversible PR with a verify step. Dates are a cadence, not deadlines;
a week that isn't green rolls to the next week rather than forcing the flag.

| Wk | Deliverable | Verify | Rollback | Cost |
|----|-------------|--------|----------|------|
| 1 | **Seam.** `BACKEND` flag in `config.js` + router in `api.js`. Everything still → Apps Script. | Site behaves identically; flag toggles routing in a test build. | n/a (no behaviour change) | free |
| 2 | **Customer identity → Firebase primary.** Apps Script trusts the token; legacy email-code/Google/FB kept as fallback. | Sign in via Firebase; existing accounts still resolve by verified email. | Flag `auth:appsscript`. | free (Auth) |
| 3 | **Catalogue dual-write.** `createProduct`/store-profile handlers also mirror to Firestore `stores/{slug}/products`. Nightly parity check added. | Parity report = 0 drift over 3 nights. | Stop mirroring (flag); Sheet unaffected. | free |
| 4 | **Catalogue reads → Firestore (canary).** Flip read flag for the test store → verify → widen to all. | Catalogue pages match Sheet output for canary, then broadly. | Flag `catalogueReads:appsscript`. | free |
| 5 | **Engagement counters → Firestore.** views/visits increment in Firestore; trending carousels read from it. | Counts track; Sheet load drops. | Flag back; counters resume on Sheet. | free |
| 6 | **Chat → Firestore realtime.** Messages read/write Firestore with realtime listeners (replaces adaptive polling), behind a flag. | Two devices see a message live; offline queue still works. | Flag `chat:appsscript` (polling). | free* |
| 7+ | **Orders/bookings/inventory.** Callable Cloud Functions + Firestore transactions; dual-write; **long** parallel run before any read cutover. | Order totals, stock deltas and no-double-booking match the Sheet under load. | Flag per sub-domain; Sheet remains source of truth until cutover. | ⚠ see §7 |

\* Realtime listeners raise read volume — watch against free-tier limits (§7).

## 7. Cost ladder — where free tier can end

Flag the owner **before** any step that could cross a paid line. Expected order of pressure:

- **Free, comfortably:** Auth, Hosting, modest Firestore reads/writes, Cloud Functions within
  the free invocation quota.
- **Watch:** realtime chat listeners (week 6) and engagement counters raise read counts;
  dual-write (every domain) temporarily doubles writes.
- **Likely first paid pressure:** Firestore read/write volume as traffic grows, and Cloud
  Functions invocations once orders/checkout run on them (week 7+). Outbound network from
  Functions (e.g. image/email calls) needs the **Blaze (pay-as-you-go)** plan even to deploy a
  function that calls out.
- **Rule:** when a step needs Blaze or is projected to exceed a free quota, **stop and ask**,
  with an estimate. Nothing paid is enabled without the owner's explicit approval.

## 8. Decisions log

- **Strangler-fig, not rewrite.** Both systems run in parallel; migrate per domain.
- **Customers before vendors** for identity (vendor step-up auth is an open decision).
- **Hybrid logic** — Firestore+Rules for reads, Cloud Functions for money/stock (§5).
- **Free-tier only** until explicit approval (§7).
- **Sheet kept as fallback**, archived only after several clean weeks per domain.

## 9. Open decisions — recommended defaults

Each has a **recommended default** below; they are in force unless the owner changes them.

1. **Vendor step-up auth.**
   **Recommended default:** when a Firebase identity first links to an *existing* vendor store,
   require a one-time verification via the marketplace's **existing emailed-code 2FA**
   (`TwoFACodes`), then trust that device. New stores created through Firebase (email already
   verified) need no extra step. This reuses infrastructure already in the codebase and prevents
   a Google/Firebase takeover from becoming a silent store takeover. Customers stay single-step.
2. **Hosting.**
   **Recommended default:** **stay on GitHub Pages.** It's free, working, and unrelated to the
   backend migration. Revisit Firebase Hosting only if/when you want a single origin shared with
   the POS or need preview channels — not during this migration.
3. **Paid-tier ceiling.**
   **Recommended default:** **$0 auto-approved — ask before the first dollar** (consistent with
   the standing "always ask before any cost" rule). As an automatic tripwire, set a Firebase
   **billing budget alert at ~US$5/month** (warning) and **~US$20/month** (hard look), so spend
   can't creep up unnoticed between the weekly steps. Revise the figures once real traffic volume
   is known.

---

_Status: roadmap / recommendation. Nothing here is built yet. The first step (week 1 seam) is
small and reversible; start it on the owner's go-ahead._
