# handoff: currency → AUD-only

## goal
Make Mwakete currency AUD-only. Owner decision: show the **code**, format
`AUD 12.00` (ranges `AUD 12.00-15.00`). Money-sensitive. Draft PRs only;
owner merges/deploys (merging deploys mwakete.com).

## state
- **PR #287 (frontend + IntegrationHub guard): MERGED by owner.** Now on main.
  - formatMoney→`AUD 12.00`; swept all visible `$`/`A$` (campaigns, featuring
    rate, `($)`→`(AUD)` labels, cart/checkout placeholders, terms/driver legal).
  - IntegrationHub.gs ~L676 forces stored `currency:'AUD'` (BACKEND).
  - SW cache bumped (v265→v267 after rebasing onto main's v266).
- **PR #288 (backend-rendered money): OPEN draft, this branch**
  `claude/currency-aud-backend-1798605848` (off pre-#287 main; no file overlap).
  - Orders.gs orderMoney, Invoices.gs invoice/receipt HTML+email,
    SellerCampaigns scMoneyText (uses SC_CURRENCY 'AUD'), Featuring.gs
    emails/notes → `AUD `. Tests updated + green. build:check green.
  - CI: test/CodeQL/gitleaks ✅; "Analyze JavaScript" was in_progress.
    mergeable:true, state unstable (CI pending, NOT conflict).

## next-steps (owner's, not mine)
1. Review + merge #288.
2. ONE Apps Script deploy from main (clasp/manual) → activates IntegrationHub
   (#287) + emails/invoices/campaigns (#288). Then `?action=getVersion` check.
   Until deployed, live backend still old currency.

## decisions
- Backend scoped: #287 = IntegrationHub only; #288 = all other backend render.
- Frontend campaign money now sourced from APP_CONFIG.CURRENCY_CODE, ignores
  backend currencyLabel ('A$'); SC_CURRENCY_LABEL left (harmless, unused by FE).

## gotchas
- Prettier Edit-hook rewrites JS files (double-quotes) → patch JS via python
  through Bash, NOT the Edit tool.
- LEAVE bank-receipt text as `$`: Featuring OCR matcher (ocrHas) + test input
  receipts read the bank's own format — changing breaks payment verification.
- Pre-existing sandbox-only test fails (identical on clean main):
  verify-admin-search, verify-driver-apply. Not ours.
- Apps Script deploys unverifiable from sandbox; never claim deployed.

## open-questions
- None. Awaiting owner review/merge of #288 + the deploy.
