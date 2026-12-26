# Connect your POS to Mwakete

A store-owner guide to linking the Mwakete point-of-sale app
(mwakete-pos.web.app) to your **mwakete.com** online store, so that selling an
item in the shop also takes it off your online stock — one stock count, whether
a sale happens in person or online.

> One-time setup, about 15 minutes. You need admin access to your Mwakete store.

A shareable, styled version of this guide is also available as a page; this file
is the copy that lives with the code.

> **There is an easier way now.** To share one stock count between your store
> and your Mwakete POS tills, link each till with a one-time code: see
> [`pos-shared-stock.md`](pos-shared-stock.md). The steps below are the older
> way, which also sends each sale. Do not use both on the same till.

## What the connection does

This feature is called the **Integration Hub push** (or just "hub push"). When a
shop sale finishes and syncs, your POS sends it up to Mwakete, which lowers the
matching item's online stock automatically.

```
In the shop                         On mwakete.com
You ring up a sale    ───────────▶  The matching item's online
on the POS counter.                 stock drops on its own.
```

It is **one-directional**: shop sale → online stock down. It stays **off** until
you finish the steps below, and you can switch it off any time. Nothing changes
your stock until it is on.

## Before you start

- Your POS is already using its **Google backend** (Setup → the Google Apps
  Script URL is set). The push rides on that same backend.
- You can sign in to your **Mwakete store** as the owner at
  <https://mwakete.com/owner/integrations.html>.
- The items you sell carry a **SKU, barcode, or a linked Mwakete item** — that is
  how a shop sale is matched to the right online product.

> **If it's not switched on.** Open **POS & Integrations** on mwakete.com. If it
> says *"Not switched on yet,"* the hub isn't enabled for your store — contact
> Mwakete to turn it on, then come back here.

## The four steps

Do them in order. Steps 1–2 are once per business; Step 3 is once on each device
you sell from.

### 1. Create a connection — *on mwakete.com*

Go to **POS & Integrations** → press **Connect a system**. Give it a name
(e.g. "Main shop till") and press **Create connection**.

You'll be shown three things to copy. **The secret is shown only once** — copy it
somewhere safe straight away:

- **Connection ID** — starts with `conn_`
- **Secret** — a long key (keep it private)
- **Send events to** — a web address ending in `/exec`

### 2. Add the three keys — *in your POS Google backend*

Open your POS's own Google Apps Script project → **Project Settings → Script
Properties**, and add all three from Step 1:

| Property | Value |
| --- | --- |
| `MWAKETE_URL` | the "Send events to" address |
| `MWAKETE_CONN_ID` | the `conn_…` Connection ID |
| `MWAKETE_SECRET` | the Secret |

All three must be set. If any one is missing, nothing is sent (it fails safe).

### 3. Turn the push on — *in the POS app*

Open the POS → **Settings** → tick **"Send in-store sales to my Mwakete online
store"** → **Save settings**.

This setting lives on the device, so tick it on **each device** you ring sales up
on. Until it is ticked, the POS sends nothing even when Steps 1–2 are done.

### 4. Make a test sale — *check it works*

Ring up a small sale on an item that has a SKU or barcode, and let it sync. Then
open **POS & Integrations** on mwakete.com:

- The connection should turn from *"Waiting for first signal"* to **Connected**.
- The sale appears under the connection's activity.
- The matched item's **online stock drops**.

## How items are matched

Mwakete matches a shop sale to an online product by an exact **ID, SKU, or
barcode — never by name**. A line it can't match is held in **Items to match** on
the dashboard, and the sale it belongs to waits there without changing any stock.
Give your products a SKU or barcode on both sides and matching is automatic.

**How payments are reported:** cash is reported as **paid**; card and mobile-money
sales are **recorded** (Mwakete notes them but doesn't verify the payment itself).

## Keeping it safe

Your **secret key never leaves your Google backend**. The POS app in the browser
doesn't hold it — it sends the raw sale to your own backend, which signs it and
forwards it to Mwakete. Never paste the secret into a web page, a chat, or
anywhere customers could see it. If it's ever exposed, make a new one from the
dashboard.

## If something's not right

- **The dashboard says "Not switched on yet"** — the hub isn't enabled for your
  store. Contact Mwakete to switch it on, then start from Step 1.
- **I made a test sale but nothing shows up** — check, in order: the toggle in
  **Settings** is ticked on *this* device; all three `MWAKETE_*` properties are
  set in the Google backend; and the POS actually synced the sale (look at
  **Setup → sync history** for a push error).
- **The sale shows but stock didn't change** — the line probably couldn't be
  matched. Open **Items to match** on the dashboard; an item without a shared
  SKU, barcode, or linked variant is held there until you match it.
- **I want to turn it off** — untick **"Send in-store sales to my Mwakete online
  store"** in the POS Settings. No data is deleted, and you can turn it back on
  any time.

## Related

- [`docs/MWAKETE_HUB_PUSH_SETUP.md`](https://github.com/dsc26support-beep/mwakete-pos/blob/main/docs/MWAKETE_HUB_PUSH_SETUP.md)
  (in the POS repo) — the one-time provisioning steps, including the marketplace
  `POS_HUB` switch.
- [`docs/pos-integration-setup.md`](pos-integration-setup.md) — the technical
  event shapes and the signature format.
