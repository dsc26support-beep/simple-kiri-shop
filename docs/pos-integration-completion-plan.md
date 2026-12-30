# POS ↔ marketplace integration — completion plan

Audited 2026-12-30. Owner decisions baked in. Order = **dependency order**, not strict 1→5.
Nothing is built/merged without owner review (drafts-only); nothing paid without asking.

## Two integration modes (mutually exclusive — key context)
- **Connect to Mwakete** (`js/integrations/mwakete.js`, POS side; marketplace `Products.gs`,
  `PosStockSync.gs`, `StoreBrandSync.gs`, `Orders.gs`): the vendor signs into THEIR OWN
  marketplace store from the POS (customer→owner session bridge). Full two-way: Publish,
  stock push/pull merge (`posImportRecord`), photos, brand, and an online order lowers the
  POS count. Covers items 1 & 2. Does NOT need the Integration Hub.
- **Integration Hub push** (`js/integrations/mwakete-push.js`; marketplace `IntegrationHub.gs`,
  `IntegrationOutbox.gs`): one-way HMAC-signed push of POS sales → a store's stock, with an
  outbox for reliable delivery. Covers item 3. REQUIRES the hub provisioned (POS_HUB=on +
  a connection + the 3 MWAKETE_* script properties). Pauses while Connect mode is active.

## The 5 items — status (verified against code) + plan
1. **POS product & stock sync** — real & implemented (push/pull merge). TODO: end-to-end
   VERIFY on a test store in Connect mode (publish a product; change stock each side; confirm
   the merge + counts). No hub needed.
2. **Marketplace orders → POS held orders** — implemented (order-aware stock). TODO: VERIFY an
   online order lands as a POS held order and lowers the count.
3. **POS sales → marketplace stock (hub)** — implemented (signed push + external-sales ledger +
   outbox). TODO: LIVE VERIFY — blocked until the hub is provisioned (owner task, 2026-12-31
   11:00 Kiribati). Then a POS test sale must appear in the connection activity + drop stock.
4. **Customer data sharing** — DECISION: **minimal only**. Show the marketplace buyer's name +
   contact on the POS HELD ORDER (for fulfilment). No unified customer list, no extra PII
   crossing. Must stay within the privacy policy; buyer contact already travels with the order.
   Build (drafts-only) AFTER items 1–3 verify.
5. **Reliable two-way near-real-time sync** — DECISION: **near-real-time, free tier only**.
   Improve/confirm polling cadence + the existing outbox (retries, idempotency, dedupe). NO
   paid infra (no Cloud Functions/FCM) without explicit owner approval. Build AFTER 1–3 verify.

## Sequenced execution
1. **Provision the Integration Hub** (owner-side, scheduled 2026-12-31 11:00 Kiribati). Unblocks 3.
2. **Set up a dedicated TEST store** (throwaway marketplace store) + connect the POS to it.
3. **Verify 1 → 2 → 3** end-to-end on the test store (owner runs the POS steps; Claude checks
   the hub ledger / event sheets / sync history and fixes bugs via drafts-only PRs).
4. **Build item 4** (minimal held-order buyer contact) — drafts-only PR.
5. **Build item 5** (near-real-time reliability: cadence + outbox hardening) — drafts-only PR.

## Constraints
- Drafts-only for every build session; owner merges; merging mwakete-pos deploys live POS,
  Pages deploys mwakete.com.
- Apps Script deploys are owner-side/manual, unverifiable from the sandbox — give steps +
  `?action=getVersion` check, never claim a deploy landed.
- Free-tier only. Any cost → ask first. Never handle the hub Secret.
- Verify on a TEST store, never a live vendor.
