# POS ↔ marketplace account funnel — plan

> Status: **plan + Phase 0 prototype**. Owner decisions captured 15 Dec 2026. Nothing beyond the
> Phase 0 Firebase-token bridge is built yet. This doc is the record to refine against.

## Goal (owner, 15 Dec 2026)
One shared account across **mwakete.com** (the marketplace) and the **Mwakete POS**
(`mwakete-pos.web.app`), working **both directions**:

- **Vendor → POS:** an existing mwakete.com vendor opens the POS and is signed in with the *same
  account* — one tap, no new sign-up.
- **POS user → marketplace:** a new POS user can create a mwakete.com online **store** with that
  same account — a short, mostly-prefilled setup.

On first crossing, **copy the catalogue once** (products, prices, stock, barcodes, bulk breaks **and
product photos** — owner decision, 15 Dec; not cost prices). **No ongoing live sync** in v1.

## Decision: Firebase is the shared identity (adopted additively)
The owner's direction is to migrate to **Firebase** over time, keeping Apps Script / Google
Workspace as the backup "when it gets bigger." So rather than build a throwaway Apps-Script-token
bridge, we make the **Firebase account the single identity now** — but **additively**:

- The marketplace keeps **all** its existing sign-in (emailed login codes, Google, Facebook) as
  legacy/backup. Nothing existing is removed.
- The marketplace *adds* a path that **trusts a Firebase identity** (a verified Firebase ID token),
  keyed on **Firebase UID + verified email**.

Why this fits:
1. The POS is already on Firebase Auth (project `mwakete-pos`) — no new system, free tier.
2. The marketplace already verifies Google ID tokens (`CustomerOAuth.gs`), so the "hand the token
   back to Google" pattern is proven and reused here.
