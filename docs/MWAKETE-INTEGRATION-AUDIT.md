# Mwakete ecosystem — integration architecture audit

> **Phase One deliverable — READ-ONLY, DOC-ONLY.** This document describes the
> *current* integration between the Mwakete Marketplace (this repo,
> `simple-kiri-shop`) and the standalone Mwakete POS
> (`dsc26support-beep/mwakete-pos`). It designs nothing and changes no
> application code. Every claim is cited to a file, function, action name,
> sheet/tab or Firestore collection. Where a feature cannot be confirmed from
> code alone, it is classified **B — implemented but NOT verified** and the test
> that would confirm it is named.
>
> Author: Claude (chief-engineer delegate). Date: 2026-12-30.
> Marketplace build audited: `APP_VERSION = cleanup2-2026-12-27`
> (`apps-script/Code.gs:180`). POS commit audited:
> `d18ebf4` on `main`.

## 0. Scope, method, and a note on the brief

**Repos read**

- **Marketplace** = this repo. Google Apps Script backend
  (`apps-script/*.gs`, 56 files), static GitHub Pages frontend (`*.html`,
  `assets/js`, `assets/css`), a Google Sheet as the datastore. Public web-app
  entry points are `doGet`/`doPost` in `apps-script/Code.gs`.
- **POS** = `dsc26support-beep/mwakete-pos` (read at commit `d18ebf4`). A
  Firebase-hosted offline-first PWA (IndexedDB queue + Firestore), served at
  `mwakete-pos.web.app`. Integration layer in `js/integrations/`, sync engine
  `js/sync.js`, stock link `js/stock-link.js`, rules `firestore.rules`,
  optional per-business Apps Script starter `google-apps-script/Code.gs`.

**Correction to the brief.** The task referenced
`docs/pos-integration-completion-plan.md` as the existing summary to build on.
**That file does not exist in this repo.** The equivalent content is spread
across real docs that this audit cites instead:
`docs/pos-integration-architecture.md`, `docs/pos-integration-audit.md`,
`docs/pos-integration-final-report.md`, `docs/pos-shared-stock.md`,
`docs/pos-connect-guide.md`, `docs/pos-brand-sync.md`,
`docs/inventory-sync.md`, `docs/pos-marketplace-funnel.md`,
`docs/pos-marketplace-funnel-impl.md`, `docs/mwakete-pos-architecture.md`,
`docs/firebase-phase-a-onboarding.md`, `docs/system-map.md`, and the
`.handoff/` log (notably `LIVE.md` and `20261226-0600-till-pairing-live.md`).

**Method.** Router/action map read in full from `apps-script/Code.gs`.
Integration backends read: `IntegrationHub.gs`, `IntegrationOutbox.gs`,
`PosStockSync.gs`, `PosPairing.gs`, `StoreBrandSync.gs`, `FirebaseAuth.gs`.
POS side read: `mwakete.js`, `mwakete-push.js`, `mwakete-ui.js` (skim),
`catalogue-import.js`, `firebase.js`, `firestore.js`, `firebase-config.js`,
`stock-link.js`, `sync.js`, `firestore.rules`, `google-apps-script/Code.gs`.
Status/verification cross-checked against the `.handoff/` log.

---

## 1. Inventory of each system

### 1A. Mwakete POS (`mwakete-pos`) — Firebase PWA

