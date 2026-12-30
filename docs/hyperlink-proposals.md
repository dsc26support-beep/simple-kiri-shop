# Hyperlink proposals — helper text / subtext that mentions another page

**Status: PROPOSAL LIST FOR APPROVAL — nothing has been linked yet.**

This document is the first pass of a two-pass job. The owner asked that every
helper-text / subtitle / Help / Guides / support sentence that **mentions another
page** get a hyperlink — on the clearest word, or at the end of the sentence.

This pass only **finds and lists** the candidates, with a proposed anchor word
and a verified target page, so the owner can approve (or trim) the list before
anything is edited. **No HTML/JS/CSS was changed and no link was added.** The
actual linking is a separate later pass.

## How to read this

Each row proposes one link:

- **Sentence** — the visible subtext, quoted (trimmed) verbatim.
- **Proposed anchor** — the exact word/phrase to turn into the link, or
  *“end of sentence”* where no single word fits.
- **Target** — the `href`, written relative to the file the sentence lives in
  (e.g. an `owner/` page links to a sibling as `settings.html` and to a root
  page as `../order-room.html`). Every target was checked to be a real file in
  this repo.
- **Confidence** — high (clear navigable page + obvious anchor), med (real page
  but the anchor or the intent is a little looser), low (worth a look, but the
  target is generic or needs a context parameter — the owner may prefer to skip).

## What was scanned & what was skipped

Scanned: all `*.html` on the three surfaces (customer root pages, `owner/`
seller + admin pages), the Help page (`help.html`) FAQ, and the Guide / help
pages (`owner/inventory-help.html`, `owner/sheets-addon-help.html`,
`owner/sms-app-install.html`). Classes swept: `helper-text`, `subtitle`,
`auth-note`, `form-helper`, `eyebrow`, `*-note`, plus Help/Guide prose
paragraphs.

Skipped (per the rules): sentences already inside an `<a>` link; mentions with
no concrete in-repo target (generic “your store”, “each store”, “this order”);
external destinations (Google Sheets, Google Play Store, WhatsApp/Messenger);
and matches that turned out to be HTML/JS **comments** (several “the store page”
hits live only in code comments, not visible text) or unrelated wording (e.g.
“signed pages” = photos of a paper agreement, not a website page).

---

## 1. Customer-facing

### `help.html` — Help FAQ answers
The FAQ answers are long; the locator is the question, and the quote is the
clause that carries the page mention.

| File | Sentence (trimmed) | Proposed anchor | Target (href) | Confidence |
|---|---|---|---|---|
| help.html | *(Q: “How do I find something?”)* “Type what you need in the search box on the home page…” | `home page` | `index.html` | high |
| help.html | *(Q: “How do I find something?”)* “You can also browse by Categories…” | `Categories` | `categories.html` | high |
| help.html | *(Q: “How do I find something?”)* “…or open Stores to see every shop.” | `Stores` | `stores.html` | high |
| help.html | *(Q: “How do I become a Mwakete driver?”)* “Open My Account and tap Drive with Mwakete…” | `My Account` | `customer-dashboard.html` | high |
| help.html | *(Q: “What does the POS do with my data?”)* “The Privacy Policy has the full details.” | `Privacy Policy` | `privacy.html` | high |
| help.html | *(Q: “How is my information handled?”)* “The Privacy Policy explains everything…” | `Privacy Policy` | `privacy.html` | high |
| help.html | *(Q: “How do I sell on Mwakete?”)* “…it appears in your store dashboard.” | `store dashboard` | `owner/dashboard.html` | med |
| help.html | *(Q: “Can I manage many products?”)* “…and Stock lets you track stock…” | `Stock` | `owner/inventory.html` | med |
| help.html | *(Q: “Can Mwakete connect with my existing stock records?”)* “Under Stock, Import & Sync can read a CSV file…” | `Stock` | `owner/inventory.html` | med |
| help.html | *(Q: “How do I control store notifications?”)* “Open your account page.” | `account page` | `customer-dashboard.html` | med |
| help.html | *(Q: “How do I contact a seller?”)* “Open the store or product page and use the chat button…” | `product page` | `product.html` | low (generic route — needs a product) |
| help.html | *(Q: “What do Follow and Like do?”)* “On a store page you can tap Follow or Like…” | `store page` | `store.html` | low (generic route — needs a store) |

