# One stock count for the store and every till

The online store and all linked Mwakete POS tills share one stock count.

## How it works

- A till sends what changed ("2 fewer Red shirts"), never a count. The store
  applies it under the script lock and answers with every current count. Sales
  on several tills and online orders add up.
- Each change has its own id, written to `StockMovements.ReferenceId` as
  `till_<id>`. The same change sent twice is counted once.
- A till sends about a second after a sale, and asks every 5 seconds while in
  use (15 when idle). Offline sales wait on the till.
- Stock never goes below 0. Two tills can still both sell the last unit in the
  same few seconds; the count then stops at 0.
- An online order lowers the count when it is marked Fulfilled. Before that its
  units show on the tills as held.
- A variety with no stock number online is not counted, and is left alone.

Code: `apps-script/PosStockSync.gs` (`posStockSync` signed, `posStockSyncOwner`
with the owner session) and `js/stock-link.js` in the POS repo. No new sheet
tabs or columns.

## Link a till (any store, no setup by Mwakete)

1. Check the online stock numbers: products found by barcode or SKU take the
   online count.
2. mwakete.com > POS & Integrations > **Add a till**. A code shows for 10
   minutes.
3. On the till, open the POS > Setup (Business setup on a computer) > Mwakete store.
   Type the code and a name for the till, then **Link this till**.
4. **Add my online products to this till** copies the rest.

Or, on a till where the store owner is connected with "Connect to Mwakete",
press **Keep this till linked**. No code is needed, and the till stays linked
after the owner signs out.

Update every till first. A till on an older POS version still sends whole
counts and can overwrite the others.

**Lost or sold a till?** POS & Integrations > the till > Remove. It stops at
once; the other tills are not affected.

## How linking is kept safe

- The code works once, for 10 minutes, and only its hash is held. Guesses are
  limited.
- It is swapped for a key that belongs to that till. Nobody sees the key, and
  the till's browser will sign with it but not hand it out.
- The key works for stock, store name and logo only, for that one store. It
  cannot send sales or refunds.
- It sees the store's open orders only if the seller switches on **Show online
  orders on this till** (off at first): order number, date, items, pick-up or
  delivery, paid or not, the buyer's first name and phone. Nothing else, and it
  cannot change an order. Code: `apps-script/PosOpenOrders.gs`.
- The stock history names the till that made each change.
- Do not type a code on a till that is not yours: that would link it.

Tills linked with a Connection ID and Secret keep working. To move one to its
own key, unlink it and link it again with a code.

Code: `apps-script/PosPairing.gs`. Needs `POS_HUB` = `on` (one switch for the
whole marketplace, not per store).

## Deploy (owner)

GitHub > Actions > Deploy Apps Script, mode `check`, then `deploy`.
`?action=getVersion` must show `orders1-2026-12-31`.

## The category of a product from a till (1 January 2027)

A till knows no subcategories. `CategoryAsk.gs` adds one when the name is clear, and puts a product under the right category when its name clearly does not fit the one that came with it (the listing checks would refuse it there). The stock round carries the question to the tills (`categoryAsk` on an item) and their answers back (`answers`: `change` or `keep`). "Keep mine" is asked again after 1 day, 3 days and 1 week, then never; online the corrected category stays. Imports get a subcategory too, never another category. Products that were online before got one once (`fillSubcategoriesOnce`, in `Audit_Log` as `SUBCATEGORY_FILLED`). Test: `tests/test-till-category.js`.

## The seller's own pages (1 January 2027)

A page holds a copy of the stock too, so the same rule holds: it sends a change, never its old number. The product form sends the stock it was opened with (`stockWas`) beside the one in the box: equal means not touched, and the stock of that moment stays; another number means the same step up or down from the stock of that moment (`rebaseFormStock` in `Inventory.gs`). "I counted it" on the Stock page sends the number it showed (`countWas`); when that is no longer the stock, nothing is saved and the seller checks the count. Test: `tests/verify-seller-faults.js`.

## A code for every new product (1 January 2027)

Every new product and variety has a code in `SKU`: its barcode, or an internal SKU (`MW-` and five characters). The seller's form asks: scan, type, or "No barcode". Whoever else sends a new one without a code (an older till, an import, a rental) gets one from the server (`prepareCodes` in `Inventory.gs`). Products from before keep what they have. An internal SKU is never emptied by a page or till that does not know it; a real barcode may take its place. The seller's form refuses a barcode that another product of the store has; tills are not refused, they check it themselves. Only the server makes a code for an online product, so that two tills never make two. Shoppers do not see internal SKUs. Test: `tests/verify-product-codes.js`.
