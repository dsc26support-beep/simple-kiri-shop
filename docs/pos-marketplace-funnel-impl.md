# POS ↔ marketplace funnel — implementation plan (Phases 1 & 2)

Companion to `docs/pos-marketplace-funnel.md` (the strategy + decisions). Phase 0 (the Firebase
ID-token bridge) is prototyped in PR #239. This doc is the build plan for the two user-facing
directions, with the integration points verified against both codebases on 15 Dec 2026.

Two repos: **marketplace** = `dsc26support-beep/simple-kiri-shop` (Apps Script + GitHub Pages),
**POS** = `dsc26support-beep/mwakete-pos` (Firebase/Firestore PWA).

## Verified integration points (read from code, 15 Dec)
- **Cross-origin calls:** the marketplace is called with a `text/plain;charset=utf-8` POST body to the
  `/exec` URL (`assets/js/api.js`) — a "simple" request, so no CORS preflight. The POS adapter uses
  the exact same shape (it already calls Firebase cross-origin; this adds script.google.com).
- **Marketplace actions to reuse** (all exist): `firebaseVerify` → to become `firebaseSignIn`
  (Phase 0 bridge); `registerOwner` (create store, needs a verified customer); `ownerFromCustomer`
  (customer → owner session; for a normal vendor it returns the store, `{noStore:true}` if none —
  no login code); `listOwnerProducts` (pull the vendor's catalogue); `createProduct`/`updateProduct`
  (`actionCreateOrUpdateProduct`); `uploadProductPhoto` (owner-auth photo upload to Cloudinary).
- **Account model:** `resolveProviderSignIn` + `CustomerIdentities.gs` handle find-or-create and
  linking; a Firebase-verified email satisfies the marketplace's email-verification (no emailed code).
- **POS photos:** stored as **base64 data-URLs on `product.image`** in local IndexedDB (never synced
  to Firestore). So POS→marketplace can read a product's photo directly and POST it to
  `uploadProductPhoto`. Marketplace→POS copies the stored Cloudinary URL onto the POS product.
- **POS product shape:** `{ id, name, price, stock, sku/barcode, qtyBreaks, category, unit, image }`
  (`js/catalogue*.js`).

## Decisions (confirmed by owner, 15 Dec)
1. **Vendor-2FA: YES — a step-up code gates the migration.** After Firebase sign-in, and before any
   catalogue pull or push, the vendor confirms an **emailed verification code** (reuse the
   marketplace's existing code flow: `requestCustomerEmailVerification` / `verifyLoginCode`). A
   Firebase/Google account alone can't migrate or open a store without proving the emailed code. This
   gates the **first link** in both directions.
2. **Firebase Script Properties: DONE** (owner-reported 15 Dec; not verifiable from the build sandbox).
   `FIREBASE_PROJECT_ID=mwakete-pos` + `FIREBASE_API_KEY` set. The key was the wrong one until 31 Dec
   2026: see "The key for servers" in `pos-marketplace-funnel.md`. **NB:** the bridge only works once the
   Phase 0 code (PR #239, `FirebaseAuth.gs`) is **merged and the backend redeployed** — the properties
   do nothing on their own until then.
3. **Product idempotency: YES — match by `barcode`/`sku`** (re-runs update, never duplicate); products
   with no barcode use a stored POS↔marketplace id map (POS: a `mwaketeProductId` field).

## New requirement (owner, 15 Dec): automated ongoing sync
The owner wants the catalogue/stock **kept in sync automatically** between the two interfaces, not just
a one-time copy. This is **Milestone E** below — the old Phase 3. It is the largest and riskiest piece
(it creates two writers for the same stock, which the POS architecture explicitly warns against), so
its design is now specified from the owner's answers (full catalogue · POS authoritative for stock ·
periodic/eventual cadence — see Milestone E). Milestones A–D still ship first and stand on their own;
sync layers on top of a linked POS business + its store.

## Milestone A — shared identity (marketplace, Apps Script) · small
- **A1** `FirebaseAuth.gs`: add `actionFirebaseSignIn(body)` = `verifyFirebaseIdToken` →
  `resolveProviderSignIn({provider:'firebase', providerUserId: uid, email, emailVerified:true, name})`.
  Keep `firebaseVerify` as the probe or retire it.
- **A2** `CustomerIdentities.gs`: add `firebase:'Mwakete POS'` to `PROVIDER_LABELS`; add
  `firebase: has('firebase')` to `customerSignInMethods`.
- **A3** `Code.gs`: add `'firebaseSignIn'` to `PUBLIC_POST_ACTIONS` + dispatch.
- **A4** Tests: extend `tests/test-firebase-auth.js` + a sign-in/linking test (mock UrlFetchApp +
  resolveProviderSignIn), mirroring `test-google-signin.js`.
- **A5** Owner: set the Script Properties (decision 2), deploy, confirm.
- **Result:** a Firebase user ⇒ a mwakete.com customer account, email auto-verified.

## Milestone B — POS marketplace adapter (mwakete-pos) · medium
- **B1** Replace the `js/integrations/mwakete.js` stub with a real adapter that speaks the marketplace
  protocol: `text/plain` POST of `{action, …}` to the marketplace `/exec` URL. Methods: `signIn()`
  (get `firebase.auth().currentUser.getIdToken()` → `firebaseSignIn` → customerToken),
  `ownerFromCustomer()`, `registerStore(form)`, `listOwnerProducts()`, `createProduct(p)`,
  `uploadProductPhoto(productId, dataUrl)`.
- **B2** Config: add the marketplace `/exec` URL as a public config value (alongside `OFFICIAL_LINKS`).
- **B3** One shared **catalogue-mapping** module (POS product ⇄ marketplace fields), so both directions
  map in one place.
- **B4** Tests: drive the adapter against a fake marketplace server (the POS suite's existing pattern,
  like `tests/mwakete.test.js`).

## Milestone C — Phase 1: Vendor → POS · medium
- **C1** POS Setup screen (`js/integrations/mwakete-ui.js`): **"Sign in with Mwakete"** → Firebase
  Google sign-in → `signIn()` → **emailed step-up code** (decision 1:
  `requestCustomerEmailVerification` → `verifyLoginCode`) → `ownerFromCustomer()`. `{noStore:true}` →
  offer Milestone D instead.
- **C2** Pull: `listOwnerProducts()` → map → write to Firestore `businesses/{uid}/products`. Photos:
  copy each listing's Cloudinary image URL onto the POS product.
- **C3** Idempotent: match by barcode/sku; update rather than duplicate on re-run.
- **C4** Progress UI + a "copied N products" summary.

## Milestone D — Phase 2: POS → marketplace (incl. photos) · medium–large
- **D1** POS Setup: **"Create my free Mwakete online store"** → short prefilled confirm (name + phone
  from the POS business profile, plus the two required marketplace fields: Messenger handle + store
  type).
- **D2** Firebase sign-in → `signIn()` → **emailed step-up code** (decision 1) → `registerStore(form)`
  (→ `registerOwner`) → owner session via `ownerFromCustomer()`. One-store-per-account is enforced
  server-side; if a store already exists, **link** and offer to push updates instead of erroring.
- **D3** Seed each POS product: `createProduct(mapped)` then, when `product.image` is present,
  `uploadProductPhoto(newProductId, product.image)` (the base64 data-URL). This is the heaviest part —
  it's the photo export path out of the POS's on-device rule.
- **D4** Idempotent, batched with a progress bar; skip/replace on re-run by the id map.
- **D5** Deep-link into the new mwakete.com store; done summary.

## Milestone E — automated ongoing sync (owner's new requirement) · large
Builds on a linked POS business ↔ store (A–D). **Design confirmed by the owner, 15 Dec.** It is the
largest, most careful piece — it makes two systems writers of the same stock — so the authority rule
below is what keeps them from drifting.

Confirmed design:
- **Scope:** **FULL catalogue** — stock + prices + new/edited products (not cost prices). A product
  added or re-priced on either side appears on the other.
- **Authority:** the **POS is the source of truth for stock** — a physical sale is the real inventory
  event; the marketplace mirrors it. Price/product edits flow from whichever side made the change.
- **Cadence:** **periodic / eventual**, not real-time. The POS already batches and works offline
  (Kiribati connectivity), so "push on reconnect + a short interval" is robust and cheap.
- **Mechanism:** POS → marketplace reuses the Milestone-B adapter + the POS's existing change queue;
  marketplace → POS adds a `listOwnerProductChanges(since)` action the POS polls on open/interval. No
  marketplace time-trigger needed for POS-origin changes (the POS pushes).
- **Conflict rule:** stock = POS wins; a field edited on both sides since the last sync = last-write-wins
  with the loser logged for review.
- **Cost:** heavier Firestore + Apps Script use; reaches paid tiers as it scales ("when bigger") —
  flagged, no spend without asking.

Owner decisions (15 Dec): full catalogue · POS authoritative for stock · periodic/eventual cadence.

## Data mapping (both directions)
| POS field | Marketplace field | Notes |
|---|---|---|
| name | product name | |
| price | price | |
| stock | stock (→ `Variants`) | |
| sku / barcode | barcode | idempotency key |
| qtyBreaks | bulk/quantity pricing | |
| category | category | map to marketplace categories; default if unmatched |
| image (base64 data-URL) | Cloudinary image | POS→M uploads via `uploadProductPhoto`; M→POS copies the URL |
| cost | — | **excluded** (vendor-internal) |

## Security
- Milestone C vendor-2FA per decision 1.
- Account match only on a **verified** email; a new identity whose email matches an existing account is
  not auto-merged (prove-first, `resolveProviderSignIn`).
- Rate-limit `firebaseSignIn`, `registerOwner`, product writes (existing limiters + new one on sign-in).
- **Dormant until configured:** the marketplace actions fail closed without `FIREBASE_*`; the POS UI
  sits behind a flag. The live site and POS are unaffected until both are switched on.

## Testing
- **Marketplace:** node tests (mock `UrlFetchApp`) for `firebaseSignIn` + linking; existing suites must
  stay green.
- **POS:** adapter unit tests vs a fake marketplace server; an e2e against the Firebase emulator plus a
  **marketplace test deployment** (a separate Apps Script deployment + test sheet — never the live one).
- **Manual:** one test vendor, both directions, verifying products + photos land correctly.

## Rollout / owner steps
1. Phase 0: set `FIREBASE_*` Script Properties; deploy marketplace; confirm the token bridge with a
   real POS token (`docs/pos-marketplace-funnel.md`).
2. Ship Milestone A (marketplace sign-in) dormant; deploy.
3. Ship Milestones B–C (Vendor → POS); `firebase deploy` the POS; test with a real vendor.
4. Ship Milestone D (POS → marketplace, photos); test; enable the Setup-screen entry points.

## Effort snapshot
A small · B medium · C medium · D medium–large (photo upload is the bulk). Each milestone ships behind a
flag, so value lands incrementally and nothing touches the live systems until switched on.
