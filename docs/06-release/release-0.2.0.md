# Release 0.2.0: Sprint 2 increment

| Field | Value |
|---|---|
| Version | 0.2.0 (tag `v0.2.0`). Minor bump: new features (`feat` commits US-27 to US-30 and US-4), no breaking change for visitors or pack consumers |
| Date prepared | 2026-11-28 |
| Sprint | 2, "Catalogue quality gate in place" (5 stories, 19 points) |
| Release type | Incremental sprint release to the live site. Release 1 (all Musts, planned as 1.0.0) ships at the end of Sprint 12 (`docs/02-stories/sprint-plan.md` rev 2) |
| Branch | `sprint/2` (from `218206d`, the v0.1.0 release commit) |
| Target | Production: GitHub Pages for `github.com/Ahmed-M-Hussein/NitroHub.io`, deployed from `main` (root), live at `https://ahmed-m-hussein.github.io/NitroHub.io/`. Merging to `main` is the deployment |
| Previous production | `origin/main` at `881eeb2` (merge of `sprint/1`, tag `v0.1.0`) |
| Gates | Testing **PASS** (first test and re-test), Security **APPROVED** (first audit and re-audit); fix loop 2 verified |

## 1. What's new

For visitors the pages look the same as in 0.1.0. The changes behind them are:

- **The site and the catalogue check themselves.** Every pull request is checked for the old product name, out-of-date facts, broken links and anchors, unsafe external links and developer instructions in visitor text.
- **Better pack information.** Packs can carry tags, a version, added and updated dates, sources, assumptions, a platform note and a Mac equivalent. The marketplace catalogue (`catalog.json`) includes them.
- **A quality bar for packs.** New packs need a unique description, a category, tags, a version, a date and at least 8 meaningful controls. Existing packs that fall short are listed in a baseline that can only shrink.
- **Trust levels.** Every published pack is "Schema-validated". Only the maintainer can mark a pack "Tested in app" (per platform).
- **Pack history.** Changing a pack needs a higher version and a change note. Removing a pack is recorded.
- **Correct details.** "Up to 4 computers" is now one fact in every language, the features page names phones as well as tablets, and the renamed site address is used everywhere, including the video end card.

For contributors, `CONTRIBUTING.md` describes the new meta fields, the quality gate and the change rules.

## 2. Stories

| Story | Title | Points | Commit |
|---|---|---|---|
| US-27 | Optional pack metadata fields in the meta file and catalogue | 5 | `3029fdd` |
| US-28 | Catalogue quality gate with a ratcheting baseline | 5 | `d519b2c` |
| US-29 | Verification levels and the "Tested in app" record | 3 | `d2f7f37` |
| US-30 | Enforce pack version bumps and change notes | 3 | `cfd2a40` |
| US-4 | Automated site-consistency check in CI | 3 | `4142e39` |

OI-7 is assumed as proposed in the BRD: "Tested in app" is recorded per platform (`mac`, `windows`), and "Untested" is never used for marketplace packs. If the stakeholder decides otherwise, only `tools/lib/pack-meta.mjs` changes.

## 3. Fixed defects and security findings

**Sprint 1 carry-over** (`bbde4d8`, `e1caaf2`, `bec0eb9`):

| ID | Fix |
|---|---|
| DEF-1 (Medium) | "Up to four computers" bound to `maxComputers` in prose and in French and Arabic |
| DEF-2 (Medium) | Stale values in nested or single-quoted bindings detected |
| DEF-3 (Low) | Unbound-count check covers more variants and the feature guide |
| DEF-5 (Medium) | Features page mobile card names phones and tablets |
| DEF-6 (Low) | Unit tests for the `i18n.js` fact placeholders |
| DEF-4 / SEC-1 (Low) | URL facts are scheme- and host-validated |
| SEC-2 (Low) | `$` patterns in a URL fact can no longer inject attributes during stamping |
| SEC-3 (Low) | Actions pinned to commit SHAs; Dependabot for `github-actions` |
| PRE-1 | Pack files and `catalog.json` checked out with LF line endings (`d739ae8`) |