| Capability | Where | Notes |
|---|---|---|
| Auth | `js/integrations/firebase.js` (`FirebaseBackend`) | Firebase **Email/Password**, email **must be verified** before any sync; SDK lazy-loaded from gstatic CDN; works fully offline without sign-in. |
| App config | `js/integrations/firebase-config.js` | Project `mwakete-pos`; `apiKey`, `appId`, `authDomain` etc. are **public client identifiers** (correctly documented as such). Optional App Check reCAPTCHA v3 **site** key present (`FIREBASE_APPCHECK_SITE_KEY`); enforcement toggled in Firebase console. |
| Business registration | `js/register.js`, `js/onboarding.js` | Business = one Firestore doc. |
| Business types / tiers | `js/tiers.js`, `js/tier-ui.js`; validated in `firestore.rules` (`tier in ['counter','retail','wholesale']`) | Counter / Retail / Wholesale. |
| Product mgmt / catalogue | `js/catalogue.js`, `js/catalogue-ui.js` | Price, SKU, barcode, category, packs, qty-breaks, price history. |
| SKU / barcode | product fields `sku`, `barcode` (`validProduct`/`validStoreProduct` in `firestore.rules`) | barcode ≤80, sku ≤64–80 chars. |
| Inventory / stock | `js/stock.js`, `js/stock-ui.js`; movements `stockMoves` (`validStockMove`) | Per-device stock, append-only `stockMoves` ledger with reasons (`purchase/adjustment/count/damage/return/correction`). |
| Sales | `js/txn.js`; `sales` collection (`validSale`) | Append-only ledger, 1–200 line items, multi-method payments (`validPayments`, ≤4 lines). |
| Refunds / credit notes | `js/refunds.js`; `refunds` (`validRefund`) | Capped at the parent sale's total; `restock` flag. |
| Customers (trade) | `js/customer-picker-ui.js`; `customers` (`validCustomer`) | Credit limit / terms / tax number. |
| Quotes, purchase orders, suppliers | `quotes`, `purchaseOrders`, `suppliers` | Wholesale workflow. |
| Invoices (wholesale, tax, credit ledger) | `js/invoices.js`; `validInvoice` | Tax invoice carried on a sale; account/paid modes. |
| Offline store | `js/db.js` (IndexedDB) | The **offline queue**, not the ledger. |
| Cloud backends (behind one sync seam) | `js/sync.js` + three adapters | **(1)** `GoogleBackend` (`js/integrations/google.js` + optional `google-apps-script/Code.gs`) legacy per-business Sheet; **(2)** `FirebaseBackend` (`firebase.js`) Firestore `/businesses/{ownerUid}`; **(3)** `FirestoreBackend` (`firestore.js`) Phase A `/stores/{storeId}` central multi-tenant, **default OFF**. |
| Sync engine | `js/sync.js` (`POSSynchroniser`, `SyncBackoff`) | Per-record accept/reject; jittered exponential backoff (30 s → 15 min); rounds of 200; oldest-first so a refund never precedes its sale. |
| Staff / roles | `firestore.rules` staff model | `cashier / manager / inventory / auditor`; owner manages staff. |
| Notifications / receipts / reports | `js/receiptshare.js`, `js/printer.js`, `js/analytics.js`, `js/cloudreport.js` | Receipt share, thermal printer, analytics, cloud report. |
| Tamper-evident audit log | `audit` collection (`validAuditEntry`) | 64-hex hash chain (`prev`,`hash`) checked client-side. |
| Marketplace link (the integration) | `js/integrations/mwakete.js`, `mwakete-push.js`, `mwakete-ui.js`, `catalogue-import.js`, `stock-link.js` | See §2–§3. |

### 1B. Mwakete Marketplace (`simple-kiri-shop`) — Apps Script + Sheets + Pages

**Backend actions** are dispatched in `apps-script/Code.gs` from two arrays:
`PUBLIC_POST_ACTIONS` (self-authorising) and `PROTECTED_POST_ACTIONS` (require
an owner session via `requireAuth(body.token)`), plus a small `doGet` set of
public reads. GET is public reads; POST carries the token *inside the JSON
body* (no `Authorization` header) so Apps Script avoids CORS preflight.

| Capability | Representative actions / files |
|---|---|
| Customer auth (passwordless, Google, Facebook, password, links) | `registerCustomer`, `loginCustomer`, `verifyCustomerLogin`, `googleSignIn` (`CustomerOAuth.gs`), `facebookSignIn` (`FacebookAuth.gs`), `customerPasswordLogin` (`Customers.gs`, `Passwords.gs`, `CustomerIdentities.gs`) |
| **Firebase (POS) sign-in bridge** | `firebaseVerify`, `firebaseSignIn` (`FirebaseAuth.gs`) |
| Seller registration / sign-in | `registerOwner`, `loginOwner`, `ownerFromCustomer` (`Auth.gs`, `SellerApplications.gs`) |
| Storefronts / public reads | `listStores`, `getStorePublicInfo`, `listProducts`, `getProduct`, `searchProducts`, `getHomePageData` (`doGet`) |
| Catalogue / products / variants | `createProduct`/`updateProduct` (`Products.gs`, `ProductVariants.gs`, `ProductOptions.gs`, `ProductDetails.gs`, `ListingRules.gs`) |
| Categories & listing review | `listCategories`, `requestCategory`, `reviewCaseAction` (`ListingReview.gs`) |
| Inventory & stock | `getInventory`, `receiveStock`, `adjustStock`, `listStockMovements`, locations/suppliers/transfers (`Inventory.gs`, `InventoryLocations.gs`) |
| Inventory **import/sync** (sheets, CSV) | `saveInventoryConnection`, `previewInventoryImport`, `applyInventoryImport`, `testSheetConnection`, `syncNow`, `resolveSyncConflict` (`InventorySync.gs`) |
| Cart / checkout / orders | `saveAbandonedCart`, `createOrder` (`Orders.gs`), order rooms `tx*` (`Transactions.gs`) |
| Payment verification | order-room `txSubmitPayment`/`txVerifyPayment` (`Transactions.gs`); feature/campaign payments (`Featuring.gs`, `SellerCampaigns.gs`) |
| Delivery / drivers | `driver*`, `tx*Driver*` (`Deliveries.gs`, `DriverOnboarding.gs`, `DriverWallet.gs`) |
| Dashboards | `getSellerDashboard`, `getAdminOverview` (`Dashboards.gs`) |
| Customer comms / engagement | chat (`Chat.gs`), marketing (`Marketing.gs`, `MarketingEngine.gs`), CESN follow/like/notify (`Engagement.gs`, `EngagementEngine.gs`, `PriceWatch.gs`, `Push.gs`) |
| **POS Integration Hub** | `posPush`, `posHubStatus`, `createPosConnection`, `rotatePosSecret`, `listIntegrationEvents`, `resolveIntegrationEvent`, `listExternalSales` + outbox (`IntegrationHub.gs`, `IntegrationOutbox.gs`) |
| **POS till pairing** | `createPosTillCode`, `pairPosTill`, `listPosTills`, `removePosTill` (`PosPairing.gs`) |
| **Orders and chats waiting on a till** | `posWaiting` (signed), `posWaitingOwner` (owner session) (`PosOpenOrders.gs`): two numbers, every connected till |
| **POS shared stock** | `posStockSync` (signed), `posStockSyncOwner` (owner session) (`PosStockSync.gs`) |
| **POS brand sync** | `posBrandSync` (`StoreBrandSync.gs`) |
| Datastore | Google Sheet; tabs declared in `REQUIRED_TABS`/`CRITICAL_TABS` (`Code.gs`); integration tabs `InventoryConnections`, `IntegrationMappings`, `IntegrationEvents`, `ExternalSales`, `IntegrationOutbox`, `StockMovements`, `Variants`, `Owners`. |

