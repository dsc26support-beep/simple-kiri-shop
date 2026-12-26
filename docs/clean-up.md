# Clean-up: erase every store and record

`apps-script/CleanUp.gs` (owner request, 26 Dec 2026). Editor only; nothing on the website can call it.

**It erases** all stores and seller accounts, products, stock, orders, bookings, invoices, payment proofs, customer
accounts, messages, reviews, campaigns, contacts, SMS, drivers, connections to tills, and the logs that name people.
**It keeps** the admin's account (`ADMIN_EMAILS`), the tabs `Categories`, `BadgeConfig`, `GeoPlaces` and `TxConfig`, all
headings, Script Properties, the site, the backend, and the POS app with its own records in Firebase. Tabs it does not
know are left alone and named in the preview.

## Steps (Apps Script editor, signed in as the account that owns the spreadsheet)

1. Choose `cleanUpStep1_Preview`, press **Run**. Open the spreadsheet, tab **CleanUp**, and read the list. Nothing is
   erased yet. If a store or an order is real, stop here.
2. Type the words it shows (for example `ERASE 5 STORES`) in the yellow cell. Choose `cleanUpStep2_Erase`, press **Run**.
   It copies the spreadsheet, checks the copy, then erases. If it stops at the time limit, run it again.
3. Look at mwakete.com. Create a Mwakete account again with the admin email, then open the seller portal: the admin
   store opens after the emailed code. (With the first version of the tool, `cleanup1`, empty the `CustomerId` cell of
   the ADMIN row in the Owners tab first.)
4. Later, when sure: `cleanUpStep3_DeletePhotos` removes the photos and documents, using the list in the backup.

It refuses when nothing was previewed, the preview is older than a day, the words are not typed, something was added
since the preview, the backup is not complete, or no admin account is set.

## Undo

- After step 2: spreadsheet, **File > Version history**, restore the version from before. Tills must be linked again.
- After step 3: Drive files are in the bin for 30 days. Photos on Cloudinary are gone.

## Erasing for good

The backup copy and the spreadsheet's version history still hold the records, with personal details. Delete the backup
when it is no longer needed. Version history cannot be emptied; Google drops it only with the file itself.
Sign-ins of people who used the POS login (Firebase Authentication) are not part of this.