**Sprint 2 QA defects:** DEF-1 to DEF-4 (fix loop 1: `59cd7a3`, `8b81dbc`, `e44da6c`) and DEF-5 (fix loop 2: `8adb0a6`). All are Low.

**Sprint 2 security findings:**

| ID | Severity | Fix | Commit |
|---|---|---|---|
| SEC-1 | Medium | `validate.yml` runs the base branch's gate tools and rules; the pull request is only data; `CODEOWNERS` added | `b2edb50` |
| SEC-2 | Low | Maintainers list read from the base branch, fail closed | `b2edb50` |
| SEC-3 | Low | Action SHA pins, Dependabot | `bec0eb9` |
| SEC-4 | Low | Linear-time scanners | `8b81dbc` |
| SEC-5 | Info | `catalog.yml` hardening | `bec0eb9` |
| SEC-6 | Low | URL facts limited to host and path prefixes, no ports | `a27a1f4` |
| SEC-8 | Low | Bootstrap mode fails at once and never runs pull-request code | `18e1376` |
| SEC-9 | Info | Gate accepts only regular files under `packs/` and as the baseline | `c5e56b2` |
| SEC-7 | Info | **Open: GitHub setting.** See section 7, step 3 | n/a |

Also on the branch: the repository rename (`85fdf8f`), the development report and ADR-002 (`6859d23`, `25350c0`, `30d27b6`), QA tests and reports (`b224c59`, `e2a57a8`, `0fc982a`), stop tracking a stale `.pyc` (`161b150`), this release commit (`456e4b6`), and a test-only fix found during the release re-run (`4fa6a5f`, see section 4).

## 4. Quality evidence

| Gate | Result | Report |
|---|---|---|
| Testing | PASS. First test: 201 tests (197 pass, 4 `todo`), 97.8% lines. Re-test after fix loop 1 (section 7): 227 of 227 pass, 98.24% lines, DEF-5 Low found | [docs/04-testing/sprint-2-test-report.md](../04-testing/sprint-2-test-report.md) |
| Security | APPROVED. First audit C:0 H:0 M:1 L:2; re-audit C:0 H:0 M:0 L:1 (SEC-8) plus Info items, all fixed in fix loop 2 except SEC-7 (setting) | `docs/05-security/sprint-2-security-report.md` (kept local, not in the public repository; see section 9) |
| Development | 5 of 5 stories; fix loops 1 and 2 | [docs/03-development/sprint-2-report.md](../03-development/sprint-2-report.md) |

Release re-run on 2026-11-28 (Node 26 locally; CI uses Node 22):

| Check | `sprint/2` (`4fa6a5f`) | Trial merge of `sprint/2` into `origin/main` `881eeb2` (temporary clone, removed) |
|---|---|---|
| `node --test "tests/**/*.test.mjs"` | 241 tests: 239 pass, 0 fail, 2 skipped | 241 tests: 239 pass, 0 fail, 2 skipped (fresh clone of the merge) |
| `node tools/check-site.mjs` | exit 0, 15 release-blocker warnings | exit 0, 15 release-blocker warnings |
| `node tools/sync-facts.mjs --check` | exit 0 | exit 0 |
| `node tools/sync-layout.mjs --check` | exit 0 | exit 0 |
| `node tools/build-catalog.mjs --check` | exit 0, "catalog.json is up to date (50 packs)" | exit 0, "catalog.json is up to date (50 packs)" |
| `node tools/build-catalog.mjs --validate --root .` | exit 0, 50 packs, 217 baseline entries tolerated | exit 0, 50 packs, 217 baseline entries tolerated |
| `catalog.yml` simulation: `node tools/build-catalog.mjs`, then `git diff --quiet -- catalog.json` | n/a | Rebuild exit 0; `catalog.json` unchanged, so `catalog.yml` would push no commit |
| `node tools/check-pack-changes.mjs --base origin/main --author Ahmed-M-Hussein` (after the merge, against the new base) | n/a | exit 0 against `881eeb2` ("Pack changes ... are complete"; warns that the old base has no `tools/maintainers.json`, as expected) |

