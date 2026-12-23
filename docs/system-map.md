# Mwakete system map — how the pieces connect

A plain guide to how the **mwakete.com marketplace**, the **Mwakete POS app**, **shoppers**
and **vendors** fit together — and which links are live today versus planned.

This is the high-level "how it all connects" view. For the marketplace internals see
[`architecture.md`](architecture.md); for the POS and its backend touch-points see
[`mwakete-pos-architecture.md`](mwakete-pos-architecture.md),
[`pos-integration-architecture.md`](pos-integration-architecture.md) and
[`pos-marketplace-funnel.md`](pos-marketplace-funnel.md).

**Legend:** ✅ live in production today · 🟡 built but off, or still planned.

---

## The map

```mermaid
flowchart TB
    subgraph people[" "]
      direction LR
      S["🛒 Shoppers<br/>buy from vendors"]
      V["🏪 Vendors<br/>store owners"]
    end

    M["🌐 mwakete.com<br/>the online marketplace<br/><i>Apps Script + Google Sheet · GitHub Pages</i>"]
    P["📟 Mwakete POS<br/>in-store till · mwakete-pos.web.app<br/><i>Firebase · offline-first · Android app</i>"]
    A["🔑 You / admin<br/>Google Sheet · Firebase console"]

    S -->|browse · order ✅| M
    M -->|order email ✅| V
    V -->|manage store ✅| M
    S -->|buys in store ✅| P
    V -->|sells in person ✅| P
    M -->|"“Get the app” funnel ✅"| P
    P -.->|shared account 🟡| M
    A --- M
    A --- P
```

> If the diagram does not render, read it as: shoppers and vendors meet on **mwakete.com**
> (browse, order, manage a store); vendors also sell to shoppers in person through the
> **POS**; the marketplace points vendors to the POS (**live funnel**); and a **shared
> account** between the two apps is **planned**. You/admin own the data behind both.

---

## 1. The four players

| Player | What it is |
|---|---|
| **Shoppers** | People buying. Browse stores on mwakete.com and order from a vendor. Anonymous by default; an optional account (Google, Facebook, email code) saves their details. |
| **Vendors** | Store owners. Register a storefront on mwakete.com, list products, take orders and bookings — and use the POS to sell in person. |
| **mwakete.com** | The marketplace: public shopfront + vendor dashboards. Google Apps Script web app + one Google Sheet as the database; static frontend on GitHub Pages. No card payments on-site. |
| **Mwakete POS** | The till app for selling in the shop. Separate offline-first app on Firebase; installs as an Android app or opens in a browser at `mwakete-pos.web.app`. |

**The one thing to remember:** these are **two separate apps on two different platforms** —
the marketplace (Apps Script + Sheets) and the POS (Firebase). Everyday buying and selling
in each works on its own today. The links that join them are a marketing funnel (live) and a
shared account (being built).

---

## 2. How shoppers interact

### Buying on the marketplace ✅
1. **Browse** the home page, store directory or a category.
2. **Add to cart** — a separate cart per store, so several can be held at once.
3. **Check out** — name, phone, island/village, delivery method. Prices are recomputed
   server-side, never trusted from the browser.
4. **Pay off-site** — placing the order opens an email to the vendor with the order summary.
   No bank details sit on the site; payment is arranged directly.
5. **Vendor fulfils** — order moves Pending Payment → Paid → Fulfilled in the vendor dashboard.

**Rentals & services** skip the cart: the shopper sends a date-range booking request and the
vendor confirms or declines. Two people can both request the same dates; confirming one is
what locks it (enforced under a lock, server-side).

### Buying in the shop ✅
When a shopper is physically in a vendor's shop, the vendor rings the sale up on the
**Mwakete POS** — cash, EFTPOS, internet banking or MPaisa. Works fully offline and syncs when
signal returns. The shopper needs no account and no marketplace involvement.

---

## 3. How vendors interact

### Running a storefront ✅
Register once, get a dashboard: add and photograph products, set variants and prices, choose
delivery methods (truck, ship, air cargo, pick & pay), handle orders and bookings, and set the
store active / paused / closed. Each vendor only ever sees their own data.

### Selling in person with the POS ✅
Install the POS (Android app or browser) and sell over the counter — search or scan items,
take payment, hand over a receipt, track stock, run staff on PINs. Keeps working with no
internet and catches up later.

### Pushing POS sales into shared inventory 🟡 (wired, awaiting owner provisioning)
The marketplace backend has an **Integration Hub** (`IntegrationHub.gs`) that takes signed
sale/stock messages from a till and adjusts **one shared inventory ledger** — so an in-store
sale also lowers the online stock. The standalone POS is **now wired to it**: its Apps Script
backend signs each synced sale server-side (the HMAC secret stays in Script Properties) and
forwards it as `posPush`; the frontend enqueues the push on sync. It stays **off until the
owner provisions it** — marketplace `POS_HUB=on` + a connection, the three `MWAKETE_*`
properties on the POS backend, and the `mwaketeHubPush` setting (see the POS repo's
`docs/MWAKETE_HUB_PUSH_SETUP.md`). A physical sale is always treated as a fact: stock floors at
zero and flags an oversell rather than silently dropping it.

---

## 4. How the two apps connect

### The install funnel ✅
The marketplace's POS page (`free-pos.html`) is where vendors get the till: a
**“Download the Android app”** button pointing at the always-current signed APK
(`…/releases/latest/download/mwakete-pos.apk`), plus **“Open in your browser”** as the
fallback. This is the one direction fully live today.

### One shared account 🟡 (Phase 0 only)
The plan is a single sign-in across both apps, using **Firebase identity** as the shared key:
- The marketplace can already **verify a Firebase token** (Phase 0, shipped — `FirebaseAuth.gs`).
- Still to come: a vendor opening the POS and being signed in with their marketplace account;
  a POS user creating a marketplace store in one tap; and a **one-time catalogue copy**
  (products, prices, stock, barcodes, photos — not cost prices) on first crossing.
- There is **no live ongoing sync** between the two; v1 is a one-time copy, not a live mirror.

**Why two platforms at all:** the marketplace was built to need no server (Apps Script + a
Sheet) — cheap and simple, but it can't do real-time or true offline. The POS needs
offline-first and its own fast data, which is why it is on Firebase. The shared-account bridge
is the planned way to make them feel like one product without rebuilding either.

---

## 5. Where the data lives & who runs it

| Aspect | Reality |
|---|---|
| **Marketplace data** | One **Google Sheet** — every vendor, product, order and booking is a row. Fixes happen directly in Sheets; there is no in-app admin panel. |
| **POS data** | **Firebase (Firestore)** — each shop's catalogue, sales and stock, owned by `admin@mwakete.com`. Copies also live offline on each device until synced. |
| **Payments** | **Off the platform.** Marketplace orders are paid vendor-to-shopper directly; the POS records cash/EFTPOS/IB/MPaisa but moves no money itself. |
| **Privacy boundary** | **Vendor-isolated.** A vendor can't see another vendor's data; shopper contact details stay with the vendor they ordered from, not shared across stores. |

**Who the "admin" is:** there is no admin login. The admin role is simply whoever owns the
Google Sheet + Apps Script (marketplace) and the Firebase project (POS) — both under
`admin@mwakete.com`. Deploys and data fixes happen in Google's own tools, by hand.

---

_"Live" = working in production today. "Planned/off" = built behind a flag or still on the
roadmap. Keep this file in step with the architecture docs it links to above._