**Global integration switch:** everything POS-side on the marketplace is gated
by `posHubEnabled()` — Script Property `POS_HUB = on`
(`IntegrationHub.gs:60`). It is **off by default** and is one global switch, not
per-store (`.handoff/20261226-0600-till-pairing-live.md`).

---

## 2. How the two systems talk

There are **two mutually-exclusive linking modes**, plus a one-time catalogue
seed, plus an account bridge. The mutual exclusion is enforced in the POS at
`mwakete-push.js:146` (`pushSyncedSales` returns early with `reason:"account-sync"`
when `accountSyncOn()` is true — i.e. when Connect/stock-link is on).

```
                         MWAKETE MARKETPLACE (mwakete.com, Apps Script /exec)
                         Google Sheet datastore · POS_HUB gate
                              ▲            ▲            ▲            ▲
      firebaseSignIn /        │            │            │            │
      ownerFromCustomer       │ posStockSync│ posPush    │ posBrandSync│ pairPosTill
      (account bridge)        │ (signed)    │ (signed)   │ (signed)    │ createPosTillCode
                              │ posStockSyncOwner (owner session)      │
   ┌──────────────────────────┴────────────┴────────────┴────────────┴─────────┐
   │                        MWAKETE POS  (mwakete-pos.web.app)                   │
   │  js/integrations/mwakete.js    → account bridge + legacy absolute sync     │
   │  js/stock-link.js (StockLink)  → delta stock sync (CONNECT mode, current)  │
   │  js/integrations/mwakete-push.js → one-way sale push (HUB mode)            │
   │        via POS google-apps-script/Code.gs pushToMwakete_ (holds HMAC secret)│
   │  js/integrations/catalogue-import.js → one-time catalogue sync-DOWN seed   │
   │  Firestore (/businesses or Phase A /stores) = POS's own cloud datastore    │
   └────────────────────────────────────────────────────────────────────────────┘
```

### Mode A — "Connect to Mwakete" (vendor signs into their own store)

Client: `js/integrations/mwakete.js` (`MwaketeIntegration`) + orchestration in
`mwakete-ui.js`; shared stock in `js/stock-link.js` (`StockLink`).

1. **Sign in with the POS's Firebase ID token.** `mwakete.js signIn()` →
   marketplace `firebaseSignIn` (`FirebaseAuth.gs:165`) → a **customer** session
   token. `firebaseSignIn` is customer-level only; it never signs a vendor into
   a store directly.
2. **Bridge customer → owner.** `ownerFromCustomer()` → marketplace
   `ownerFromCustomer` (`Auth.gs`) → an **owner** session, with a **2FA
   step-up** (`twoFactorRequired`/`verifyLoginCode`) when the store has two-step
   sign-in on or the account is a Mwakete admin (`mwakete.js:449-469`).
3. **Catalogue authority = marketplace.** The POS reads listings with
   `listOwnerProducts` and pulls name/price/category/photo down; it may
   `createProduct` (Publish) / `uploadProductPhoto` / repair, but the online
   store is the source of truth for catalogue fields (`mwakete.js:322-380`).
4. **Shared stock = delta round-trip.** `stock-link.js` sends only *changes*
   (`{id, variantId, delta}`) via `posStockSync` and receives all current
   counts back. Transport mirrors `posPush`: a signed envelope
   `{connectionId, timestamp, payload, signature}` (HMAC-SHA256) when using a
   paired-till link, or `posStockSyncOwner` with the owner token otherwise
   (`stock-link.js:266-321`).