**Found and fixed during the release re-run (`4fa6a5f`, test-only).** The first trial merge, tested in a fresh checkout, showed two test failures that the developer's working copy hid:

- `tests/site-check.test.mjs` (DEF-5) wrote into `docs/video-production/__pycache__/` without creating it. Since `161b150` that folder is untracked, so it is missing in every fresh checkout, **including the Linux runner for "Site checks"**. This would have turned the check red on the next pull request. The test now creates the folder.
- `tests/integration/base-tools-cli.test.mjs` (SEC-1) read `validate.yml` with CRLF in a Windows clone (`core.autocrlf=true`) and its `
`-only patterns failed. It now normalises line endings. CI on Linux was not affected.

No tool, workflow or page changed. QA may want to note this in the test report.

**Windows note for the merge worktree.** A worktree checked out from the old `origin/main` (which has no `.gitattributes`) gets CRLF pack files. The merge leaves them as they are, because they did not change, so `build-catalog --check` in that worktree reports "out of date". The committed blobs are LF and their hashes match `catalog.json`; a fresh checkout and CI are correct. Do not run `node tools/build-catalog.mjs` and commit from that worktree. Only merge, tag and push there.

The two skipped tests create real file symbolic links, which Windows refuses without Developer Mode (EPERM). They run on the Linux CI runner; the same code paths are covered on Windows by directory-junction tests.

## 5. Configuration, environment variables and migrations

- **Environment variables:** none for the site. CI uses only GitHub's own context (`github.base_ref`, the pull request author, `RUNNER_TEMP`).
- **Secrets:** none. The workflows use only the default `GITHUB_TOKEN` (`contents: read` for the pull request checks, `contents: write` for `catalog.yml`).
- **Migrations:** none. There is no database or stored user data. `catalog.json` already contains the new fields and is up to date; the 50 packs are unchanged.
- **New configuration files (maintainer-owned through `CODEOWNERS`):** `tools/maintainers.json` (who may record "Tested in app"), `tools/quality-config.json`, `tools/quality-baseline.json` (may only shrink), `packs/tags.json`, `packs/source-domains.json`, `packs/changelog.json`, `tools/count-claim-allowlist.json`.
- **GitHub settings:** branch protection for `main` (section 7, step 3). GitHub Pages: Source = "Deploy from a branch", `main`, `/ (root)`; no change.

## 6. Known limitations

| Item | Effect | Owner / source |
|---|---|---|
| `releasesUrl` points to `github.com/Ahmed-M-Hussein/NitroDeck/releases`, and the app repository is private | **The Mac and Windows download links are 404 for visitors.** This was already true for 0.1.0 (smoke test 6a) and is not changed by this release | OI-1 (stakeholder: make the releases public or host installers elsewhere) |
| App Store and Google Play URLs not set | iOS and Android download options stay hidden | OI-1 |
| Desktop versions and dates; minimum OS versions; signing status | Not shown | D1, OI-2 |
| Quality baseline holds 217 known failures | Tolerated now; `--release` fails on them. A release blocker for Release 1, emptied in Sprints 3 to 8 | US-28, sprint plan |
| Branch protection is not enabled yet | `CODEOWNERS` has no effect and a pull request could edit `validate.yml` itself until the maintainer turns it on | SEC-7, section 7 step 3 |
| "Validate packs" fails on the `sprint/2` pull request | **By design.** `main` has no base-side gate yet (bootstrap, SEC-8), so the check fails without running the pull request's code. Merge this release on review. From the next pull request on, the gate runs normally | SEC-8 |
| `catalog.yml` cannot push once branch protection blocks direct pushes | GitHub's `GITHUB_TOKEN` cannot bypass branch protection, so after step 3 the rebuild job fails if a merged pull request left `catalog.json` stale. No PR check enforces an up-to-date `catalog.json` yet | Follow-up (section 8) |
| Required checks and `paths:` filters | A required check whose workflow is skipped by `paths:` stays "Expected" and blocks the merge. "Validate packs" only runs when `packs/`, `tools/`, `pack-schema.js` or `.github/` change | Follow-up (section 8) |
| File-symlink tests skipped on Windows | 2 tests skipped locally; they run on Linux CI | SEC-9 tests |
| OI-7 assumed | Per-platform "Tested in app"; no "Untested" in the marketplace | Stakeholder |
| Heuristics | "Meaningful controls" and sentence counting are heuristics; maintainer review is the backstop. Links built by JavaScript are not scanned for `noopener` | Dev report section 9 |