3. **Firebase emails are already verified** (Google, or Firebase's own verification), so the
   marketplace can *trust that* and skip its emailed-code step — which is what makes "create a store
   with one click" actually feel like one click.

The bridge we build now (marketplace verifies Firebase tokens) is a **stepping stone** toward the
eventual full migration, not throwaway work.

## Architecture
- **Identity:** Firebase (Google-first; Firebase email/password also works). Both apps authenticate
  the user via Firebase; the user's Firebase **ID token** is the credential passed to the marketplace.
- **Bridge:** the marketplace Apps Script backend accepts a Firebase ID token, verifies it, and maps
  it to its own customer record by **Firebase UID + verified email**. Reuses the existing
  `resolveProviderSignIn` account-linking rules (identity seen before → its account; a new identity
  whose email matches an existing account is **not** auto-merged — the user proves that account
  first). Provider key: `firebase`.
- **Transport:** marketplace is Apps Script `?action=` POST (not REST). The POS calls it the same
  cross-origin way the marketplace's own `api.js` already does.

### Catalogue copy (one-time, both directions)
- POS product → marketplace: `createProduct` / `actionCreateOrUpdateProduct` (name, price, stock →
  `Variants`, barcode, bulk breaks, category).
- Marketplace product → POS: write into Firestore `businesses/{uid}/products`.
- **Product photos ARE carried over (owner decision, 15 Dec).** This takes real work, because the POS
  keeps product photos on the device, never in the cloud:
  - **POS → marketplace:** the import runs inside the POS app, which *can* read the on-device photos,
    so it uploads each product's photo to the marketplace's image store (Cloudinary, via the
    marketplace's existing image-upload flow) and attaches the returned URL to the created listing.
    This is the bigger lift — it opens an export path out of the POS's "photos stay on device" rule
    (photos still stay on-device for normal POS use; the import copies them out only when the vendor
    asks). Needs the marketplace's authenticated image-upload endpoint wired into the POS adapter.
  - **Marketplace → POS:** the marketplace already stores Cloudinary image URLs, so the copy just
    writes those URLs onto the POS product (the POS shows the cloud image). Lighter.
- **Still excluded:** cost prices (vendor-internal, not part of a public listing). One-time copy, not
  ongoing sync.

## Phases
| Phase | What | Status |
|---|---|---|
| **0 — identity bridge** | Marketplace verifies a Firebase ID token → `{uid, email, emailVerified, name}` | **Prototype shipped** (this PR) |
| **1 — Vendor → POS** | "Sign in with Mwakete" in the POS → resolve the account → one-time copy the vendor's catalogue into the POS | planned |
| **2 — POS → marketplace** | "Create my free Mwakete online store" → short prefilled form → create account (email already verified) + store (pre-approved, live) → one-time copy POS catalogue | planned |
| **3 — later ("when bigger")** | Ongoing sync, full marketplace-data → Firestore migration | not now |

## Phase 0 prototype (in this PR)
New `apps-script/FirebaseAuth.gs`:
- `verifyFirebaseIdToken(idToken)` — mirrors `verifyGoogleIdToken`:
  - **Fails closed** unless Script Properties `FIREBASE_PROJECT_ID` **and** `FIREBASE_API_KEY` are
    set. The key is **not** the POS web key: see "The key for servers" below.
  - Decodes the token payload and pins the project: `aud === FIREBASE_PROJECT_ID`,
    `iss === https://securetoken.google.com/<projectId>`, `exp` in the future.
  - **Authoritative check:** hands the token to Google Identity Toolkit
    `accounts:lookup` (signature + project binding + current `emailVerified`). A token for a
    different Firebase project fails here.
  - Requires `emailVerified === true` and a present email (same rule as Google sign-in — an
    unverified address must never match an existing account).
- `actionFirebaseVerify(body)` — public probe that returns the verified `{uid, email, emailVerified,
  name}` for the token holder (no session issued, **no account written**). This is the Phase-0 probe;
  Phase 1 replaces it with a real `firebaseSignIn` that calls `resolveProviderSignIn`.

Tests: `tests/test-firebase-auth.js` (mirrors `test-google-signin.js`) — every verification check has
a test that fails if the check is removed (aud, iss, exp, emailVerified present-and-true, uid match,
fail-closed when unconfigured, non-200, unparseable, network error, empty token).

### Owner deploy + real-token test (Phase 0)
> Done. The probe `firebaseVerify` was removed on 31 December 2026; `firebaseSignIn` is the live sign-in.

1. In the marketplace Apps Script project (admin@mwakete.com) → **Project Settings → Script
   Properties** add: `FIREBASE_PROJECT_ID = mwakete-pos` and `FIREBASE_API_KEY =` the key for servers
   (below).
2. Deploy the backend (new `APP_VERSION`), confirm `?action=getVersion`.
3. From the POS (signed in), grab `firebase.auth().currentUser.getIdToken()` and POST it to the
   marketplace as `{ action:'firebaseVerify', idToken:'…' }`. Expect `{ok:true, uid, email,
   emailVerified:true}`. With the props unset it must refuse (fail-closed).

### The key for servers
`FIREBASE_API_KEY` needs a key of its own. The POS web key
(`mwakete-pos/js/integrations/firebase-config.js`) is limited to the POS web address, so Google
answers a server with 403, and "Connect to Mwakete" fails with "Sign-in failed - please try again".
That was the case until 31 December 2026.

1. Google Cloud, project `mwakete-pos`, Credentials > Create credentials > API key. Name it
   `mwakete.com server`.
2. Application restrictions: **None** (Apps Script has no fixed address). API restrictions: **only
   Identity Toolkit API**.
3. Put it in the Script Property. No deploy needed. Never in a repository, the app or a chat.

Keep the web key as it is: the POS app uses it. Test: `tests/integration/connect.integration.js` in
`mwakete-pos`.

## Security considerations (decide before Phase 1)
- **Vendor 2FA.** The marketplace deliberately does **not** let vendors sign into an existing store
  via Google (a Google takeover would become a store takeover with no second factor —
  `CustomerOAuth.gs`). Phase 0 is **customer-level only** and never signs a vendor in. Before Phase 1
  "Vendor → POS" for an *existing* store, decide: accept Firebase as sufficient (the POS is a
  trusted-device model), or require a step-up.
- **Account match by email** only ever on a **verified** email, and a new identity whose email
  matches an existing account is **not** auto-merged — the user proves that account first
  (`resolveProviderSignIn`). Vendors who used different emails on each system get a manual
  "sign into both to link" fallback.
- **Production data:** Phase 2 creates real, live stores — always behind an explicit tap, marketplace
  stays authoritative.

## Cost
Nothing new to approve now: Firebase Auth (email/password, Google) is free; Firestore/Hosting on the
free tier. The eventual full migration + heavier Firestore use will reach paid tiers as it scales —
flagged for the owner at that point (never crossed into paid without asking).

## Open decisions for the owner
1. Vendor-2FA stance for the "Vendor → POS" direction (above).
2. Images: **DECIDED (owner, 15 Dec)** — include product photos in the import both ways (see
   Catalogue copy). The POS→marketplace direction uploads on-device photos to Cloudinary, so it needs
   the marketplace's authenticated image-upload endpoint wired into the POS adapter.
3. Confirm v1 = one-time copy (recommended), not live sync.