### Mode B — "Integration Hub push" (one-way sale → stock)

Client: `js/integrations/mwakete-push.js` (`MwaketePush`). The POS frontend
**never holds the HMAC secret**: it POSTs the raw event to the POS's *own*
Apps Script backend (`{type:"mwakete_push", event}`), which signs it with the
per-business secret in Script Properties (`MWAKETE_SECRET`) and forwards it to
the marketplace `posPush` (POS `google-apps-script/Code.gs` `pushToMwakete_`,
lines 255-277). Marketplace side: `actionPosPush` (`IntegrationHub.gs:976`).
One-way: sales/refunds/stock counts flow POS → marketplace stock only. **Never
writes to Orders** (`IntegrationHub.gs:34-35`). Opt-in
(`mwaketeHubPush`), off while Mode A is on.

### Catalogue sync-DOWN (one-time seed)

`js/integrations/catalogue-import.js` (`CatalogueImport`). Reverse of Publish:
seeds an empty POS from existing marketplace listings fetched via Mode A's
`listOwnerProducts`. Matches by **SKU → barcode → variant id, never by name**;
idempotent; non-destructive (skip, never overwrite); items with no identifier
are reported as "need a code". Just-merged work per the brief.

### Till pairing (capability handshake)

`PosPairing.gs`: seller presses "Add a till" → `createPosTillCode` → an 8-char
code (32-symbol alphabet, cache-only hash, 10-min single-use). Typed on a till
→ `pairPosTill` → a per-till `connectionId` + `secret`. A till is an
`InventoryConnections` row of `Type = 'posTill'`, accepted **only** by stock +
brand sync (`posTillOrPush`), never by `posPush` — least privilege
(`PosPairing.gs:28`).

### Account identity bridge (the funnel)

Marketplace `FirebaseAuth.gs`: `firebaseVerify` (Phase 0 probe, issues no
session) and `firebaseSignIn` (Phase 1, customer-level sign-in). A POS Firebase
identity maps to a marketplace **customer**; the customer then bridges to the
vendor **owner** session for their own store. Email match alone never merges
accounts — the shopper proves the existing account with an emailed code
(`mwakete.js:429-445`; `resolveProviderSignIn` in `CustomerIdentities.gs`).

---

## 3. Feature-by-feature classification

Legend: **A** implemented & verified · **B** implemented, NOT verified (needs a
live/integration test) · **C** partial · **D** missing · **E** broken /
conflicting · **F** deprecated / redundant.

