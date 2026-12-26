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

## Deploy (owner)

1. GitHub > Actions > Deploy Apps Script > Run workflow, mode `check`, then
   again with mode `deploy`.
2. `?action=getVersion` must show `posstock1-2026-12-26`.

The POS works before this step too: it keeps the earlier sync until the store
has the update.

## Set up a till

1. mwakete.com > POS & Integrations: create a connection (or use the one you
   have). Script Property `POS_HUB` must be `on`.
2. On each till: Setup > Business setup > Keep in step with mwakete.com, paste
   the Connection ID and Secret, link, then tick **Share stock**.
3. Check the online stock numbers first: products found by barcode take the
   online count.
4. **Add my online products to this till** copies the rest.

Update every till before you start. A till on an older POS version still sends
whole counts and can overwrite the others.
