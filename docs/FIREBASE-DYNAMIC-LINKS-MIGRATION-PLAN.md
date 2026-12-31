# Firebase Dynamic Links migration plan

**This file is the source of truth for this work.** Read it first in every session. Update it at the end of every approved phase.

| | |
|---|---|
| Objective | Be ready for the end of Firebase Dynamic Links without disturbing customers, sellers or business |
| Shutdown date | **11 January 2027** (Google's FAQ, see [Sources](#sources)) |
| Last updated | 31 December 2026 |
| Audited version | `52c7a95a5854c86611cd79f1e8e9be627305c406` (main, 812 tracked files) |
| Current phase | Phase 1: **COMPLETE – AWAITING OWNER REVIEW** |

## Roadmap

| Phase | What | Status |
|---|---|---|
| 1 | Mwakete marketplace audit | **COMPLETE – AWAITING OWNER REVIEW** |
| 2 | Mwakete POS audit | NOT STARTED |
| 3 | Shared Firebase and Google Apps Script backend audit | NOT STARTED |
| 4 | Consolidated replacement architecture and migration design | NOT STARTED |
| 5 | Isolated staging implementation and comprehensive testing | NOT STARTED |
| 6 | Controlled production migration and post-migration verification | NOT STARTED |

**Approval:** Phase 1 is not approved yet. No phase starts without the owner's explicit words.

## Safety rules (all phases until the owner says otherwise)

- No production code change, deployment, or change to Firebase, Google Apps Script, Cloudflare, DNS or routing.
- No change to accounts, sign-in, inventory, orders, payments or customer records. No link is deleted.
- No package upgrades or installations, and no new paid provider without a stated need and the owner's approval.
- Phases 1 to 3 may change this file only.

---

# Phase 1: Mwakete marketplace

Marks used below: **[V]** verified in the code or by a test, **[A]** assumption, **[?]** cannot be seen from the repository.

## 1. Executive summary

1. **The marketplace does not use Firebase Dynamic Links. [V]** There is no SDK, no `page.link` address, no `dynamicLinkDomain`, no call to the short-link API, and none was ever in the repository's git history.
2. **Every link it sends or shows is an ordinary `https://mwakete.com/...` address. [V]** Its own code makes them, and its own pages open them.
3. **Email sign-in, email confirmation and password reset do not use Firebase at all. [V]** Google Apps Script makes and checks these links.
4. **Nothing in the marketplace has to be replaced, and no marketplace feature is known to be at risk on 11 January 2027. [V for the code]**
5. **The remaining risk is outside this repository:** the POS signs people in with Firebase Authentication, and Firebase sends its emails. That is Phase 2, and should be checked **before 11 January 2027**.
6. The audit found two ordinary link faults that have nothing to do with Dynamic Links ([section 7](#7-security-and-risks)): price alerts open "Product not found", and a seller can point a notification at another website.

## 2. Dependency inventory

Searched without regard to capitals in all tracked text files: `dynamic link(s)`, `dynamicLink`, `dynamicLinkDomain`, `linkDomain`, `page.link`, `shortDynamicLink`, `buildShortLink`, `getDynamicLink`, `firebasedynamiclinks`, `goo.gl`, `app.goo.gl`. The main terms were also searched in the whole git history.

| Looked for | Found |
|---|---|
| Dynamic Links SDK, API or domain | **0** [V] |
| Firebase email actions (`ActionCodeSettings`, `sendSignInLinkToEmail`, `sendOobCode`, `oobCode`, `continueUrl`, ...) | **0** [V] |
| Other deep-link or attribution services (Branch, AppsFlyer, Adjust, bit.ly, install referrer) | **0** [V] |
| `page.link` or `goo.gl` in the live public data (2 stores: products, store information, adverts) | **0** [V] |

### What Firebase is used for

| Use | Where | Dynamic Links? | State |
|---|---|---|---|
| Checking the POS's sign-in token | `apps-script/FirebaseAuth.gs:42`, `:65` | No, it calls `accounts:lookup` | In use |
| Push notifications (Cloud Messaging) | `apps-script/Push.gs`, `assets/js/push-register.js:35-45`, `firebase-messaging-sw.js` | No, links are `SITE_BASE_URL` + page | Off: `PUSH_CONFIG: null`, `assets/js/config.js:39` |
| Address of the POS | `assets/js/config.js:14` and the redirect pages in section 9 | No, plain Firebase Hosting | In use |

## 3. Links the marketplace makes

| Link | Made in | Address |
|---|---|---|
| Sign-in, sign-up, confirm email, reset password | `apps-script/Customers.gs:144` `customerLinkUrl` | `/customer-login.html?<purpose>=<token>` |
| Order (buyer) | `apps-script/Orders.gs:162` `buyerOrderLink` | `/order-room.html?order=...&as=buyer`, or `/customer-dashboard.html` |
| Order (seller), driver, booking and admin mails | `Transactions.gs:641`, `Deliveries.gs`, `Bookings.gs:87`, `:105`, and others | Pages under `/owner/`, `/driver.html`, `/customer-dashboard.html` |
| Invoice and receipt | `apps-script/Invoices.gs:315` `invLink` | `/invoice.html?d=<40 characters>` |
| QR code on invoice and receipt | `assets/js/invoice-view.js:72` | The same invoice address |
| Store sharing | `assets/js/store.js:469-471` | `/store.html?store=<slug>` |
| Marketing emails | `apps-script/MarketingEngine.gs:280` `marketingLink` | Store or product page + `mc=` and `me=` |
| Unsubscribe, stop SMS | `MarketingEngine.gs:307`, `:331`; `sms-stop.html` | `/unsubscribe.html?t=...`, `/sms-stop.html?store=...` |
| Notifications | `Engagement.gs:112`, `PriceWatch.gs:78`, `:93`, `:108`, `Push.gs:102` | Store or product page |

The backend adds the site's address from the Script Property `SITE_BASE_URL` (`apps-script/Utils.gs:210`). Its live value is **[?]**.

## 4. Confirmed and potential dependencies

| | |
|---|---|
| **Confirmed** | None |
| **Potential, inside the marketplace** | A seller or admin may have typed a `page.link` address into data that is not public (messages, private notes, campaign drafts). None is in the public data. [?] |
| **Potential, outside the marketplace** | Firebase Authentication emails of the POS (Phase 2). Dynamic Links made by hand in a Firebase console (Phase 3). [?] |

## 5. Customer and seller journeys

| Journey | How it works now | Affected by the shutdown? |
|---|---|---|
| Registration and login | Own email code and link, password, Google sign-in | **No** [V] |
| Email verification | Own link, `customerLinkUrl` | **No** [V] |
| Password recovery | Own link, `customerLinkUrl` | **No** [V] |
| Seller registration | `/owner/login.html?tab=register`. There are no seller invitations | **No** [V] |
| Product sharing | No share button; people copy the product page's address | **No** [V] |
| Store sharing | The phone's own share window, or copying the address | **No** [V] |
| Order tracking | Order page, only after signing in | **No** [V] |
| Product sharing in Mwakete Chat | This feature does not exist; people paste an address | **No** [V] |
| QR codes | Only on invoices and receipts | **No** [V] |
| Browser to app | The marketplace has no Android or iPhone app of its own; it installs as a web app | **No** [V] |
| Android install and first launch | The POS shell (`pos-twa/`) uses normal Android App Links to `mwakete-pos.web.app`. The SMS app has no link handling | **No** [V] |
| Marketing, referral, campaigns | Own click counting with `mc` and `me` (`assets/js/helpers.js:1195`). There are no referral links | **No** [V] |

**What could be lost:** nothing. The marketplace never had deferred deep links (remembering a link through an app install), install attribution or Dynamic Links statistics. [V]

## 6. Infrastructure

| Part | Finding |
|---|---|
| Website | GitHub Pages, `CNAME` = `mwakete.com` [V] |
| Backend | Google Apps Script web app, called by the pages [V] |
| Firebase Hosting | Only the POS, `mwakete-pos.web.app`; no `firebase.json` in this repository [V] |
| Cloudflare | Not in front of `mwakete.com` according to `docs/PERFORMANCE_DEPLOYMENT_GUIDE.md`. The Cloudflare account this session can read has no websites in it [V]. Another account may exist [?] |
| Android App Links | `pos-twa/app/src/main/AndroidManifest.xml:43`, host `mwakete-pos.web.app`. Its proof file is in the POS repository [V] |
| Apple Universal Links | None, and no iPhone app [V] |
| Redirect pages | `pos/index.html:17`, `owner/pos.html:16`, `owner/pos-app.html:17` lead to the POS [V] |

**Mwakete already has what replaces Dynamic Links:** its own HTTPS addresses on its own domain. A new provider, a Cloudflare Worker or a link shortener is not needed.

## 7. Security and risks

### Good, keep as it is

- **Open redirect:** `?next=` cannot lead to another site. 16 hostile addresses were tried against `customer-login.js:209` and `owner-login.js:5`; none got through. The backend checks it again (`Customers.gs:180`). [V]
- **Sign-in links:** random, stored only as a hash, valid 10 minutes (sign-in) or 30 minutes (others), and deleted on first use under a lock (`Customers.gs:112-262`). The page removes the token from the address bar and sends no referrer (`customer-login.html:14`, `:45`). [V]
- **Orders:** knowing an order's address is not enough; the server checks who is signed in (`Transactions.gs:288`). [V]
- **Marketing links** can only point to Mwakete's own pages (`Marketing.gs:258`). [V]
- **POS sign-in tokens** are checked for project, issuer, expiry and confirmed email, and refused when the setting is missing (`FirebaseAuth.gs`). [V from the code]

### Faults found (none is caused by Dynamic Links)

| # | Fault | Evidence | Weight |
|---|---|---|---|
| L1 | **Price alerts and back-in-stock notices open "Product not found".** They use `product.html?id=<product>`; the page needs `?store=<store>&product=<product>` | `PriceWatch.gs:78`, `:93`, `:108` against `product-page.js:12-13`. Opened in a browser: "Product not found." [V] | Medium: broken feature |
| L2 | **A seller can give a notification a link to any website.** It is stored unchecked and shown as a link to the store's followers in their Mwakete account | `SellerEngagement.gs:69`, `:86`, shown by `customer-dashboard.js:804-805`. `https://evil.test/login` was accepted on a test copy [V] | Medium: could be used for phishing |
| L3 | With such a link, a push notification would get a broken address (`https://mwakete.com/https://...`) | `Push.gs:102`, tested on a copy [V]. Push is off today | Low |
| L4 | An invoice opens for anyone who has its link or QR code, and shows the buyer's name and contact details | `Invoices.gs`, by design so that a paper copy can be checked. The 40-character code cannot be guessed [V] | Accepted; owner should know |
| L5 | `mwakete.com` cannot send protection headers against framing (GitHub Pages limit) | `docs/security-audit-2026-11.md` | Known, unchanged |

L1 and L2 only matter while store notifications are switched on (`CESN_ENABLED`). The live setting is **[?]**.

## 8. Replacement architecture

**Nothing needs replacing in the marketplace.** The table says what to keep.

| Need | Keep using | New infrastructure | Cost |
|---|---|---|---|
| Email sign-in, confirmation, reset | Own links, `/customer-login.html?...` | None | None |
| Store, product, order and invoice links, QR codes | `https://mwakete.com/...` | None | None |
| POS app on Android | Android App Links to the POS address | None | None |
| Marketplace app in a store, only if the owner ever wants one | Android App Links and Apple Universal Links on `mwakete.com`: two small files under `/.well-known/` | None: GitHub Pages already publishes that folder | None |

**Rules to keep links alive**

1. Never change the meaning of: `/store.html?store=`, `/product.html?store=&product=`, `/order-room.html?order=`, `/invoice.html?d=`, `/unsubscribe.html?t=`, `/sms-stop.html?store=`, `/customer-login.html`. If a page moves, leave a redirect that keeps the whole address.
2. **`/invoice.html?d=` must work forever:** its QR code is printed on paper.
3. Do not start using `page.link`, `dynamicLinkDomain` or any rented link domain.

## 9. Links people already have

| Saved or shared link | After 11 January 2027 |
|---|---|
| Store, product, order, invoice and unsubscribe links | Keep working, no action |
| Printed invoice QR codes | Keep working, no action |
| Old POS addresses (`/pos/`, `/owner/pos.html`, `/owner/pos-app.html`) | Redirects stay in place |
| Old price alerts (`product.html?id=...`) | Broken today already. A fix could also make old ones work (L1) |

## 10. Files that may change later

None for Dynamic Links. Only if the owner approves the separate faults:

| Fault | Files | Size |
|---|---|---|
| L1 | `apps-script/PriceWatch.gs`; `assets/js/product-page.js` to rescue old alerts | Small |
| L2, L3 | `apps-script/SellerEngagement.gs`, `assets/js/customer-dashboard.js`, `apps-script/Push.gs`. `headerAdLinkError` (`HeaderAds.gs:53`) and `safeUrl` (`helpers.js:449`) already do most of it | Small |

Recommended rule for L2: a notification may only open a page on Mwakete.

**Complexity of the Dynamic Links migration in the marketplace: none.** L1 to L3 are small and need a backend deploy.

## 11. Testing and rollback

- **On or after 11 January 2027:** run the read-only live check, then one sign-in link, one password reset, one store share, one invoice QR code and one order link in a test store.
- **Guard (recommended, Phase 5):** a small test that fails if `page.link`, `dynamicLinkDomain` or `firebasedynamiclinks` ever enters the repository.
- **Rollback:** nothing changes, so nothing needs undoing. L1 to L3 would be ordinary pull requests that can be reverted, plus a redeploy of the earlier backend version.

## 12. Open questions

| # | Question | Who | Phase |
|---|---|---|---|
| Q1 | Do the POS's Firebase sign-in emails (confirm email, reset password) depend on Dynamic Links? | Claude, from the POS code; the owner for the console | 2, **before 11 January** |
| Q2 | Does any Firebase project show Dynamic Links under its console menu? | Owner looks, with steps from Claude | 3 |
| Q3 | Is `SITE_BASE_URL` in the live Script Properties `https://mwakete.com`? | Owner | 3 |
| Q4 | Are store notifications switched on (`CESN_ENABLED`)? | Owner, admin page, Notifications | 3 |
| Q5 | Should L1 and L2 be fixed now, as separate work? | Owner's decision | - |
| Q6 | Is there a Cloudflare account with `mwakete.com` in it? | Owner | 3 |

## 13. What was not possible

- Google's FAQ page could not be opened from the audit machine. The date and the statements in the sources come from search results limited to Google's own site.
- Script Properties, the Google Sheet, the Firebase console and mail templates cannot be read from here.
- The live site was only looked at through its public data. Nobody signed in and nothing was sent.

## Sources

- Google, [Dynamic Links Deprecation FAQ](https://firebase.google.com/support/dynamic-links-faq): links work until 11 January 2027, then all links on `page.link` and on custom domains stop.
- Google, [Firebase status dashboard](https://status.firebase.google.com/): Firebase Authentication links that are served by Dynamic Links stop as well.
- Google, [Email link sign-in on Android](https://firebase.google.com/docs/auth/android/email-link-auth) and [JavaScript SDK release notes](https://firebase.google.com/support/release-notes/js): `dynamicLinkDomain` is replaced by `linkDomain` on Firebase Hosting (JavaScript SDK 11.3.0).
- Some Google pages still give the earlier date, 25 August 2025. The FAQ is newer and is used here.

---

# Phase 2: Mwakete POS (prepared, NOT STARTED)

Read-only audit of `dsc26support-beep/mwakete-pos`. Finish it before 11 January 2027.

1. Search the POS for the same terms as in section 2.
2. List every Firebase Authentication email (confirm email, reset password, sign-in link) and the exact call that sends it.
3. Check which Firebase SDK version is loaded, and whether `dynamicLinkDomain` or `linkDomain` is set.
4. Find out which address those emails open: a Firebase Hosting address is fine, `page.link` is not.
5. Check the Android shell, `/.well-known/assetlinks.json`, invitation and pairing codes, receipts and share links.
6. Give the owner exact steps to look for Dynamic Links in the Firebase console.
7. Update this file and stop for approval.

# Decisions

| Date | Decision | By |
|---|---|---|
| 31 Dec 2026 | Six phases, audit first, one approval per phase | Owner |

# Log

| Date | What |
|---|---|
| 31 Dec 2026 | No earlier plan existed; `docs/firebase-migration-roadmap.md` is about moving the backend and does not mention Dynamic Links. This file was created. Phase 1 done, awaiting review |