| # | Feature | Class | Evidence | Verifying test |
|---|---|---|---|---|
| 1 | HMAC-signed push transport (`posPush`) | **B** | `IntegrationHub.gs:976` `actionPosPush`; sign in POS `Code.gs:263`; HMAC `hubHmacHex`, constant-time `hubSafeEqual`, `hubSignedText` = `id.ts.payload` (`:105-121`) | Live POST from a configured per-business GAS with real `MWAKETE_SECRET`; confirm event applied + idempotent on resend. Unit-tested (`mwakete-push.test.js`) but not confirmed against the live `/exec`. |
| 2 | Replay / timestamp window | **B** | `HUB_TIMESTAMP_WINDOW_MS = 5min` (`:56,:996`); idempotency key `hubIdempotencyKey`/`hubFindEventByKey` (`:1025-1029`); echo detection `hubIsEcho` | Replay the same signed body twice live → expect `duplicate:true`; send a stale timestamp → `stale_timestamp`. |
| 3 | Shared stock delta sync (`posStockSync`) | **B** | `PosStockSync.gs:138` signed / `:130` owner; delta model, floor-0 "a sale is a fact"; idempotent `ReferenceId = till_<id>` (`:9,:70-88`) | `.handoff` reports **in-memory** two-till tests 20/20 (≈5 s propagation); "unverified: real till" (LIVE.md). Needs real till + live backend. |
| 4 | Exactly-once across tills / offline reconnect | **B** | `posStockSeen()` scans `StockMovements.ReferenceId` for `till_*`; repeat → `results='repeat'` (`PosStockSync.gs:48-91`); POS `stock-link.js` saves `mwaketeSend{id,delta}` before send, resends same id | Kill-the-answer test on a real device: resend after lost reply, assert count not double-applied. |
| 5 | Brand (name/logo) two-way sync | **B** | `StoreBrandSync.gs:96` `actionPosBrandSync`; last-writer-wins by `NameUpdatedAt`/`LogoUpdatedAt`; image sniff `sniffImageType` | `.handoff` notes `brandsync.e2e` **fails under load** (test race; till retries) — see #24 below. Needs live two-device tie-break test. |
| 6 | Till pairing (code→key, least privilege) | **B** | `PosPairing.gs` `createPosTillCode`/`pairPosTill`; `posTillOrPush` restricts till keys to stock+brand only | `.handoff/...till-pairing-live.md`: 23 pairing checks + 492 POS unit pass; "unverified: live site, real till". |
| 7 | Firebase → marketplace customer sign-in | **B** | `FirebaseAuth.gs:63` `verifyFirebaseIdToken` (aud/iss/exp + `accounts:lookup` + `localId==sub` + `emailVerified`), `:165` `firebaseSignIn` | Live sign-in with a real POS Firebase token after `FIREBASE_PROJECT_ID`/`FIREBASE_API_KEY` set; LIVE.md: "unverified: a finished Google sign-in". |
| 8 | Customer→owner bridge + 2FA step-up | **B** | `mwakete.js:449` `ownerFromCustomer`, `:465` `verifyLoginCode`; marketplace `ownerFromCustomer` (`Auth.gs`) | Live: connect a store with 2FA on; confirm the emailed code path returns an owner session. |
| 9 | Catalogue authority (marketplace owns name/price/category/photo) | **B** | `mwakete.js` `posImportRecord`/`catalogueDiffers`/`reconcileSync` (`:217-368`) | Live: edit a price online, confirm the POS pulls it down and keeps local cost price. |
| 10 | SKU/barcode matching (never by name) | **B** | `catalogue-import.js` `findMatch` SKU→barcode→variant (`:138-161`); hub `externalVariantId/sku/barcode` only (`mwakete-push.js:61-66`); till match `stock-link.js match()` | Live import with duplicate/blank codes; assert "need a code" + same-name hold. Pure logic unit-tested. |
| 11 | Catalogue sync-down seed (one-time) | **B** | `catalogue-import.js buildPlan` idempotent, non-destructive | Live "Import my Mwakete products" against a real connected store. |
| 12 | One-time catalogue import double-run safety | **B** | deterministic `recordIdFor`; `seen` de-dupe; `byLink` guard (`:179-292`) | Run import twice live; assert second run skips all. |
| 13 | Hub ↔ Connect mutual exclusion | **B** | `mwakete-push.js:146` guards on `accountSyncOn()` (localStorage `mwaketeAutoConnect`/`mwaketeStockLink`) | Live: with stock-link on, make a sale, assert no hub push (stock not double-decremented). |
| 14 | Hub never writes Orders | **A** | `IntegrationHub.gs:34-35` + no Orders write path in `hubProcessEvent` (sale/refund/stock only touch `applyStockDelta`/ledger) | Confirmed by code: no `getSheet('Orders')` write in the push path. |
| 15 | Sale all-or-nothing line mapping | **B** | `IntegrationHub.gs:31-33` + `hubProcessEvent` → `needs_mapping` queue (`HUB_ATTENTION`) | Live: push a sale with one unmatched line; assert no partial stock move, event parked for mapping. |
| 16 | Returns / refund-before-sale ordering | **B** | `hubReleasePendingRefunds` (`:1056`), `pending_parent` status | Live: push refund before its sale; assert it releases when the sale arrives. |
| 17 | Integration outbox (marketplace order → seller URL) | **C/B** | `IntegrationOutbox.gs` + `listIntegrationOutbox`/`retryIntegrationOutbox`/`sendIntegrationOutboxNow`; default rule `exportOrders:false` (`IntegrationHub.gs:129`) | Off by default; no POS consumer reads it (POS pulls catalogue, it is not pushed orders). Export target is a generic seller URL. Needs a configured endpoint to verify. |
| 18 | Secret handling (never in frontend) | **A** | Marketplace secrets in Script Properties `POSSECRET_<id>`, never returned/logged (`IntegrationHub.gs:36-37`); POS HMAC secret only in POS GAS Script Properties, never the browser (`mwakete-push.js:6-8`, POS `Code.gs:227-236`); `hubSafeText` scrubs hex/secret-like strings | Code-confirmed. (Residual: see §5 finding S4 on the Firebase API key — public by design.) |
| 19 | Phase A `/stores` multi-tenant model + rules | **B/C** | `firestore.rules` `/stores/{storeId}` block (`:759-830`), invite capability model, `isAdmin` central read | `FirestoreBackend` **default OFF** (`firestore.js:13`); rules published by owner but **"not verified"** (LIVE.md). Needs live onboarding. The emulator rules suite (`tests/rules/rules.test.js` + `tests/rules/stores.test.js`, 71 checks covering both `/businesses` and `/stores`) was run against these rules on 2026-12-30 and passed 71/71 — it confirms the rules behave as written, including that any store member may write stock/products (findings S1/S2 are by-design permissiveness, not rule bugs). |
| 20 | Legacy absolute-count stock sync (`mergeStock`/`reconcileSync` + `adjustStock`) | **F** | `mwakete.js:16` "the older way, used only until the marketplace has the `posStockSync` action"; superseded by `stock-link.js` delta path (latches `NEW="mwaketeStockShared"`, never reverts — `stock-link.js:191-192,345`) | Redundant with #3/#4. Retained as a fallback for tills talking to a pre-`posStockSync` backend. Candidate for retirement once all tills are on the delta path. |
| 21 | POS per-business Apps Script starter (`GoogleBackend`) | **F/E** | POS `google-apps-script/Code.gs:5-9`: "this template has NO verified sign-in … NOT production-ready"; `pos_sync` auth is a shared token / client `businessId` (`:27-28`) | **F** as a data backend (superseded by Firestore `FirebaseBackend`/`FirestoreBackend`); but it is **also** the signer for Mode B (`pushToMwakete_`), so the file is not wholly dead. Ledger gated off by `LEDGER_ENABLED`. Do not use its `pos_sync` path with real data. |
| 22 | Google Pay / card payment *verification* | **D** (by design) | POS marks non-cash as "recorded" not "paid" (`mwakete-push.js:36-38`); rules refuse `paymentVerified` unless cash (`firestore.rules:215`) | Intentional "money-honesty" rule, not a gap to fix. |
| 23 | Customer identity across systems | **C** | Firebase uid ↔ marketplace customer via `resolveProviderSignIn`; shopper identity (`CustomerId`) and vendor-owner identity (`OwnerId`) are separate; POS trade `customers` are a third, store-local identity never bridged | By design but worth a decision (see §6 D5). |
| 24 | Multi-till concurrency (marketplace side) | **A-ish/B** | `posStockRound` holds `LockService.getScriptLock()` + `SpreadsheetApp.flush()` before releasing (`PosStockSync.gs:110-128`); deltas additive | Marketplace serialisation is sound in code and in-memory 2-till tests; **real-device** concurrency unverified. |
| 25 | Multi-till concurrency (POS Firestore side) | **E (risk)** | Phase A `/stores/{s}/products` stock is a doc field; `allow update: if isStoreMember && updatedAt>=prev` (`firestore.rules:813-815`). Stock integrity relies on a **client-side Firestore transaction** (`firestore.js:19`), which rules cannot enforce | Two tills selling the same product concurrently can lose an update on the Firestore *copy*; the authoritative count is the per-till ledger + marketplace. See §4 and §5-S1. |
| 26 | Firestore rules divergence between the two models | **E (minor)** | `/businesses` gates catalogue writes by role (`canManageCatalogue`) and per-cashier record reads (`canReadRecord`); Phase A `/stores` lets **any** active member write products/stock and read all sales (`firestore.rules:808-829`) | Weaker authorization in the newer model. See §5-S2. |

