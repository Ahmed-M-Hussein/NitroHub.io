# Release 0.1.0: Sprint 1 increment

| Field | Value |
|---|---|
| Version | 0.1.0 (tag `v0.1.0`) |
| Date prepared | 2026-11-28 |
| Sprint | 1, "One name, one set of facts, one way to download" (5 stories, 20 points) |
| Release type | Incremental sprint release to the live site. Release 1 (all Musts, planned as 1.0.0) ships after Sprint 11 (`docs/02-stories/sprint-plan.md`) |
| Branch | `sprint/1` |
| Target | Production: GitHub Pages, deployed from `main` (root). Merging to `main` is the deployment |
| Gates | Testing **PASS**, Security **APPROVED** |

## 1. What's new for visitors

- **A download page.** Choose "Download" in the top navigation, then your platform. The Mac and Windows companions link to the releases page. The App Store and Google Play options appear once their store links are confirmed.
- **The same navigation and footer on every page.** Features, Download, Packs, Generator and FAQ are always one click away. On a phone, the menu button opens a keyboard-accessible menu.
- **Consistent, correct facts.** Supported devices now read iPhone, iPad, Android phone, Android tablet, Mac and Windows PC. Pack and app counts come from the pack catalogue, so pages no longer disagree.
- **One name.** The site no longer calls the product "NitroDeck" in any visible text, in English, French or Arabic.
- **No misleading Windows AI claim.** The Windows companion section no longer says it sets up AI assistants.

## 2. Stories

| Story | Title | Points | Commit |
|---|---|---|---|
| US-2 | Single source of truth for shared site facts | 5 | `c8226a7` |
| US-1 | Remove visitor-facing NitroDeck references | 2 | `429eb63` |
| US-5 | Shared global navigation and footer | 5 | `ceeb689` |
| US-3 | Correct contradictory platform and count claims | 3 | `9844124` |
| US-6 | Download page with per-platform paths and current version | 5 | `108d479` |

Also on the branch: development report (`b5f963c`), QA integration and e2e tests and test report (`b915c10`), and this release commit.

## 3. Quality evidence

| Gate | Result | Report |
|---|---|---|
| Testing | PASS: 96 tests (90 pass, 0 fail, 6 `todo` defect reproductions), 95.0% line coverage; all 20 acceptance scenarios pass | [docs/04-testing/sprint-1-test-report.md](../04-testing/sprint-1-test-report.md) |
| Security | APPROVED: Critical 0, High 0, Medium 0, Low 3 | [docs/05-security/sprint-1-security-report.md](../05-security/sprint-1-security-report.md) |
| Development | 5 of 5 stories done | [docs/03-development/sprint-1-report.md](../03-development/sprint-1-report.md) |

Release re-run on 2026-11-28 (Node 26 locally; CI uses Node 22):

| Check | `sprint/1` | `origin/main` merged with `sprint/1` (trial merge, not kept) |
|---|---|---|
| `node tools/sync-layout.mjs --check` | Pass | Pass |
| `node tools/sync-facts.mjs --check` | Pass (lists the expected release blockers, section 5) | Pass |
| `node tools/build-catalog.mjs --validate` | Pass, 50 packs | Not re-run (no pack changes) |
| `node --test "tests/**/*.test.mjs"` | 96 tests, 90 pass, 0 fail, 6 todo | 96 tests, 90 pass, 0 fail, 6 todo |

## 4. Configuration, environment variables and migrations

- **Environment variables:** none. The site is static and has no build step on the server.
- **Secrets:** none. The workflows use only the default `GITHUB_TOKEN`.
- **Migrations:** none. There is no database or stored user data.
- **Content configuration:** `site-facts.json` (facts) and `tools/layout.json` (navigation and footer). After editing either, run `node tools/sync-facts.mjs` and `node tools/sync-layout.mjs` and commit the stamped pages.
- **GitHub Pages setting (verify once, no change expected):** Settings > Pages > Source = "Deploy from a branch", branch `main`, folder `/ (root)`. `.nojekyll` is present.

## 5. Known limitations

Missing facts are hidden by design: the element bound to an empty fact is not shown, and no placeholder text or broken link is published. `node tools/sync-facts.mjs --check` lists them as release blockers for Release 1, not for this increment.