## 7. Deployment steps (each needs explicit approval)

`origin/main` is `881eeb2`. Local `main` is stale at `ec94e77` and must be updated first. `sprint/2` has not been pushed. The gh CLI is not installed on the release machine, so the primary path is a local `--no-ff` merge in a temporary worktree, as for v0.1.0.

1. **Merge and tag.** With path A (local merge, no pull request), no pull request checks run; the release re-run in section 4 stands in for them. With path B (pull request), "Site checks" should pass and "Validate packs" will fail by design (bootstrap); merge on review with a merge commit, not squash.
2. **Watch the Actions runs on `main`.**
   - "pages build and deployment" publishes the site.
   - "Rebuild catalog" (`catalog.yml`) **will run**, because the merge changes `packs/**`, `tools/**` and `tools/*.json`. It is expected to end with "catalog.json is already current." and push **no** commit; the trial merge confirmed the rebuild leaves `catalog.json` unchanged. If it does push a "Rebuild catalog.json" commit, that is not harmful, but compare it with the tag and investigate (for example, a line-ending or Node version difference).
3. **Enable branch protection** (SEC-7) in Settings > Rules > Rulesets (or Branches > Branch protection rules) for `main`:
   - Require a pull request before merging, at least 1 approval, **Require review from Code Owners**, dismiss stale approvals.
   - Require status checks: **Validate packs** and **Site checks** (job names `validate` and `site`; they appear in the picker after they have run once).
   - Block force pushes and deletions. **No bypass for administrators** (classic: tick "Do not allow bypassing the above settings"; ruleset: empty bypass list).
   - Optional: Settings > Actions > "Require approval for all outside collaborators" for fork pull requests.

   Two side effects to accept or plan for. First, you are the only code owner, and GitHub does not let an author approve their own pull request, so with no bypass your own pull requests need a second reviewer. If there is none, add a bypass limited to your account or the admin role for pull requests only, and record that decision. Second, local `git push origin main` (path A) stops working, and later releases go through pull requests.
4. **Smoke test** (below).

### Commands

Path A, local `--no-ff` merge in a temporary worktree (no gh CLI; as for v0.1.0). Run from the repository folder:
```
git fetch origin
git rev-parse origin/main                      # expect 881eeb2...; stop if main has moved
git push -u origin sprint/2                    # publishes the sprint branch for traceability
git worktree add --detach ../nitrohub-release origin/main
cd ../nitrohub-release
git merge --no-ff sprint/2 -m "Merge sprint/2: v0.2.0 Sprint 2 increment"
git tag -a v0.2.0 -m "v0.2.0 Sprint 2 increment"
git push origin HEAD:main                      # fast-forward only; rejected if main moved
git push origin v0.2.0
cd ../NitroDeck.io
git worktree remove ../nitrohub-release
git fetch origin && git branch -f main origin/main   # refresh the stale local main
```