**Tallies:** A = 2 · B = 15 · C = 3 · D = 2 · E = 3 · F = 3 (several cells are
dual-classified at a boundary, e.g. 17 C/B, 19 B/C, 21 F/E, 24 A/B; counted at
their primary letter). The dominant reality: **the integration is built and
unit/in-memory-tested, but almost nothing is verified against real devices and
a live backend** — exactly the Phase-One finding the owner should expect before
Phase Two.

---

## 4. Inventory-ownership analysis (Phase Two input — current reality only)

**Who owns the authoritative stock today?** It depends on mode:

- **Standalone POS (no link):** the POS owns stock entirely. Authoritative
  count = the device's IndexedDB + its Firestore copy
  (`/businesses/{uid}/products.stock` or `/stores/{s}/products.stock`), rebuilt
  from the append-only `stockMoves` ledger. The marketplace knows nothing.
- **Connected (Mode A / shared stock):** **the marketplace is authoritative for
  the count.** A till never sends a count — only deltas — and always takes the
  marketplace's returned numbers as the base (`PosStockSync.gs:109-128`;
  `stock-link.js settle()`). The marketplace `Variants.StockQty`/`ReservedQty`
  model is the single ledger; `applyStockDelta` + `StockMovements` is the one
  inventory model shared by online orders, external sales and tills
  (`IntegrationHub.gs:5-11`).
- **Hub push (Mode B):** the marketplace owns the online count; the POS owns its
  own; the push only *decrements* the marketplace when a till sale happens. No
  pull-back, so the two can drift (by design — one-way).
- **Catalogue (all connected modes):** the **marketplace** is authoritative for
  name/price/category/photo (`mwakete.js:14-16, 322-368`).

**Multi-till / simultaneous online + walk-in:**

- *Marketplace side is safe:* every stock mutation (`posStockSync`,
  `posStockSyncOwner`, `posPush`, online order) funnels through
  `applyStockDelta` under a script lock, and deltas add up. A walk-in sale and
  an online order cannot overwrite each other; a sale that would go below 0 is
  floored at 0 and flagged, never rejected ("a sale is a fact").
- *POS side has a real gap:* each till keeps its own stock and syncs. On the
  Firestore **copy**, product stock is last-writer-wins by `updatedAt`
  (`firestore.rules:813-815`); concurrent edits from two offline tills can lose
  one update on that copy. Integrity is meant to come from the per-till ledger
  reconverging through the marketplace, not from Firestore itself. This is the
  main inventory-ownership question for Phase Two.

**Offline reconnect / duplicate prevention:**