| Hidden or pending item | Effect on the live site | Owner / source |
|---|---|---|
| App Store and Google Play URLs | The iOS and Android download options are hidden | OI-1 |
| Releases URL uses the old `NitroDeck` app repository path; rename or redirect not confirmed | Mac and Windows download links go to that path | OI-1 |
| Mac and Windows companion version and release date | The "Version ... released ..." line is hidden | D1 |
| Minimum OS versions (iOS, iPadOS, Android, macOS, Windows) and desktop signing status | Not shown | OI-2 (Sprint 3) |
| Site repository URL fact still names `NitroDeck.io`; `origin/main` README now gives the live address as `.../NitroHub.io/` | GitHub redirects repository links after a rename, but GitHub Pages does not redirect the old Pages address. Confirm the live URL before the smoke test | OI-1 |
| Navigation entries Product, Guides, Changelog, Support and the legal and cookie footer links | Not shown until their stories ship (US-10, US-15, US-56, US-23, US-21, US-22, US-24) | Sprint plan |

Open non-blocking defects and findings, planned for Sprint 2 (mostly with US-4, the site-consistency check):

| ID | Severity | Summary |
|---|---|---|
| DEF-1 | Medium | "Up to four computers" in prose and FR/AR strings is not bound to `maxComputers` |
| DEF-2 | Medium | `--check` misses stale values in bindings with nested markup or single-quoted attributes |
| DEF-3 | Low | Unbound-count detector misses some variants and does not scan the feature guide |
| DEF-4 / SEC-1 | Low | URL facts are not scheme-validated (only maintainers can edit them) |
| DEF-5 | Medium | Features page mobile app card says "iPad & Android ... Use your tablet" and omits phones |
| DEF-6 | Low | `i18n.js` fact-placeholder logic is covered by e2e tests only, not unit tests |
| SEC-2 | Low | `$` patterns in a URL fact value can inject attributes during stamping |
| SEC-3 | Low | GitHub Actions are pinned to tags, not commit SHAs |

Fix SEC-1 and SEC-2 before any URL fact (such as a store URL) is filled in.

## 6. CI and deployment

- `.github/workflows/site.yml` runs on pull requests: layout check, facts check, full test suite (Node 22, read-only permissions). This is the merge gate for this release and is suitable as is. The e2e tests use a Chromium-based browser when one is found and skip otherwise; `ubuntu-latest` includes Chrome.
- `.github/workflows/validate.yml` (pack validation on PR) and `catalog.yml` (catalog rebuild on push to `main`) are unchanged.
- There is no deploy workflow: GitHub Pages publishes `main` directly, so no CD pipeline on `v*` tags is needed. The `v0.1.0` tag marks the release for rollback and comparison only.
- Recommended follow-ups (not required for this release): also run `site.yml` on `push` to `main`, and pin actions to SHAs (SEC-3).

## 7. Deployment steps (each needs explicit approval)

1. Push `sprint/1` and open a pull request to `main`. Local `main` equals `ec94e77`, which is already in `origin/main`; `origin/main` is one commit ahead (`f99e8c5`, README live URL). The pull request carries only the Sprint 1 commits and this release commit, and a trial merge is clean.
2. Wait for "Site checks" to pass; record the DoD manual checks in the pull request.
3. Merge with a merge commit (not squash), so the story commits stay traceable.
4. Tag the merge commit `v0.1.0` and push the tag.
5. Wait for the "pages build and deployment" run to finish, then smoke test.

### Smoke test (live site)
- Homepage loads; "Download" in the navigation opens `download.html`; Mac and Windows options are visible and link to the releases page; App Store and Google Play options are absent.
- The header and footer match on `index.html`, `features.html`, `marketplace.html`, `generator.html` and `download.html`; the menu works at phone width.
- Hero platform line lists iPhone, iPad, Android phone, Android tablet, Mac and Windows PC; switch to French and Arabic and check the same.
- No visible "NitroDeck" text on any page.

## 8. Rollback plan

Trigger: the smoke test fails, a page is broken or blank, or the download links go to the wrong place.

1. Find the merge commit: `git log --merges -1 --format=%H origin/main`.
2. Revert it on `main` and push. GitHub Pages republishes the previous site within a few minutes:
   ```
   git checkout main && git pull --ff-only origin main
   git revert -m 1 <merge-sha> --no-edit
   git push origin main
   ```
3. Re-run the smoke test against the previous site (the old header, no `download.html`).
4. Keep the `v0.1.0` tag as a record. Do not force-push `main`.
5. Fix forward on a new branch from `sprint/1`, then re-release as 0.1.1. To re-apply the reverted merge later, revert the revert commit first.

The previous production state is `origin/main` at `f99e8c5`. No data, settings or secrets change in this release, so reverting the code is a full rollback.
