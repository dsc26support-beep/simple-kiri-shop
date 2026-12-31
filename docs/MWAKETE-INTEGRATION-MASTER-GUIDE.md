# Mwakete Marketplace × POS — plain-English master guide

> Companion to `docs/MWAKETE-INTEGRATION-AUDIT.md`. This explains, in plain
> words, **how the two Mwakete systems work together today** — what each button
> does, what syncs, and how to spot and fix a problem. It describes only what
> the code actually does now (2026-12-30). Anything not yet checked on real
> devices is marked **(not verified live)**, matching the audit.
>
> Two systems:
> - **Mwakete Marketplace** — the online shop at **mwakete.com** (sellers list
>   products, shoppers buy). Runs on Google Apps Script + a Google Sheet.
> - **Mwakete POS** — the shop-counter app at **mwakete-pos.web.app** (ring up
>   walk-in sales, print receipts, track stock). A phone/tablet app that works
>   offline.

---

## 1. The big picture

A shop can use the POS **on its own** (no internet needed to make a sale) or
**connected** to its mwakete.com store so the two stay in step. There are
**two ways to connect, and you use one or the other — never both at once:**

1. **Connect to Mwakete (full, two-way).** The vendor signs the POS into their
   own mwakete.com store. The online store owns the catalogue (names, prices,
   photos); **stock is shared** — a shop sale lowers the online count and an
   online order lowers the shop count. Best for a shop that wants one set of
   numbers everywhere.
2. **Send in-store sales (one-way).** The POS only *tells* mwakete.com when it
   makes a sale, so the online stock drops. It does not pull anything back.
   Simpler, for a shop that mostly wants its online stock to go down when it
   sells in person.

If "Connect to Mwakete" is on, the one-way push turns itself off automatically
so a sale is never counted twice.

---

## 2. Seller registration (getting an online store)

- A seller signs up on **mwakete.com** (seller sign-in → register a store:
  name, phone, island/village, store type). Store types are **Counter**,
  **Retail**, **Wholesale**.
- The POS can also create the store for them during "Connect to Mwakete"
  (it calls `registerOwner` behind the scenes) — see §4.
- A seller account is one login that works for both the shopper side and the
  store side; the POS "bridges" from the shopper login to the store login
  automatically.

---

## 3. Connecting the POS — one-time setup

### 3a. Sign in the POS to your Mwakete account

In the POS, choose **Connect to Mwakete** and sign in with the **same email as
your Mwakete store**. The POS uses its own Firebase sign-in and hands that to
mwakete.com, which recognises you and opens your store.

- If your email already has a Mwakete account made another way (Google, a
  password), Mwakete will **email you a code** to prove it is you before it
  links the two. Signing in on mwakete.com by itself does not make the link.
- If your store has **two-step sign-in** on (or you are a Mwakete admin),
  Mwakete emails a one-time code; type it in the POS to finish. **(not verified
  live)**

### 3b. Pair a till (no password to copy)

For each till (device):

1. On **mwakete.com**, press **Add a till**. You get a short **code** (good for
   10 minutes, one use).
2. On the **till**, type the code. The till gets its own private key — you never
   see or copy a secret.
3. Repeat for each device. You can have up to 30 tills; remove one any time and
   the rest keep working.

A till's key can **only** share stock and store name/logo. It can never post
sales to the hub or change orders — on purpose. The seller can let a till *see*
open orders (first name and phone): **POS & Integrations → the till → Show
online orders on this till**. It is off for every till until then.

### 3c. (Optional) Import your existing products into the POS

If you already list products on mwakete.com, use **Import my Mwakete products**
once to copy them into an empty POS. It matches by **SKU, then barcode, then
product id — never by name**, so it won't create duplicates. A product with no
SKU/barcode is reported as "needs a code" — add one online and import again.
Nothing you already typed in the POS is overwritten.

---

## 4. Everyday: products and prices

- **The online store is the boss for catalogue.** Product **name, price,
  category and photo** come from mwakete.com. Change them online and the POS
  picks them up when it next syncs.
- **Cost price stays on the till.** Your buy price and reorder level never leave
  the device and are never sent online.
