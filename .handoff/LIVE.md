# LIVE handoff (telegraphic)
updated: 2026-12-26 07:04 (Phase A #24 merged+deployed; catalogue sync-down spec'd, build ON HOLD w/ auto-release watch)

## goal
Mwakete marketplace (mwakete.com, Apps Script + Pages) + POS (mwakete-pos.web.app,
Firebase). Keeping them functional + in sync; migrating onboarding to Firebase.

## next-steps (mostly automated/background)
1. CATALOGUE SYNC-DOWN build ON HOLD (owner approved build; said stay out of mwakete-pos
   while a parallel session churns it). Watch trig_01HYogCyz6FYUEGrEH51QqXr (~45min)
   auto-starts the build (fresh mwakete-pos session, free-tier, DRAFTS-ONLY) once the
   parallel session session_01QFKXAMSqyphREZn6J3Pr31 finishes, and guards Phase A rules.
   Spec: docs/pos-catalogue-import-spec.md. Backstop reminder trig_01BDG3MKV3Tb33QwqnNWjueR
   fires 2027? no -> 2026-12-27 07:04 UTC if build still not started.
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
- Stay OUT of mwakete-pos while the parallel "Website and POS functionality" session (web,
  owner-driven) runs — it's merging claude/pos-* PRs (#25/#26/#27/#29/#30/#31) + touching
  firestore.rules. Avoid colliding on rules.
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
