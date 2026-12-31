# Firebase Dynamic Links migration plan

**This file is the source of truth for this work.** Read it first in every session. Update it at the end of every approved phase.

| | |
|---|---|
| Objective | Be ready for the end of Firebase Dynamic Links without disturbing customers, sellers or business |
| Shutdown date | **11 January 2027** (Google's FAQ, see [Sources](#sources)) |
| Last updated | 31 December 2026 |
| Audited version, marketplace | `52c7a95a5854c86611cd79f1e8e9be627305c406` (main, 812 tracked files) |
| Current phase | Phase 6: **IN PROGRESS**. The repairs are live; the owner's console checks and the check after 11 January 2027 are open |

## Roadmap

| Phase | What | Status |
|---|---|---|
| 1 | Mwakete marketplace audit | **APPROVED** (owner, 31 December 2026) |
| 2 | Mwakete POS audit | **APPROVED** (owner, 31 December 2026) |
| 3 | Shared Firebase and Google Apps Script backend audit | **APPROVED** (owner, 31 December 2026; owner's console checks still open, S7) |
| 4 | Consolidated replacement architecture and migration design | **APPROVED** (owner, 31 December 2026) |
| 5 | Isolated staging implementation and comprehensive testing | **APPROVED** (owner, 31 December 2026) |
| 6 | Controlled production migration and post-migration verification | **IN PROGRESS**: repairs live since 31 December 2026 |

**Approval:** Phases 1 to 5 are approved, and merging and deploying the repairs. No phase starts without the owner's explicit words.

## Safety rules (all phases until the owner says otherwise)

- No production code change, deployment, or change to Firebase, Google Apps Script, Cloudflare, DNS or routing.
- No change to accounts, sign-in, inventory, orders, payments or customer records. No link is deleted.
- No package upgrades or installations, and no new paid provider without a stated need and the owner's approval.
- Phases 1 to 4 may change this file only. Phase 5 may build repairs A to D on draft branches (owner, 31 December 2026); nothing is merged or deployed. Phase 6: the repairs were merged and deployed on the owner's words (31 December 2026).

---

# Phase 1: Mwakete marketplace

Marks used below: **[V]** verified in the code or by a test, **[A]** assumption, **[?]** cannot be seen from the repository.

## 1. Executive summary

1. **The marketplace does not use Firebase Dynamic Links. [V]** There is no SDK, no `page.link` address, no `dynamicLinkDomain`, no call to the short-link API, and none was ever in the repository's git history.
2. **Every link it sends or shows is an ordinary `https://mwakete.com/...` address. [V]** Its own code makes them, and its own pages open them.
3. **Email sign-in, email confirmation and password reset do not use Firebase at all. [V]** Google Apps Script makes and checks these links.
4. **Nothing in the marketplace has to be replaced, and no marketplace feature is known to be at risk on 11 January 2027. [V for the code]**
5. **The remaining risk is outside this repository:** the POS signs people in with Firebase Authentication, and Firebase sends its emails. Phase 2 checked this: the code is not affected, one console setting is still to be looked at.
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
| **Potential, outside the marketplace** | Firebase Authentication emails of the POS (checked in Phase 2: the code does not depend on it). Dynamic Links made by hand in a Firebase console (Phase 3). [?] |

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
| Q1 | Do the POS's Firebase sign-in emails (confirm email, reset password) depend on Dynamic Links? | Answered from the code: **no**. The owner looks at the console (P7) | 2, **before 11 January** |
| Q2 | Does any Firebase project show Dynamic Links under its console menu? | Owner looks, with steps from Claude | 3 |
| Q3 | Is `SITE_BASE_URL` in the live Script Properties `https://mwakete.com`? | Owner | 3 |
| Q4 | Are store notifications switched on (`CESN_ENABLED`)? | Owner, admin page, Notifications | 3 |
| Q5 | Should L1 and L2 be fixed now, as separate work? | Owner's decision | - |
| Q6 | Is there a Cloudflare account with `mwakete.com` in it? | Owner | 3 |
| Q7 | Should the empty Android proof file (P-1) be fixed now, as separate work? | Owner's decision | - |
| Q8 | Is the POS app in Google Play, also as a test version? | Owner | 3 |

Q2, Q3, Q4 and Q8 are repeated with exact steps in S7. No answers yet.

## 13. What was not possible

- Google's FAQ page could not be opened from the audit machine. The date and the statements in the sources come from search results limited to Google's own site.
- Script Properties, the Google Sheet, the Firebase console and mail templates cannot be read from here.
- The live site was only looked at through its public data. Nobody signed in and nothing was sent.

## Sources

- Google, [Dynamic Links Deprecation FAQ](https://firebase.google.com/support/dynamic-links-faq): links work until 11 January 2027, then all links on `page.link` and on custom domains stop.
- Google, [Firebase status dashboard](https://status.firebase.google.com/): Firebase Authentication links that are served by Dynamic Links stop as well.
- Google, [Email link sign-in on Android](https://firebase.google.com/docs/auth/android/email-link-auth) and [JavaScript SDK release notes](https://firebase.google.com/support/release-notes/js): `dynamicLinkDomain` is replaced by `linkDomain` on Firebase Hosting (JavaScript SDK 11.3.0).
- Google, [Custom domains for Dynamic Links](https://firebase.google.com/docs/dynamic-links/custom-domains): with `appAssociation: AUTO`, Hosting makes the app proof files itself.
- Google, [Custom email action handlers](https://firebase.google.com/docs/auth/custom-email-handler): the address in sign-in emails is set in the console's templates.
- Resend, [Open and click tracking](https://resend.com/docs/dashboard/domains/tracking): off by default; when on, it rewrites the links in emails.
- Some Google pages still give the earlier date, 25 August 2025. The FAQ is newer and is used here.

---

# Phase 2: Mwakete POS

Read-only audit of `dsc26support-beep/mwakete-pos`, main at `8b50186f10305432fa26c4097ad5fcd9220a37dc` (260 files). File names in this part are in that repository. Marks: **[V]** verified, **[A]** assumption, **[?]** cannot be seen from the code.

## P1. Executive summary

1. **The POS does not use Firebase Dynamic Links. [V]** Nothing in the code, in any branch, or in the git history.
2. **Its sign-in emails do not ask for Dynamic Links. [V]** The real POS code was run with the exact Firebase version it uses, and the requests to Google were read: they hold no Dynamic Links domain and no app link.
3. **One console setting should be looked at before 11 January 2027. [?]** The address inside those emails comes from a template in the Firebase console, which the code cannot show. The default address is a normal Firebase Hosting page and is not affected.
4. **One fault was found, next to this subject:** the live proof file for the Android app is empty, so Android cannot connect the app to the POS address (P-1 below). Sales, sign-in and sync are not touched by it.

## P2. Dependency inventory

| Looked for | Found |
|---|---|
| Dynamic Links SDK, `page.link`, `dynamicLinkDomain`, `linkDomain`, short-link API | **0**, in main, all other branches and the history [V] |
| Sign-in by email link (the Firebase feature that depended on Dynamic Links for mobile apps) | **0**, the POS uses email and password only [V] |
| Sign-in windows or redirects (Google, Facebook) through Firebase | **0** [V] |
| Branch, AppsFlyer, install referrer, campaign tracking | **0** [V] |

### Firebase emails

| Email | Call | What is sent to Google |
|---|---|---|
| Confirm email, at sign-up | `js/integrations/firebase.js:653` | `requestType: VERIFY_EMAIL` and the sign-in token, nothing else [V] |
| Confirm email, sent again | `js/integrations/firebase.js:708` | The same [V] |
| Reset password | `js/integrations/firebase.js:682` | `requestType: PASSWORD_RESET`, the email address and `clientType: CLIENT_TYPE_WEB` [V] |

- Firebase JavaScript SDK **11.10.0** (`js/integrations/firebase.js:18`). It already knows the new `linkDomain`, so no upgrade is needed for this migration.
- Default address in the emails: `https://mwakete-pos.firebaseapp.com/__/auth/action`. [A] That address could not be opened from the audit machine. The same page answers on `https://mwakete-pos.web.app/__/auth/action`. [V]

## P3. Confirmed and potential dependencies

| | |
|---|---|
| **Confirmed** | None |
| **Potential** | The email template in the Firebase console could have been changed to another address [?]. Unlikely: nothing in the code or documents mentions it |
| **Related, not a dependency** | The Android proof file is made automatically by Firebase Hosting, a function that belongs to Dynamic Links (P-1) |

## P4. Journeys

| Journey | How it works | Affected? |
|---|---|---|
| Owner and staff sign-up, sign-in | Email and password | **No** [V] |
| Confirm email, reset password | Firebase email, Firebase Hosting page | **No** by the code [V]; confirm the template [?] |
| Staff joining a business | A code that is typed or pasted, no link (`js/integrations/firebase.js:591`) | **No** [V] |
| Connecting a till to mwakete.com | A code, no link | **No** [V] |
| Stores pilot invitations | A code (`js/integrations/firestore.js:300`), off by default | **No** [V] |
| Receipts by email, SMS, WhatsApp | Text only; opens the owner's own app (`js/delivery.js:95-119`). No receipt link and no QR code | **No** [V] |
| Sharing a receipt as picture or PDF | The phone's share window (`js/delivery-ui.js:119`) | **No** [V] |
| Sharing the POS itself | Copies `https://mwakete-pos.web.app` (`js/pwa-ui.js:6`) | **No** [V] |
| Installing the POS | Normal web app install from the browser | **No** [V] |
| Android app from Google Play | Android App Links, not Dynamic Links | **No**, but see P-1 [V] |
| Links to mwakete.com | Fixed `https://mwakete.com/...` addresses | **No** [V] |

**What could be lost:** nothing. There is no deferred deep link, attribution or link statistics in the POS.

## P5. Faults and security

| # | Finding | Evidence | Weight |
|---|---|---|---|
| P-1 | **The live Android proof file is empty.** `https://mwakete-pos.web.app/.well-known/assetlinks.json` answers `[]`. The right content is in the repository and is served at `/assetlinks.json` | Read live on 31 Dec 2026 [V]. `firebase.json:36` sends the address to the right file, but Firebase Hosting makes its own version first (setting `appAssociation`, default `AUTO`). Google's documents describe this; a preview would prove it is the cause [A] | Medium **if** the Play app is in use: Android then shows the browser bar and does not open POS links in the app. No effect on the web POS |
| P-2 | The fingerprint in `assetlinks.json` must be the one from Play App Signing, not the upload key | Only visible in the Play Console [?] | Check together with P-1 |
| P-3 | `mwakete-pos.firebaseapp.com` must stay allowed for the web key (`docs/DEPLOYMENT.md:14`): the pages in the emails run there | [V] for the document, [A] for the effect | Keep as it is |

**Good, keep:**

- Email links are made and checked by Firebase; the POS never sees or stores the code in them. [V]
- The reset message does not say whether an account exists (`js/cloud-ui.js:286`). [V]
- Links that a shop owner adds must be `https` (`js/guides.js:722`), and leaving the app asks first. [V]
- The POS reads only one thing from its own address, the test switch `?emulator=1`, and that works on `localhost` only (`js/integrations/firebase.js:546`). So a manipulated POS link can do nothing. [V]

## P6. Recommended replacement

**Nothing in the POS needs replacing for Dynamic Links.**

| Item | Recommendation | Files | Size | Rollback |
|---|---|---|---|---|
| Sign-in emails | Keep. Only look at the template | None | None | - |
| P-1 | Add `"appAssociation": "NONE"` to the hosting part, so the repository's own file is served. Try it on a preview address first | `firebase.json` | One line | Remove the line |
| Guard | A test that fails if Dynamic Links terms enter the code, and a check after each deploy that the proof file names `com.mwakete.pos` | `tests/`, deploy workflow | Small | Remove the test |

## P7. Checks for the owner (looking only, change nothing)

Do these before 11 January 2027. Menu names can differ a little.

1. Open `https://console.firebase.google.com` and choose **mwakete-pos**.
2. Go to **Authentication**, then **Templates**, then **Password reset**. The link shown must start with `https://mwakete-pos.firebaseapp.com/__/auth/action`. If it contains `page.link`, tell Claude at once.
3. Search the console's product list for **Dynamic Links**. "Get started", or no such product, means it was never used. If there is an address ending in `page.link`, tell Claude.

**Quicker alternative to step 2:** find an old "Verify your email" or "Reset your password" mail from the POS and look at where its link goes, without opening it.

## P8. Tests done

| Test | Result |
|---|---|
| Search of all files, all branches and the full history | 0 matches |
| Real POS code with SDK 11.10.0, Google's answers imitated: sign-up, send again, reset | All 3 requests free of Dynamic Links |
| Live `firebase.js` and `firebase-config.js` compared with the audited version | The same |
| Live proof file compared with the repository | **Different (P-1)** |

**Not tested:** no real email was sent, no real account was used, and the Android app was not run. The Firebase and Play consoles cannot be read from here.

## P9. Shutdown risk

No immediate risk is known for the POS on 11 January 2027. The only open point is the console template (P7).

---

# Phase 3: Shared Firebase and Apps Script backend

Read-only audit of what the marketplace and the POS share. Same versions as in Phases 1 and 2. **M:** is a file in `simple-kiri-shop`, **P:** a file in `mwakete-pos`. Marks: **[V]** verified, **[A]** assumption, **[?]** cannot be seen from the code.

## S1. Executive summary

1. **The shared backend does not use Firebase Dynamic Links. [V]** It makes no short links and calls no link service.
2. **The sign-in between the POS and mwakete.com does not use links at all. [V]** The POS hands over a sign-in token, and the backend asks Google whether it is real.
3. **Stock, orders, till pairing and the Integration Hub do not depend on Dynamic Links. [V]** They use one fixed Apps Script address, codes and signatures.
4. **Still open: the owner's look at the consoles (S7).** No answer has been received yet, so nothing is claimed about them.
5. No urgent fault was found. Three small points are listed in S5.

## S2. Google projects

| Project | Used for | Dynamic Links in the code? |
|---|---|---|
| Firebase `mwakete-pos` (number 648701661858) | POS sign-in, cloud data and hosting; token check by the marketplace | **No** [V]. Console [?] |
| Google project number 777287788123 | "Sign in with Google" on mwakete.com (`M:assets/js/config.js:22`) | **No** [V]. Whether Firebase is even switched on there: [?] |
| Push notifications project | Taken from the setting `FCM_SERVICE_ACCOUNT` (`M:apps-script/Push.gs:21`) | **No** [V]. Push is off on the website |
| The Apps Script's own Google project | Runs the backend | **No** [V] |

## S3. How the two systems meet

| Connection | How it works | Dynamic Links? |
|---|---|---|
| "Connect to Mwakete" sign-in | POS token (`P:js/integrations/mwakete.js:332`), checked by `verifyFirebaseIdToken` (`M:apps-script/FirebaseAuth.gs:65`) | **No** [V] |
| Till pairing | One-time code (`M:apps-script/PosPairing.gs:51`, `:69`) | **No** [V] |
| Stock, online orders, messages | Fixed Apps Script address (`P:js/integrations/mwakete.js:18`) | **No** [V] |
| Store name and logo | The same address (`P:js/brand-sync.js:9`) | **No** [V] |
| Integration Hub, incoming | Signed messages (`M:apps-script/IntegrationHub.gs:1006`) | **No** [V] |
| Integration Hub, outgoing | Signed messages to the seller's own system (`M:apps-script/IntegrationOutbox.gs:115`) | **No** [V] |
| The POS's own optional Google backend | `P:google-apps-script/Code.gs:255`, address in the setting `MWAKETE_URL` | **No** [V] |

**Outgoing calls of the backend [V]:** Google (token checks, push), Facebook, Resend (email), Cloudinary (pictures) and sellers' own webhook addresses. None is a link service.

## S4. The backend address

- One address serves the website, the POS, the SMS app and the Sheets add-on. It is written in `M:assets/js/config.js:4`, `M:index.html:36`, `M:store.html:20`, `M:product.html:20`, `M:sheets-addon/Code.gs:22`, `M:android/app/build.gradle.kts:9`, `P:js/integrations/mwakete.js:18` and `P:js/brand-sync.js:9`. [V]
- Every deploy updates the same deployment (`M:.github/workflows/deploy-appscript.yml:39`, `:93`), so the address does not change. [V]
- **Rule: never make a new deployment address.** Phones with the SMS app or a saved copy of the POS would lose the backend.

## S5. Findings and risks

| # | Finding | Evidence | Weight |
|---|---|---|---|
| S-1 | **Email provider and one-time links.** If "click tracking" were switched on at Resend, it would replace the links in sign-in and reset emails with its own. It is off unless somebody switched it on | Resend's documents; `M:apps-script/Utils.gs:152`. The setting itself [?] | Low: only look, keep it off |
| S-2 | **A leftover test function is still public:** `firebaseVerify`. No page and no till uses it. It gives nothing away, because it only answers the holder of a valid token | `M:apps-script/Code.gs:588`, `M:apps-script/FirebaseAuth.gs:132` [V] | Low: remove at some later backend change |
| S-3 | **POS cloud sync needs a confirmed email.** If Firebase's confirm emails ever stopped working, new POS accounts could not sync; selling on the till would go on | `P:firestore.rules:82` [V] | Reason to do the console check (S7) before 11 January |

**Good, keep:**

- Sign-in tokens from another Firebase project, with a wrong issuer, expired, with an unconfirmed email, of another person, refused by Google, or unreadable are all refused. Without its settings the function refuses everybody. [V]
- A Firebase sign-in is never joined by itself to an existing Mwakete account with the same email. [V from the code]
- Webhook addresses must be `https` with a real domain name, without IP address, local name or password, and redirects are not followed (`M:apps-script/IntegrationHub.gs:235`). So a `page.link` address could never have worked there. [V]
- Keys and secrets are in Script Properties, not in the code. [V for the code]

## S6. Tests done

| Test | Result |
|---|---|
| Token check, 9 cases on a local copy | 9 of 9 as expected |
| `test-firebase-auth` 34, `test-auth` 96, `test-pos-hub` 48, `test-pos-pairing` 23, `test-pos-stock-sync` 28, `test-pos-store-switch` 38 | All 267 passed |
| POS: `backend` 14, `firebase` 12, `mwakete` 26, `mwakete-push` 7, `pairing` 4 | All 63 passed |
| POS and marketplace connection test, both real code bases together | Passed: 109 and 82 checks |
| Live, reading only: version | `tillinbox1-2026-12-31` |
| Live: both test stores through the till's address | Answer normally |
| Live: Firebase sign-in without a token | Refused with "no token received". So both Firebase settings are filled in |

**Not tested:** no real sign-in, email, order or push message. Script Properties, the Google Sheet and the Firebase, Google Cloud, Resend and Play consoles cannot be read from here.

## S7. Owner's checks still open (looking only, change nothing)

| # | Where | Good answer |
|---|---|---|
| 1 | Firebase console, **mwakete-pos**, Authentication, Templates, Password reset | The link starts with `https://mwakete-pos.firebaseapp.com/__/auth/action` |
| 2 | Firebase console, front page | Which projects are listed (names only) |
| 3 | In each of them, search for **Dynamic Links** | "Get started", or not there |
| 4 | Apps Script, Project Settings, Script Properties: `SITE_BASE_URL` | `https://mwakete.com` |
| 5 | Mwakete admin page, Notifications: are store notifications on? | On or off (decides how urgent L1 and L2 are) |
| 6 | Resend, Domains, Configuration | Click tracking is off |
| 7 | Google Play Console: is the POS app there, also as a test? | Yes or no (decides how urgent P-1 is) |

Only 1 and 3 matter for 11 January 2027. Never send keys, passwords or the value of any other property.

## S8. What Phases 1 to 3 mean together

| Question | Answer |
|---|---|
| Does Mwakete use Dynamic Links? | **No**, in neither code base nor in the shared backend. The consoles are still to be confirmed |
| Must anything be replaced before 11 January 2027? | **Nothing is known** |
| Is a new link service needed? | **No** |

**Recommendation:** keep Phase 4 short. There is no link system to design; it would be a small list of repairs and guards for the owner to choose from.

---

# Phase 4: Consolidated design (short version)

A plan only. No code was written, tested or changed in this phase. **M:** `simple-kiri-shop`, **P:** `mwakete-pos`.

## D1. Decision on the link infrastructure

**Keep what Mwakete has. Add nothing.** Phases 1 to 3 found no Dynamic Links, so there is nothing to migrate.

| Option | Verdict |
|---|---|
| **Own addresses on `mwakete.com` and `mwakete-pos.web.app`** | **Recommended.** Already in use, no cost |
| Cloudflare Worker for short links | Not needed. Adds a new part that can fail, and a DNS change |
| Paid link service (Branch, AppsFlyer and others) | Not needed. Cost, and customer data would go to another company |
| Firebase Hosting links | Not needed for the marketplace; the POS already uses them |

If this ever changes, for example with a marketplace app in the app stores, use Android App Links and Apple Universal Links on `mwakete.com`.

## D2. Link standard for both apps

1. Links use `https` and a domain that Mwakete owns or already uses (`mwakete.com`, `mwakete-pos.web.app`).
2. The addresses in Phase 1, section 8, keep their meaning forever. `/invoice.html?d=` is printed on paper.
3. A link never carries a password, a session or a phone number. One-time links expire, work once and are stored as a hash.
4. Knowing a link never gives access to an order; the server checks who is signed in. Invoices are the one accepted exception (L4).
5. A link that a seller types may only open a Mwakete page, except in places meant for outside addresses (paid adverts, the store's own contact links, webhooks).
6. No Dynamic Links, no rented link domain, no click tracking in sign-in emails.
7. The Apps Script address never changes (S4).

## D3. The repairs

### Repair A: notification links (L1, L2 and L3 together)

**One small check in the backend, used in three places.** That repairs new notifications and also the ones customers already have. No website page has to change.

| Step | Where | What |
|---|---|---|
| 1 | New function in `M:apps-script/EngagementEngine.gs` | Takes a link and the store. Gives back a safe link, or nothing |
| 2 | Saving a draft: `M:apps-script/SellerEngagement.gs:69`, `:86` | A link to another website is refused with a clear sentence |
| 3 | Sending: `M:apps-script/EngagementEngine.gs:139` | The last gate, also for drafts and scheduled ones saved before the repair, and for push |
| 4 | Showing: `M:apps-script/Engagement.gs:290` | Old notifications are corrected when the customer opens the list. The sheet itself is not changed |
| 5 | `M:apps-script/PriceWatch.gs:78`, `:93`, `:108` | Writes `product.html?store=...&product=...` from the start |

**Rules of the check**

| Link | Result |
|---|---|
| `store.html?store=...`, `product.html?store=...&product=...`, and the pages index, stores, categories, recent, help | Kept |
| `https://mwakete.com/` followed by one of these pages | Kept, shortened to the page |
| `product.html?id=X` (old price alert) | Becomes `product.html?store=<the notification's store>&product=X` |
| Any other website, `javascript:`, `data:`, `//...`, `page.link` | Refused when saving. When sending or showing: the message stays, without a link |

- **Words for the seller:** "The link must open a page on Mwakete, for example store.html?store=your-store."
- **Safe for data:** nothing is deleted, no sheet column is added, limits and audiences stay as they are.

### Repair B: Android proof file (P-1)

| Step | Where | What |
|---|---|---|
| 1 | `P:firebase.json`, hosting part | Add `"appAssociation": "NONE"`. The Firebase tool in use (16.0.1) knows this setting |
| 2 | Before going live | Read `/.well-known/assetlinks.json` on the preview address. It must name `com.mwakete.pos` |
| 3 | After going live | Read the same address on the live site |
| 4 | Only if the app is in Google Play | Compare the fingerprint with the Play Console (P-2) |

- **Known obstacle:** the last previews (POS pull requests 76 to 79) got no preview address, most likely because too many old previews exist. If that happens again, the repair can be checked right after going live: the file is empty today, so it cannot get worse, and the web POS does not use it.
- **Side effect:** the matching Apple file, empty today, will no longer be made. Mwakete has no iPhone app, so nothing is lost.

### Repair C: leftover test function (S-2)

Remove `firebaseVerify` from `M:apps-script/Code.gs:35` and `:588` and `M:apps-script/FirebaseAuth.gs:132`. The real sign-in (`firebaseSignIn`) stays as it is. Its two checks in `tests/test-firebase-auth.js` are replaced by one: the name is now refused. Goes with the same deploy as Repair A.

### Repair D: guards

| Guard | Where | Catches |
|---|---|---|
| Search test | One test in each repository | Dynamic Links terms entering the code (this plan is left out) |
| Proof file check | A last step in `P:.github/workflows/deploy-pos.yml` after the live deploy | An empty or wrong Android file; it reports, and does not undo the deploy |

The marketplace has no automatic run of its whole test set. There, the search test runs when Claude runs all tests before a merge.

## D4. Order, size and way back

| Order | Repair | Goes live by | Size | Way back |
|---|---|---|---|---|
| 1 | A + C | Merge in `simple-kiri-shop`, then backend deploy | Small: 6 backend files | Revert, deploy again. The old version stays in the code history |
| 2 | B + guards of the POS | Merge in `mwakete-pos` (goes live by itself) | Small: 1 line, 1 test, 1 workflow step | Revert the merge |
| 3 | Search test, marketplace | With A | Very small | Remove the test |

Each has its own pull request. None changes stock, orders, payments, accounts or sign-in.

## D5. Test plan for Phase 5

**No new staging system is recommended.** "Isolated" is reached with local copies of the real code, as in Phases 1 to 3, and with the POS preview. A second backend would need its own sheet, keys and upkeep for four small repairs.

| Area | Tests |
|---|---|
| Repair A | Every row of the rules table; at least 15 hostile links; a draft saved before the repair; a scheduled one; an old notification in the list; push link; price drop, back in stock and new arrival open the right product in a real browser at phone size |
| Repair C | `firebaseVerify` refused, `firebaseSignIn` still works |
| Repair B | Preview or live file names the app; all other POS headers and pages unchanged |
| Everything else | All existing tests of both repositories, the connection test, the live check |

## D6. Plan for 11 January 2027

| When | What | Who |
|---|---|---|
| Before | Console checks 1 and 3 of S7 | Owner |
| 11 or 12 January | Live check; both test stores; the pages behind the sign-in emails answer | Claude, when asked |
| If a POS sign-in email fails | Set the address template in the Firebase console back to the default. No code needed | Owner, with exact steps from Claude |

## D7. What the owner decides

| # | Decision | Recommendation |
|---|---|---|
| 1 | Build A, B, C and D in Phase 5? | Yes, all four |
| 2 | May a seller's notification open only Mwakete pages? | Yes |
| 3 | Work without a separate staging system? | Yes |

Still unanswered from S7: console checks 1 and 3, whether the POS app is in Google Play, and whether store notifications are on. None of them stops Phase 5.

---

# Phase 5: Build and test

All four repairs are built and tested as drafts. **Nothing is merged or deployed.**

## B1. What was built

| Repair | Draft | Changed |
|---|---|---|
| A. Notification links | [simple-kiri-shop 311](https://github.com/dsc26support-beep/simple-kiri-shop/pull/311) | `Engagement.gs` (the check, `cesnSafeLink_`), `EngagementEngine.gs`, `SellerEngagement.gs`, `PriceWatch.gs` |
| C. Leftover test function removed | The same | `Code.gs`, `FirebaseAuth.gs`. Backend version `linkrepair1-2026-12-31` |
| D. Search test, marketplace | The same | `tests/test-no-dynamic-links.js` |
| B. Android proof file | [mwakete-pos 80](https://github.com/dsc26support-beep/mwakete-pos/pull/80) | `firebase.json`: one line |
| D. POS guards | The same | `tests/link-guard.test.js`, a check after each live deploy in `deploy-pos.yml` |

**Different from the design:** the check is in `Engagement.gs`, not in `EngagementEngine.gs`, because the customer's list is made there. It also takes page names without `.html`, as the website does.

## B2. Test results

| Test | Result |
|---|---|
| Link check and all its uses, on the real backend code | 76 of 76, with 30 checks that a bad link is refused |
| Price drop, back in stock, new arrival and an old alert in a real browser at phone size; the seller's message | 8 of 8. On the old backend 7 of the 8 fail |
| Token check of the POS sign-in after removing the old function | 32 of 32 |
| POS unit tests | 646 of 646, 3 of them new |
| POS browser tests | 42 of 42 |
| POS and marketplace connection test with the new backend | 109 and 82 checks passed |
| All 278 marketplace test files | 274 pass. 4 fail, and fail in the same way without these changes: `test-compare-appscript`, `verify-deletedmsg`, `verify-pos-redirect`, `verify-seller-dashboard` |
| New check after a deploy, run by hand | Fails on today's empty live file, passes on the right file |

Some tests failed when many ran at once, and passed when run again.

## B3. Not proven yet

1. **That the setting makes Firebase serve our Android file.** Firebase refused a preview address for POS 80 (error 429: too many previews). It shows right after going live. The file is empty today, so it cannot get worse.
2. **The fingerprint in that file.** The POS README calls it a placeholder until the first upload to Google Play. It must be compared with the Play Console before the app is published.
3. **The live system.** No real notification was sent and nobody signed in.

---

# Phase 6: Going live

## G1. Done on 31 December 2026

| Step | Result |
|---|---|
| simple-kiri-shop 311 merged, backend deployed | Version `linkrepair1-2026-12-31`. Only the six expected backend files changed |
| Live check of mwakete.com | 66 of 66 |
| Both test stores through the till's address | Ready |
| `firebaseVerify` on the live backend | "Unknown action". `firebaseSignIn` still answers |
| mwakete-pos 80 merged, live by itself | POS still v84; the five main files checked are the same as in the repository |
| Android proof file | **Repaired and proven.** `/.well-known/assetlinks.json` names `com.mwakete.pos`. The setting was the cause (P-1) |
| POS security headers, and the page behind the sign-in emails | Still there |

No real notification was sent on the live system. The repair of the price alerts is proven on the real backend code (Phase 5), not with a live alert.

## G2. Still open

| # | What | Who | When |
|---|---|---|---|
| 1 | Console checks 1 and 3 of S7 | Owner | Before 11 January 2027 |
| 2 | The checks of D6 | Claude, when asked | 11 or 12 January 2027 |
| 3 | Compare the fingerprint in the Android file with the Play Console (P-2) | Owner, with steps from Claude | Before the POS app is published in Google Play |

After 1 and 2 this plan can be closed.

---

# Decisions

| Date | Decision | By |
|---|---|---|
| 31 Dec 2026 | Six phases, audit first, one approval per phase | Owner |
| 31 Dec 2026 | Phase 1 approved, Phase 2 started | Owner |
| 31 Dec 2026 | Phase 2 approved, Phase 3 started | Owner |
| 31 Dec 2026 | Phase 3 approved, Phase 4 started (short version: plan the repairs only) | Owner |
| 31 Dec 2026 | Phase 4 approved with its three recommendations (D7); build all four repairs as drafts | Owner |
| 31 Dec 2026 | Phase 5 approved; merge all three pull requests and deploy | Owner |

# Log

| Date | What |
|---|---|
| 31 Dec 2026 | No earlier plan existed; `docs/firebase-migration-roadmap.md` is about moving the backend and does not mention Dynamic Links. This file was created. Phase 1 done, awaiting review |
| 31 Dec 2026 | Phase 2 done (read-only), awaiting review. Found P-1, the empty Android proof file |
| 31 Dec 2026 | Phase 3 done (read-only), awaiting review. No dependency found; S-1 to S-3 noted; owner's console checks still open |
| 31 Dec 2026 | Phase 4 done (design only), awaiting review. Four repairs planned, A to D; no new link system |
| 31 Dec 2026 | Phase 5 done, awaiting review: repairs A to D built and tested as drafts (simple-kiri-shop 311, mwakete-pos 80). Nothing merged or deployed |
| 31 Dec 2026 | Phase 6: repairs A to D live and checked. Open: console checks, check after 11 January 2027, fingerprint before Google Play |
