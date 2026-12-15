# Store name and logo sync with Mwakete POS

A shop that uses Mwakete POS can keep its store name and logo the same on
mwakete.com and in the POS. Change either one; the other follows within a
minute or two. The newest change wins.

## What is shared

Only the store name and the store logo. No sales, customers or staff.

## How it works

- New Apps Script action `posBrandSync` (`apps-script/StoreBrandSync.gs`).
- It uses the same signed connection as the POS Integration Hub: Connection ID
  plus Secret, HMAC-SHA256 over `connectionId.timestamp.payload`, 5-minute
  window, rate limited. The Secret is never sent.
- Two new Owners columns are added automatically: `NameUpdatedAt`,
  `LogoUpdatedAt` (milliseconds). Existing data is untouched.
- Name limit is 22 characters (same as the site). A longer POS name stays in
  the POS only and the POS shows a note.
- Logo: PNG, JPEG or WebP only (SVG refused). Replaces the Drive logo file and
  trashes the old one.

## Deploy (manual, owner)

1. Apps Script editor: copy the changed `.gs` files from `apps-script/`
   (`StoreBrandSync.gs` is new; `Code.gs`, `Products.gs`, `Images.gs` changed),
   or run the "Deploy Apps Script" workflow.
2. Deploy -> Manage deployments -> edit the existing web app -> New version.
3. Check `<web app URL>?action=getVersion` shows `brandsync1-2026-12-15`.
4. Script Properties: `POS_HUB` = `on` (if not already).

Deploy the backend before, or together with, the POS release. Until it is live
the POS shows a clear "could not sync" message and nothing else breaks.

## Seller setup

1. mwakete.com -> owner area -> POS & Integrations -> create a connection.
   Copy the Connection ID, the Secret (shown once) and the "Send events to"
   address.
2. POS -> Settings -> Business setup -> "Link to mwakete.com" -> paste the
   three values -> Link.

## Known limits

- First link: if both sides already have a logo, the store's logo wins.
- When the POS logo is newer it replaces the store logo with its 256 px
  version.
- The device clock must be within 5 minutes of real time.
- The Secret is kept on the device (IndexedDB), not in the backup file.