### Other customer pages

| File | Sentence (trimmed) | Proposed anchor | Target (href) | Confidence |
|---|---|---|---|---|
| checkout.html | “Create an account and this order shows up in My Account, along with every order after it.” | `My Account` | `customer-dashboard.html` | med |
| customer-dashboard.html | “…Open an order’s room to send payment details, confirm receipt or report a problem.” | `order’s room` | `order-room.html` | med |
| customer-dashboard.html | “Filled in for you at checkout - sellers and drivers need it for delivery.” | `checkout` | `checkout.html` | med |
| customer-tips.html | “Stores and products, hand-picked for you.” | `Stores` | `stores.html` | low (page subtitle; generic) |

---

## 2. Seller / owner-facing

| File | Sentence (trimmed) | Proposed anchor | Target (href) | Confidence |
|---|---|---|---|---|
| owner/login.html | “Your Mwakete account email - orders are emailed here. You can change it in Settings once the store is open.” | `Settings` | `settings.html` | high |
| owner/sms.html | “…To undo one, change their consent on the Contacts page.” | `Contacts page` | `contacts.html` | high |
| owner/inventory-help.html | “Stores registered as a Wholesaler or Distributor can add locations on the Stock page (Locations)…” | `Stock page` | `inventory.html` | high |
| owner/feature.html | “Shown in Tips and at the top of Featured. 5c per product per day.” | `Tips` | `../customer-tips.html` | med |
| owner/settings.html | “…Give those to a buyer in the order room or a message.” | `order room` | `../order-room.html` | med |
| owner/sms-app-install.html | “Contacts & SMS switched on for your store (ask Mwakete if the SMS page says it is off).” | `SMS page` | `sms.html` | med |
| owner/forgot-password.html | “To reset that account’s password, use ‘Forgot password?’ on the sign-in page.” | `sign-in page` | `login.html` | med |
| owner/sheets-addon-help.html | “Make a key. On Mwakete.com, open SMS → Settings → Google Sheets add-on…” | `SMS` | `sms.html` | med |
| owner/sms.html | “They replied STOP or used the opt-out page.” | `opt-out page` | `../sms-stop.html` | low (ambiguous — could be `../unsubscribe.html`) |
| owner/settings.html | “Your store page shows them as We accept … - only the names, never your account numbers.” | `store page` | `../store.html` | low (generic route — needs the owner’s store) |
| owner/sheets-addon-help.html | “Work with your Mwakete contacts and SMS campaigns from inside a Google Sheet.” | `contacts` | `contacts.html` | low (descriptive intro) |
| owner/dashboard.html | “Your store at a glance.” | `store` | `../store.html` | low (generic route — needs the owner’s store) |

---

## 3. Admin

Admin (`owner/admin.html`) was scanned in full. Almost all of its subtext points
at **sections of the admin page itself** (“Check them here”, “wait here”), not at
separate pages, so those do not qualify. One borderline mention:

| File | Sentence (trimmed) | Proposed anchor | Target (href) | Confidence |
|---|---|---|---|---|
| owner/admin.html | “Problems reported in order rooms. A refund is recorded only when the seller sends it and the buyer confirms.” | `order rooms` | `../order-room.html` | low (admin opens a specific room by reference; a plain link lands on the generic route) |

---

## Count

**29 proposed links** across **14 files** and all three surfaces:

- Customer-facing: 16 (12 in the Help FAQ + 4 elsewhere) — 4 files
- Seller / owner-facing: 12 — 9 files
- Admin: 1 — 1 file

High confidence: 9 · Medium: 12 · Low: 8.

## Notes for the linking pass (later)

- “Generic route” rows (`store.html`, `product.html`) resolve to a real page but
  normally expect a `?store=…` / `?product=…` parameter. If the owner wants these
  linked, decide whether a bare link (lands on an empty/placeholder state) is
  acceptable, or skip them.
- `help.html` FAQ answers exist twice in the file — once as JSON-LD (for search
  engines) and once as the visible accordion. Any link added to the visible copy
  should be mirrored (as plain text or a matching URL) in the JSON-LD so the two
  stay consistent.
- A few sentences carry a second, weaker mention (e.g. the settings “payment
  options” line mentions both “store page” and “order room”). Only the primary
  anchor is proposed above; secondary ones are listed as their own low-confidence
  rows where useful.
