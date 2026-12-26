# Spec — "Import my Mwakete products" (catalogue sync-down)

**Status:** spec, build ON HOLD until the parallel mwakete-pos session finishes (avoids
collision on that repo + `firestore.rules`). Free-tier only; ask before anything paid.
Build as a **draft PR** (per the drafts-only rule) in a dedicated session.

## Problem

A vendor who already lists products on **mwakete.com** and then adopts the POS has no
one-click way to pull that catalogue down — they'd re-enter it or CSV-import. Today's
Integration Hub push is one-directional (POS → marketplace stock).

## Goal

A one-time onboarding step **"Import my Mwakete products"**: seed the (empty) POS
catalogue from the vendor's existing marketplace listings — name, price, **SKU/barcode**,
category, stock, photo — matched by the **same SKU/barcode the hub uses**. After import,
the existing hub push keeps stock in sync.

## Build on what already exists (investigate FIRST)

The POS already has a **connected-mwakete.com-store link**: `js/integrations/mwakete.js`
and `mwakete-ui.js`, with **Publish** (POS → store) and **two-way stock/photo sync +
refunds** (merged as #25/#26). This import is the **reverse of Publish** — a one-time
PULL of existing listings into an empty POS. **Reuse that link; do not build new
transport.** First read how `mwakete.js` lists/reads marketplace products and whether an
"import existing listings" path already exists in part.

## Behaviour

- Explicit, one-time, from onboarding (and available later in Setup). Show a **preview +
  count** before writing anything.
- **Match by SKU → barcode → marketplace variant id, never by name** (hub parity).
- **Idempotent / non-destructive:** skip products already in the POS; never overwrite a
  local product; end with an "imported N, skipped M, N needs-identifier" summary.
- Map each item's **category to the shared marketplace category** (pairs with the
  single-source categories work: `assets/data/marketplace-categories.json`).
- Offline-safe: import needs the network (it's a pull); the imported catalogue then works
  offline like any POS catalogue.

## Marketplace side

Needs a "list my products" read the POS can call over the existing link (name, price,
sku/barcode, category, stock, image ref). If an action already serves this (e.g. the
storefront product list / `actionListProducts`), **reuse it — avoid a new Apps Script
deploy** (deploys are manual/owner-side and unverifiable from the sandbox).

## Constraints for the build session

- **Free-tier only.** No Blaze, no Cloud Functions, no new Firebase project. Stop and ask
  the owner before anything paid.
- Build on a **fresh/clean mwakete-pos base** AFTER the parallel "Website and POS
  functionality" session has finished (its stream of `claude/pos-*` PRs + any
  `firestore.rules` change must land first). The local mwakete-pos clone's `git fetch` can
  be stale — get true main via `gh api .../commits/main` → sha → `git fetch origin <sha>`.
- Fresh `claude/<topic>-<ts>` branch; **draft PR**, owner merges.
- `npm test` stays green (add tests for the importer + matcher). Edit repo JS via a `/tmp`
  python patch script run through Bash (auto-formatter reformats on Edit/Write).

## Done

A draft mwakete-pos PR: a one-time "Import my Mwakete products" onboarding/Setup step that
pulls existing marketplace listings into an empty POS, matched by SKU/barcode, idempotent
and non-destructive, category-mapped, with a preview + summary; tests green. Nothing
enabled for a real vendor without the owner's OK.
