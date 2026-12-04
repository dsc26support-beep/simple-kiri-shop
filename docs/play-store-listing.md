# Mwakete POS — Google Play listing & data-safety (draft)

Account-independent copy for the Play Console listing of **`com.mwakete.pos`**
(the TWA in `pos-twa/`). Fill these fields in Play Console once the account exists.
Everything here is a draft to edit, not final — tune wording to taste.

## Store listing

- **App name:** `Mwakete POS`
- **Short description** (≤80 chars):
  `Sell in store, scan barcodes and manage stock — syncs with Mwakete.com.`
- **Full description** (≤4000 chars):

  ```
  Mwakete POS is the in-store till for sellers on Mwakete.com, Kiribati's online
  marketplace. Ring up sales, scan barcodes, take payments and manage your stock
  — on the same phone you already use.

  • Fast checkout — scan or tap items, take cash or other payments, print or share
    a receipt.
  • Barcode scanning with the phone camera.
  • Business tiers — a simple counter till, a retail shop with stock, or wholesale
    with invoices and a credit ledger.
  • Works offline — keep selling with no signal; it syncs automatically when you
    are back online.
  • Free for sellers on Mwakete.com.

  Mwakete POS is free for sellers. You sign in with your own POS account.
  ```

- **App category:** Business
- **Tags / keywords:** point of sale, POS, inventory, barcode, Kiribati, retail
- **Contact email:** (owner's support email)
- **Privacy policy URL:** `https://mwakete.com/privacy.html`
- **Website:** `https://mwakete.com`

## Graphics (assets to supply)

- **App icon (512×512, 32-bit PNG):** use `assets/img/app-icon-android-512.png`.
- **Feature graphic (1024×500 PNG):** ready →
  `pos-twa/play-assets/feature-graphic.png` (Mwakete purple + gold, app icon +
  name, "Free for sellers · works offline"). Regenerate/edit with
  `cd pos-twa/play-assets && node feature-graphic.js feature-graphic.png`.
- **Phone screenshots (min 2, max 8; 1080×1920-ish):** capture the real till on a
  phone — the sign-in/PIN screen, the Sell view with items, a receipt. Best taken
  on a seeded demo store so they show real content, not an empty till. Ask Claude
  to generate these once a demo session is available.

## Data safety form (answers)

Base answers — confirm against the live app before submitting. The POS is a
Firebase-hosted app: it talks to Firebase (Authentication, Firestore, App Check)
and, if the seller turns it on, a Mwakete Apps Script ledger; no ads, no
third-party analytics SDKs.

- **Does the app collect or share user data?** Yes (collects; no sharing with third
  parties).
- **Data types collected:**
  - *Personal info* — name, email (the seller's Mwakete account identity).
  - *Financial info* — purchase/transaction history (sales rung up in store).
  - *App activity* — in-app actions (sales, stock changes) for sync.
  - No precise location, no contacts, no photos/media harvested (camera is used
    live for barcode scanning only; frames are not stored or sent).
- **Is data shared with third parties?** No.
- **Is data encrypted in transit?** Yes (HTTPS to the backend).
- **Can users request deletion?** Yes — via the Mwakete account / support channel
  in `privacy.html`.
- **Is all collected data required?** Data is tied to running the seller's own
  store; none is used for advertising.

> Review each answer against the actual app behaviour before you submit — Play
> cross-checks the data-safety form against observed network/SDK behaviour.

## Release checklist (once the account exists)

1. D-U-N-S number → open Play Console org account ($25, approved).
2. Add the 4 upload-key secrets (see `pos-twa/README.md`) → CI builds a signed `.aab`.
3. Create the app in Play Console, upload the `.aab` to **internal testing**, keep
   **Play App Signing** on.
4. Copy the **Play App Signing SHA-256** into the **`mwakete-pos`** repo's
   `.well-known/assetlinks.json`, `firebase deploy`, then confirm
   `https://mwakete-pos.web.app/.well-known/assetlinks.json` returns it. (The POS
   is on Firebase now, so assetlinks lives there, not on mwakete.com.)
5. Fill this listing + data-safety, add screenshots + feature graphic.
6. Internal test on a real device — confirm the app opens **full-screen with no URL
   bar** (proves assetlinks verified). Then promote to production review.