- **Publish** in the POS creates a new online listing from a POS product (for
  something you sell in the shop but haven't listed online yet).

---

## 5. Everyday: stock (the shared count)

When **Share stock** (Connect mode) is on:

- Each till keeps its own working count and **tells mwakete.com only what
  changed** ("2 fewer"), then gets back the current numbers. Changes from
  several tills and from online orders **add up** — none wipes out another.
- A walk-in sale lowers the online stock; an online order lowers the shop stock.
- If a count would go below zero, it **stops at zero** and the sale still goes
  through — a real sale is a fact.
- Each variety of an online product becomes its **own POS product** (the POS
  holds one count per product).
- An online order shows on the till as **"held"**; the stock actually drops at
  **handover** (by design).

When **Send in-store sales** (one-way) is on instead:

- Only sales made **after** you switched it on are sent.
- Each sale is sent once; a retry after a dropped connection is safe (the hub
  ignores a duplicate).

---

## 6. Online orders → the POS

The POS sees online orders as **held** items (stock reserved, not yet removed).
When the seller **fulfils/hands over** the order, the stock is taken off. The
POS cannot mark an online order paid, shipped or cancelled through the sync — an
in-store sale never changes an online order. Only the seller cancels an order
(in the order room on mwakete.com).

---

## 7. Walk-in sale → online stock

A walk-in sale on the till lowers that product's **online** stock too (in either
connect mode). In Connect mode it's a shared delta; in one-way mode it's a
signed "sale" event. Either way the online listing's count drops so shoppers see
the right number.

---

## 8. Several tills at once

- **On mwakete.com the numbers are safe**: every change (walk-in sale, online
  order, another till) is applied one at a time under a lock and added up, so two
  tills can't overwrite each other. **(not verified on real tills live)**
- **On the POS's own cloud copy**, two tills editing the same product while
  *offline* can briefly disagree until they reconcile through mwakete.com. The
  trustworthy number is always the online store's.

---

## 9. Offline mode

The POS is **offline-first**: sales are saved on the device immediately and
queued. When the connection returns, the queue syncs by itself (with backoff so
many devices don't hit the server at once). A record is only marked "sent" once
the server confirms it. Nothing is lost if you close the app mid-sync.

---

## 10. Store name & logo

Change the store **name or logo** on mwakete.com *or* in the POS; the **most
recent change wins** and the other side catches up within a minute or two while
the POS is open and online.

---

## 11. Customers

Three separate kinds of "customer", not linked to each other today:

- **Shoppers** on mwakete.com (accounts, orders, chat).
- **Store owners / sellers** (the vendor account the POS bridges into).
- **Trade customers** inside the POS (credit limits, invoices) — these live only
  in that shop's POS and are never sent to mwakete.com.

---

## 12. Spotting and fixing sync problems

| Symptom | Likely cause | Fix |
|---|---|---|
| "mwakete.com needs its update before stock can be shared this way." | The live backend doesn't have the shared-stock action yet | Deploy the latest marketplace Apps Script (`POS_HUB=on`, `?action=getVersion`), then retry. |
| Stock looks wrong on one till | That till drifted | In the POS Sync Centre, **Reload catalogue**. Waiting sales are kept and still counted. |
| A product won't import | No SKU/barcode, or a POS product already has that name | Add a code on mwakete.com and import again; or give both products the same barcode to link them. |
| Sale not showing online | One-way push off, or not configured | Check **Send in-store sales** is on and the POS Google backend has `MWAKETE_URL`/`MWAKETE_CONN_ID`/`MWAKETE_SECRET`. |
| "Could not reach mwakete.com" | Offline or backend busy | Changes are kept and sent later; the till retries on its own. |
| "Sign-in failed - please try again" at Connect to Mwakete | mwakete.com checks the sign-in with a key that Google refuses from a server | `FIREBASE_API_KEY` must be the key for servers, not the POS web key: `pos-marketplace-funnel.md` |
| Nothing syncs at all | `POS_HUB` is off globally | Owner turns on the `POS_HUB` Script Property on the marketplace. |

**Recovery rules:** after restoring a backup, the **owner's** device should sync
first. Every till must be on a current app version (old versions send whole
counts instead of deltas). A removed till's key stops working immediately; its
past stock changes stay in the history.

---

## 13. What is NOT verified live yet

Per the audit and the `.handoff/` log, these work in code and in automated tests
but have **not** been confirmed on real devices against the live backend:
real order emails, a finished Google/Firebase sign-in, a real till + printer,
the POS cloud account, and the owner-published Firestore rules. Treat this guide
as "how it is built to work" until those live checks pass.

---

*Generated by Claude Code (Phase One, doc-only). Describes current behaviour; no
code changed. See `docs/MWAKETE-INTEGRATION-AUDIT.md` for the evidence and the
A–F classification.*