Path B, pull request (gh CLI, or the same steps in the GitHub web UI):
```
git push -u origin sprint/2
gh pr create --base main --head sprint/2 --title "Release v0.2.0: Sprint 2 increment" --body-file docs/06-release/release-0.2.0.md
# "Site checks" must pass. "Validate packs" fails by design (bootstrap, SEC-8): merge on review.
gh pr merge sprint/2 --merge --subject "Merge sprint/2: v0.2.0 Sprint 2 increment"
git fetch origin
git tag -a v0.2.0 origin/main -m "v0.2.0 Sprint 2 increment"
git push origin v0.2.0
git branch -f main origin/main
```

### Smoke test (live site)
- The five pages (`index.html`, `features.html`, `download.html`, `marketplace.html`, `generator.html`) return 200 and show the same header and footer; no visible "NitroDeck" text.
- The footer's repository link goes to `github.com/Ahmed-M-Hussein/NitroHub.io`.
- Features page: the mobile card names phones and tablets; "up to 4 computers" in English, French and Arabic.
- Marketplace loads the 50 packs from `catalog.json`; the pack details still open and download.
- Known: the Mac and Windows download links are 404 for visitors (OI-1). This is not a rollback trigger, because it is unchanged from 0.1.0.

## 8. Follow-ups (not required for this release)

- Run `node tools/build-catalog.mjs --check` in a pull request check, so `catalog.json` is current before merge and `catalog.yml` never needs to push under branch protection. Or turn `catalog.yml` into a check-only job.
- Remove the `paths:` filters from `validate.yml` and `site.yml` (or add a no-op job with the same name for skipped paths) before relying on them as required checks.
- Resolve OI-1 (public releases page or other installer hosting; store URLs), then fill the facts. SEC-6 already restricts them to the project's hosts.

## 9. Security reports and what is public

GitHub Pages publishes every tracked file on `main`, and the repository is public. After this merge, `docs/03-development/sprint-2-report.md`, `docs/04-testing/sprint-2-test-report.md`, ADR-002, `CHANGELOG.md` and this file are public. They describe the fixes and say that branch protection is still to be enabled.

`docs/05-security/` stays **untracked** for this release. The reports describe exploit scenarios. The findings are fixed, but SEC-7 (a pull request can edit `validate.yml` until branch protection is on) is still open. Revisit publishing them, or keep them private, after step 3 is done. `docs/01-brd/`, `docs/02-stories/` and the release-machine tooling (`.claude/`, `.video-tools/`, `output/`) are also not committed.

## 10. Rollback plan

Triggers: a page is blank or broken, the header or footer is missing, the marketplace does not load packs, or a "Rebuild catalog" run pushes a broken `catalog.json`. The OI-1 404 is not a trigger.

1. Find the release merge commit: `git log --merges -1 --format=%H origin/main` (check that its subject is "Merge sprint/2: v0.2.0 ...").
2. If `catalog.yml` pushed a "Rebuild catalog.json" commit after the merge, revert that commit first (`git revert --no-edit <catalog-sha>`).
3. Revert the merge on `main` and push. GitHub Pages republishes the 0.1.0 site within a few minutes.
   ```
   git fetch origin
   git worktree add ../nitrohub-rollback origin/main
   cd ../nitrohub-rollback
   git switch -c rollback-v0.2.0
   git revert -m 1 <merge-sha> --no-edit
   git push origin HEAD:main
   cd .. && git worktree remove nitrohub-rollback && git branch -D rollback-v0.2.0
   ```
   If branch protection is already on (step 3), push `rollback-v0.2.0` as a branch and merge it through a pull request instead. The revert removes the base-side gate from `main`, so "Validate packs" is back in bootstrap mode and fails on that pull request. This is expected; merge on review.
4. Re-run the smoke test against the 0.1.0 site.
5. Keep the `v0.2.0` tag as a record. Do not force-push `main` and do not delete tags.
6. Fix forward on a new branch from `sprint/2` and release as 0.2.1. To re-apply the reverted merge later, revert the revert commit first.

Settings rollback: branch protection can stay on after a code rollback. If it blocks an urgent fix, relax it temporarily and record that. No data, secrets or migrations change in this release, so reverting the code is a full rollback.
