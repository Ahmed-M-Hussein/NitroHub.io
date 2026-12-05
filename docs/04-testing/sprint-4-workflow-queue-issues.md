# GitHub issue drafts: Sprint 4 workflow & queue QA

Source: [sprint-4-workflow-queue-test-report.md](sprint-4-workflow-queue-test-report.md). Repro tests: `tests/sprint4-workflow-queue-qa.test.mjs` (each defect is a `todo` test; run one with `node --test --test-name-pattern=WQ-<n> tests/sprint4-workflow-queue-qa.test.mjs`).

Suggested labels: `bug`, `qa`, `sprint-4`, plus `ci` or `docs` as noted.

---

## [WQ-5][High] A pack PR that follows CONTRIBUTING fails site.yml, or breaks main for the next PR
Labels: bug, ci, docs

**Where:** CONTRIBUTING.md:92 and :165, tools/check-site.mjs:86-87, .github/workflows/site.yml, .github/workflows/catalog.yml

CONTRIBUTING.md:92 says to add the pack row to the feature-guide table in the same PR. CONTRIBUTING.md:165 says not to update `catalog.json`. `check-site` compares the guide table with `catalog.json`, so the two rules conflict.

**Steps to reproduce:** add a guide row for a new pack and leave `catalog.json` alone, then run `node tools/check-site.mjs`.

**Actual:** exit 1, `docs/feature-guide.md:259: pack list names "AAA New Pack", which is not an official pack in catalog.json`. If the PR skips the guide row instead, it passes. Then catalog.yml adds the pack to `catalog.json` on main, and the next unrelated site PR fails with `pack list is missing ...`.

**Expected:** a pack PR that follows CONTRIBUTING passes CI and leaves main green.

**Fix ideas:** have catalog.yml also regenerate the guide table, or have check-site validate the guide against `packs/` rather than `catalog.json`.

---

## [WQ-1][Medium] The catalog rebuild push fails if main moves during the run, leaving catalog.json stale
Labels: bug, ci

**Where:** .github/workflows/catalog.yml:52

`git push origin HEAD:main` doesn't fetch, rebase or retry first. Docs and site commits fall outside the paths filter and the concurrency group, so if one lands during the rebuild, the push fails:

```
! [rejected] HEAD -> main (fetch first)
```

Nothing re-runs the rebuild, so `catalog.json` stays stale until the next pack change.

**Expected:** the step does `git pull --rebase` and retries, so the rebuild commit lands on the new tip of main.

---

## [WQ-7][Medium] The guide pack-list check also requires community packs
Labels: bug

**Where:** tools/lib/guide-packs.mjs:53-55 (`comparePackList`)

CONTRIBUTING says the guide lists every **official** pack, but `comparePackList` checks every pack in the catalogue. Once a pack with `official: false` is merged, check-site fails with `pack list is missing "Community X" ...` on every later PR.

**Expected:** filter to `official !== false` before comparing.

---

## [WQ-4][Medium] The bot pushes straight to main, which conflicts with the branch protection that validate.yml relies on
Labels: ci, needs-triage

**Where:** .github/workflows/catalog.yml:52, .github/workflows/validate.yml:18-19

validate.yml's header expects main to require Code Owner review and status checks. On a branch with those rules, a direct `GITHUB_TOKEN` push is refused, and no bypass for the github-actions bot is documented. The v0.2.0 smoke test also found no catalog-rebuild commit on main.

**To do:** confirm the repo's branch-protection settings, then either document a bypass for the bot or change the rebuild to open a bot PR.

---

## [WQ-2][Low] The catalog.yml header comment overstates what concurrency guarantees
Labels: ci, docs

**Where:** .github/workflows/catalog.yml:6-7

The comment says runs are "queued, never cancelled" and "cannot race on git push". GitHub keeps only one pending run per group and cancels the older pending one. The push race in WQ-1 also still exists. Reword the comment to match.

---

## [WQ-3][Low] catalog.yml trigger paths miss tools/lib/regular-file.mjs
Labels: ci

**Where:** .github/workflows/catalog.yml:16

tools/build-catalog.mjs:27 imports `tools/lib/regular-file.mjs`, but the paths filter doesn't include that file, so a change to it doesn't trigger a rebuild. Add it to the filter, or use `tools/lib/**`.

---

## [WQ-6][Low] The feature guide's intro says the features page has a feature map, but the map is on index.html
Labels: docs

**Where:** docs/feature-guide.md:5

The intro sends readers to features.html for an "explorable feature map". features.html only has a searchable grid, and the map is at `index.html#map`. Fix the link or the wording.
