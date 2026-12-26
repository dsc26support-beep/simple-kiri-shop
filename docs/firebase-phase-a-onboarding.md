# Firebase Phase A — vendor onboarding & central stock (free tier)

**Status:** draft plan, not started. **Cost:** $0 (Firebase *Spark* / free plan — no
Cloud Functions). Companion to [`firebase-migration-roadmap.md`](firebase-migration-roadmap.md).

## Goal

Replace the per-vendor **Google Apps Script + Google Sheet** backend with one
central **Firestore** project where each vendor is a document, auto-created on
first sign-in. Onboarding becomes: install POS → sign in → done (no Sheet, no
Apps Script, no URL, no keys). You own all data centrally. Done entirely on the
**free Spark plan** — no billing card.

Phase A deliberately leaves the harder, paid pieces for Phase B (see *Out of
scope*), so we get real one-tap onboarding at zero cost and zero commitment.

## Why Spark/free is enough for Phase A

Onboarding and stock are plain Firestore reads/writes. **Security Rules** give
per-vendor isolation and **client-side transactions** give stock integrity — no
server code. The only things that *force* the paid Blaze plan are Cloud
Functions and any outbound network call, and Phase A has neither. At island
scale this stays inside Firestore/Auth/Hosting free quotas.

## In scope

- **Data model** in Firestore (below).
- **Auth**: vendor signs in with the existing Firebase email sign-in, or an
  invite code you issue.
- **Auto-onboarding**: on first sign-in with no store, the POS creates the
  vendor's store document + owner membership. One vendor = one record.
- **Security Rules**: a vendor can touch only their own store; the Mwakete admin
  account can read across all stores (central ownership).
- **Stock**: a sale writes a sale doc and decrements each product's stock in a
  Firestore **transaction**, client-side.
- **Offline**: Firestore offline persistence (the POS is already an offline PWA).
- **Behind the existing backend seam**, feature-flagged and reversible.

## Out of scope (deferred to Phase B / Blaze)

- Cloud Functions and trusted **server-side** money/stock writes.
- Moving the **marketplace hub push** (POS → mwakete.com) to a Function — it
  stays on the current Apps Script signer during Phase A.
- Payment verification, outbound calls, scheduled jobs.
- Bulk migration of existing Apps Script vendors (one-time importer comes later;
  their current setup keeps working untouched).

## Data model (Firestore)

```
stores/{storeId}
  name, ownerUid, currency, createdAt
stores/{storeId}/members/{uid}
  role: "owner" | "cashier" | "manager"
stores/{storeId}/products/{productId}
  name, sku, barcode, stock, price, archived
stores/{storeId}/sales/{saleId}
  items[], total, paymentMethod, createdAt, cashierUid
```

Central ownership: the Mwakete admin uid gets read access across all `stores/**`
(via a custom claim or a small allowlist in the rules).

## Onboarding flow

1. Vendor opens the POS and signs in (existing Firebase auth) — or enters an
   invite code you gave them.
2. If they have no store yet, the POS creates `stores/{…}` + their
   `members/{uid}` = `owner`. Rules allow a signed-in user to create exactly one
   store they own (or to join the store a valid code points to).
3. Finished. No Sheet, no Apps Script, no keys for the vendor.

## Stock integrity without Functions

A sale runs a Firestore transaction that writes the sale and lowers each line's
`stock`. Rules ensure only **members of that store** can write its products and
sales. This is the same trust level as today (an authenticated till operator),
just central and reliable instead of device-local. Tamper-proof server-side
writes are a Phase B hardening, not a Phase A blocker.

## Security Rules — the critical part

Rules are the whole security boundary in Phase A, so they get the most care:

- Read/write `stores/{s}/**` only if the caller is in `stores/{s}/members`.
- A user may create only a store they own; may not add themselves to someone
  else's store (code-join is validated).
- Admin uid: read-all for central ownership; no blanket write.
- **Tested with the Firestore emulator** (rules unit tests, free, local, in CI)
  before any real vendor is on it.

## Reversibility (strangler-fig)

The POS already abstracts its backend (`GoogleBackend` / `FirebaseBackend`). Add
a `FirestoreBackend` adapter behind that same seam, chosen by a per-store flag,
default **off**. Old Apps Script path is untouched; rollback is flipping the
flag. Pilot one vendor, then widen.

## Rollout steps

| Step | What | Cost |
| --- | --- | --- |
| A1 | Firestore data model + Security Rules + emulator rule tests | $0 |
| A2 | `FirestoreBackend` adapter behind the seam, feature-flagged | $0 |
| A3 | Auto-onboarding on first sign-in / invite code | $0 |
| A4 | Sale → transactional stock decrement + offline | $0 |
| A5 | Pilot 1 vendor behind the flag; verify isolation, offline, a real sale | $0 |
| — | *(later)* importer for existing Sheet vendors; Phase B Functions for money + hub forwarding | Blaze |

## Risks & mitigations

- **Rules bug → data leak.** Emulator rule tests + a single-vendor pilot before
  widening. This is the one thing we do not rush.
- **Client-trusted stock writes.** Accepted for Phase A (same trust as today);
  hardened with Functions in Phase B.
- **Sign-in friction for vendors.** Keep it to one email sign-in, or pre-issue
  invite codes so onboarding is paste-one-code.

## What stays the same in Phase A

- The marketplace hub push (POS → mwakete.com stock sync) keeps using the
  existing Apps Script signer. Only the POS's **own** backend moves to Firestore.
- Existing Apps Script vendors keep working with no change.

## Decisions (agreed with owner, 2026-12-26)

1. **Vendor identity: invite codes the owner issues.** Fits a curated
   marketplace and is paste-one-code simple for the vendor; only vetted vendors
   get a store. (Rejected: open email sign-up — anyone could create a store.)
2. **Hub push stays on Apps Script during Phase A.** Keeps Phase A at $0 and
   leaves the working forwarding untouched; it moves to a Cloud Function in
   Phase B (Blaze). (Rejected: move it now — needs Blaze + a billing card.)
3. **Pilot the owner's own shop first,** then one friendly vendor as the true
   multi-tenant isolation test. (Rejected: friendly vendor first — exposes a
   real user to early bugs.)
