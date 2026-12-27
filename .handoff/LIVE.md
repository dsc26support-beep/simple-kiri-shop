# LIVE handoff (telegraphic)
updated: 2026-12-27 ~04:50 (Messenger #281+#282 LIVE; CATALOGUE build STARTED; rules watch ENDED; product-form #34 up)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app,
Firebase). Keeping them functional + in sync; migrating onboarding to Firebase.

## next-steps (mostly automated/background)
-1. MESSENGER-PREFIX DONE + LIVE on mwakete.com. #281 (feature: Register+Settings Facebook
   field -> locked "https://m.me/" prefix + handle-only box, seller types just last part e.g.
   bong.store, stores full https://m.me/<handle>) merged by OWNER 01:31 UTC. Spacing tweak
   (prefix right-padding 0.1rem->0.45rem, breathing room before box) was pushed AFTER #281 had
   merged, so it missed main -> carried forward as #282, owner approved, MERGED 02:00 UTC
   (sha 81ea601), Pages deploying. Both CSS/tests verified via worktree + diff-walk +
   screenshots (light). GOTCHA LESSON: owner may merge a draft while a follow-up fix is still
   in flight -> check PR state before assuming your later push is in prod.
0. PRODUCT-FORM PR #34 (mwakete-pos, DRAFT, CI green, mergeable) DELIVERED to owner:
   photo upload as first field, category helper text removed, best-6-by-name category
   suggestions. Preview mwakete-pos--pr-34-rvb99b8y.web.app. Owner to merge (deploys live
   POS). Built by session_01QFKXAL7MvuC3ygpuvZ7Prw (v2; v1 died on 5-hr limit).
1. CATALOGUE SYNC-DOWN build STARTED 04:49 UTC: session_01QFKXAN5X7MqzoTQ7DDGt6W (mwakete-pos,
   free-tier, DRAFTS-ONLY). Hold released because parallel session session_01QFKXAMSqyphREZn6J3Pr31
   is now ARCHIVED/completed (no open ask) + rules intact at 04:47 (852 lines, 3 markers) -> no
   collision risk. Rules-collision watch ENDED (stopped re-arming). Build will open a DRAFT PR
   (one-time "Import my Mwakete products", reverse of Publish link, match SKU->barcode never
   name, idempotent, category-mapped) + message parent. Spec: docs/pos-catalogue-import-spec.md.
   RELAY CHECK: trig_01BDG3MKV3Tb33QwqnNWjueR repurposed -> fires 07:04 UTC to grab the build's
   PR + relay to owner (re-arms 90min if build still running; flags owner if build died).
2. #274 (simple-kiri-shop, draft): drafts-only CLAUDE.md rule — owner merge.
3. HUB PUSH Steps 3-4 (owner-side): reminder trig_018kChvPxdjp8CNdEWyhke6F 2027-02-25.
   FIREBASE migration Week 1: reminder trig_01TiiZumSCSBh4ZiHaidpWac 2027-01-23.
4. Owner may enable Phase A pilot later (flip firestoreBackend flag + issue owner invite).

## state (DONE + merged)
- PHASE A #24 (mwakete-pos) MERGED+DEPLOYED (65adb46), flag OFF (dormant, zero prod change).
  Firestore /stores multi-tenant + rules + invite onboarding + transactional stock, free
  Spark. Reviewed: rules solid (default-deny, verified email, per-store isolation, invite-
  gated create, append-only, stock>=0); adapter idempotent. Had to merge main twice
  (resolved service-worker v51 + js/sync.js batching+CloudBackend). 533/533 tests.
- CATEGORIES single-source MERGED+DEPLOYED (#268 mktplace, #28 POS) — by a build session
  that AUTO-MERGED (prompted the drafts-only rule).
- CLAUDE.md DRAFTS-ONLY rule added (#274 draft): spawned sessions stop at draft PR, owner
  merges, even in auto mode.
- Earlier: chat chips #262; dead-page fixes; connect guide #263 + page
  claude.ai/artifact/PwA3wnH8Cf1QExDsf6Qbv2; Phase A plan #264/#265; APK; clasp.

## decisions (why)
- Catalogue sync-down = REVERSE of the POS's existing Publish link (js/integrations/
  mwakete.js; #25/#26 added two-way stock/photo sync) — a one-time PULL, match by
  SKU->barcode->variantId never name, idempotent/non-destructive, category-mapped. Not new
  plumbing. Free-tier.
- Stay OUT of mwakete-pos main while the parallel "Website and POS functionality" session
  (web, owner-driven, opus-5-6) runs — it merges claude/pos-* PRs + touches firestore.rules.
  As of 11:16 UTC it is BLOCKED asking the owner a DESTRUCTIVE question: "remove all the
  stores and contents of mwakete.com" (nothing changed yet). Flagged to owner; not ours to
  act on. Rules still intact (852 lines, 3 markers) -> no collision so far. Drafts-only POS
  build branches are safe (don't touch main). Account near 7-day rate limit (warning).
- Phase A defaults: invite codes; hub stays on Apps Script in Phase A; pilot owner's shop.

## gotchas
- mwakete-pos git fetch serves STALE origin/main: gh api .../commits/main -> sha -> git
  fetch origin <sha> -> branch off FETCH_HEAD. Main moves fast (parallel session).
- CROSS-SESSION SendMessage BLOCKED from this cloud session (can't nudge siblings).
- Merge to mwakete-pos main deploys live POS; Pages deploys mwakete.com on merge.
- Shared dev branch claude/kiribati-shoppers-landing-bpvk5q: fetch before every push;
  conflicts land in .handoff/LIVE.md (take newest).
- gh api REST only; PR body -F body=@file; ready/merge via .../pulls/N/ccr/ready_for_review
  + PUT merge squash + full sha; "Cannot force-push" line benign. Bash hook <=10 seps/
  <=500 chars. Repo JS edits via /tmp python patch through Bash (auto-formatter).
- POS/GCP owned by admin@mwakete.com (NOT gmail). Cost: ALWAYS ask. NEVER handle hub Secret.

## open-questions
- Merge #274? Enable Phase A pilot (owner Firebase action)? Reset dev branch to main when
  safe? Hub Steps 3-4 / migration at their reminders or sooner?