- Each change carries an id; the marketplace records `till_<id>` in
  `StockMovements` and treats a repeat as `repeat` (no re-apply)
  (`PosStockSync.gs:70-88`). The POS saves `mwaketeSend{id,delta}` before
  sending and resends the same id until answered (`stock-link.js:51-57`). So a
  lost answer is safe **end-to-end for the delta path**.
- The Hub path de-dupes by event idempotency key; a resend returns
  `duplicate:true` (`IntegrationHub.gs:1025-1029`).
- Firestore writes are idempotent by document id (rules accept an identical
  re-send only — `firestore.rules:644-647, 826-827`).

**Current gaps to note (not yet designed away):** (a) the Firestore
last-writer-wins stock copy under concurrent offline tills; (b) Mode B drift
(one-way, no reconciliation); (c) the legacy absolute-count path (#20) still
present alongside the delta path; (d) `POS_HUB` is a single global switch, so
the whole integration is on/off for every store at once.

**Options noted (NOT a recommendation — Phase Two):** keep the marketplace as
the single authority and make the POS Firestore copy a cache only; OR move stock
to a server-authoritative decrement (Cloud Function / marketplace transaction)
instead of client transactions; OR per-store hub enable. Deferred.

---

## 5. Security review notes (integration pathways)

Overall the signed pathways are carefully built: HMAC-SHA256 with a
constant-time compare, a 5-minute timestamp window, per-connection + global-bad
rate limits, idempotency/replay keys, least-privilege till keys, fail-closed
Firebase verification, and secrets kept server-side. Findings:

- **S1 — Firestore `/stores` stock integrity depends on a client transaction
  (medium).** `firestore.rules:808-817` lets any store member update
  `products.stock` with only a monotonic-`updatedAt` guard; atomic
  decrement-on-sale is a *client-side* Firestore transaction (`firestore.js:19`,
  stated intent). Rules cannot enforce that stock went down by exactly the
  quantity sold, so a buggy/hostile client or a concurrent offline till can set
  stock to any valid number. *Authoritative stock is recovered via the ledger +
  marketplace, so this is integrity-of-the-cache, not theft, but it is the
  weakest link.* Phase-Two candidate for a server-authoritative decrement.

- **S2 — Authorization is weaker in Phase A `/stores` than in `/businesses`
  (medium).** In `/businesses`, catalogue writes need `canManageCatalogue`
  (owner/manager/inventory) and cashiers read only their own records
  (`canReadRecord`). In `/stores`, **any** active member may write products and
  stock and **read all sales** (`firestore.rules:808-829`, `validStoreSale`
  only pins `cashierUid==auth.uid`). A cashier in the new model can change
  prices and read colleagues' sales. Flag before Phase A goes from default-off
  to on.

- **S3 — `pos_sync` in the POS per-business GAS has no real auth (high, but
  gated).** POS `google-apps-script/Code.gs:27-28` itself says it relies on a
  browser-supplied `businessId`/shared token and is "NOT production-ready"; the
  ledger is gated by `LEDGER_ENABLED`. Because the current POS data path is
  Firestore, this file's `pos_sync` should stay unused for real data; only its
  `pushToMwakete_` signer half (Mode B) should run. Recommend: document it as
  signer-only, or split the signer out, so no one points real stores at
  `pos_sync`.

- **S4 — Firebase web API key + App Check site key in `firebase-config.js`
  (informational / not a leak).** `apiKey`, `appId`, and
  `FIREBASE_APPCHECK_SITE_KEY` are **public client identifiers** by design
  (correctly commented). Residual advice (already in the file): restrict the API
  key to the app's domains in Google Cloud Console, and turn on App Check
  *enforcement* in the console once tested. Confirm both are actually set on the
  live project (not verifiable from code).

- **S5 — `POS_HUB` global switch (low).** One property enables the hub, pairing
  and sync for **every** store (`.handoff/...till-pairing-live.md`). No per-store
  kill-switch; a problem with one integration can only be mitigated by turning
  the feature off globally. (Individual connections can be `paused`/
  `disconnected` — `PosStockSync.gs:158`, `setPosConnectionState` — which
  partially mitigates.)

- **S6 — Marketplace cross-store isolation on the push paths (confirmed good).**
  `posPush`/`posStockSync`/`posBrandSync` resolve the owner from the
  *connection's* stored `OwnerId`, never from the request body, and a signature
  only ever reaches that one store (`IntegrationHub.gs:1010`,
  `PosStockSync.gs:164-166`, `StoreBrandSync.gs:130`). Unknown connection and
  bad signature are indistinguishable to the caller. No cross-business access
  found on these paths.

- **S7 — Firestore `/stores` admin read-all (by design, note it).**
  `isAdmin()` (`admin@mwakete.com` or an `admin` custom claim) can read **every**
  store (`firestore.rules:494-498, 761`). This is the intended central-ownership
  model; it means the admin account is a high-value target — its 2-step
  verification and session policy matter (already an owner task in `LIVE.md`).

- **S8 — `firebaseVerify`/`firebaseSignIn` fail-closed (confirmed good).**
  Without `FIREBASE_PROJECT_ID`/`FIREBASE_API_KEY` the endpoint refuses
  everything; `aud`/`iss`/`exp` are pinned and the signature is checked
  authoritatively by Google `accounts:lookup`; an unverified email can never
  match an existing account (`FirebaseAuth.gs:18-34, 63-121`). Rate-limited per
  email.

---

## 6. Decision points (owner's call — do NOT implement in Phase One)

| # | Question | Recommended | Alternatives & consequences |
|---|---|---|---|
| D1 | Who is the single authoritative stock owner when a store is connected? | **Marketplace is authoritative; POS Firestore stock becomes a cache rebuilt from the ledger.** Matches today's delta design and the one-ledger model. | (a) POS authoritative, marketplace mirrors — inverts today's design, big rework. (b) Server-authoritative decrement via a Cloud Function — strongest, but leaves the free Spark plan (cost: **ASK owner**). (c) Status quo (client transaction) — cheapest, keeps the S1 cache-integrity gap. |
| D2 | Retire the legacy absolute-count sync (#20) now, or keep the fallback? | **Keep until every live till is confirmed on the delta path, then remove.** `everSupported` already latches forward. | Remove now — simpler, but breaks any till still on a pre-`posStockSync` backend. Keep forever — ongoing dual-path complexity and test burden. |
| D3 | Make `POS_HUB` per-store instead of one global switch? | **Add a per-store enable; keep the global as a master off.** | Keep global only — simple, but no isolation (S5). Per-store only — more config surface for sellers. |
| D4 | Before Phase A `/stores` goes live, tighten its rules to match `/businesses` (roles, per-cashier reads)? | **Yes — add role gating for catalogue/price writes and restrict cashier sale reads (S2).** | Ship as-is — faster, but cashiers can change prices and read all sales. Redesign roles — larger scope. |
| D5 | Should a POS trade-customer identity ever bridge to a marketplace shopper identity? | **No for now — keep them separate (store-local vs marketplace).** | Bridge them — enables cross-channel history/loyalty but is a privacy + identity-merge project (consent, dedupe) and a CEO-level data decision — **ASK owner**. |
| D6 | Is the Integration Outbox (#17) a supported feature or dead weight? | **Decide: either wire a documented consumer/endpoint, or mark it experimental/off.** | Leave undocumented-on — risk of a half-feature; remove — loses the only marketplace→external export path. |

---

## 7. Bugs / conflicts found & outstanding work

### Bugs / conflicts

1. **`brandsync.e2e` flakes under load (test race, low).** The test's own check
   lands while the debounced sync is skipped; the till retries by itself
   (`.handoff/LIVE.md` gotchas). Harmless in production, but the e2e is
   non-deterministic — worth stabilising.
2. **Two overlapping stock pathways in Connect mode (conflict, medium).** The
   delta path (`stock-link.js` → `posStockSync`) and the legacy absolute path
   (`mwakete.js mergeStock`/`adjustStock`) both exist; `settle()` even reads the
   old `mwaketeStockPending` left by the legacy path (`stock-link.js:69-90`).
   Correct by construction today, but two code paths for one job (see D2).
3. **Phase A `/stores` rules weaker than `/businesses` (S2) — classify E.** Not a
   crash, but an authorization inconsistency that will bite when Phase A turns on.
4. **Firestore stock cache can lose a concurrent offline update (S1) — classify
   E (risk).** Authoritative count survives via the ledger/marketplace, but the
   Firestore copy can disagree until the next reconcile.

### Outstanding work (status from the `.handoff/` log, 27 Dec 2026)

- **End-to-end live verification is the big one.** `LIVE.md` lists as
  *unverified*: real order emails, a finished Google/Firebase sign-in, a real
  till + printer, the POS cloud account, and the owner-published
  `firestore.rules`. Nearly every row in §3 is **B** for this reason.
- **Owner actions pending:** publish/confirm `firestore.rules` live; confirm
  `FIREBASE_PROJECT_ID`/`FIREBASE_API_KEY` set on the marketplace;
  App Check enforcement; restrict the Firebase **web** key to app domains (the
  marketplace then needs its own key: "The key for servers" in
  `pos-marketplace-funnel.md`); admin
  account 2-step verification + session policy; weekly Sheet backup.
- **POS repo `mwakete-pos#2`** still open (admin role, per-product customer
  prices, compact till, phone home screen, extra categories) — unshipped POS
  work that touches the connected flows.
- **Deliverable 2 of this audit** (the beginner-friendly
  `MWAKETE-INTEGRATION-MASTER-GUIDE.md`) is included alongside this document.

---

*Generated by Claude Code (Phase One audit). No application code, schema,
config or deployment was changed. Draft PR for owner review — do not merge.*
