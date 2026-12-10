# Sprint 4: targeted QA pass, "Workflows, actions and the queue" and catalog.yml concurrency

- Branch: `sprint/4` (HEAD `2549137`)
- Date: 2026-12-05
- Scope: (A) the site content for the app's workflow/queue feature (guide, features page, data, translations, mock-up); (B) CI: `catalog.yml` concurrency and push, and how it interacts with `validate.yml` and `site.yml`.
- No production code was changed. New tests: `tests/sprint4-workflow-queue-qa.test.mjs` (19 tests). Tests for open defects use `{ todo: 'WQ-n' }`, so they are reported but do not fail CI.

## Test plan

| Area | Check | Test file::name | Result |
|---|---|---|---|
| A | TOC entry 7 resolves to `## Workflows, actions and the queue` (guide:17, :336) | sprint4-workflow-queue-qa.test.mjs::WQ-A1 | Pass |
| A | Every in-page anchor in the guide resolves (20 links) | ::WQ-A2 | Pass |
| A | Queue page row (:217), Mac Preferences row (:450), walkthrough step 9 (:519), telemetry note (:430), architecture diagram (:102) agree; step 9's terms exist in the Workflows table | ::WQ-A3 | Pass |
| A | Mock-up nav (deckui.js:137) is Home, Process, Queue, Meetings, Settings, each through `tr()`, and matches the guide's pages table | ::WQ-A4 | Pass |
| A | FR and AR exist for the nav labels and the "Queue" / "2 jobs" chip | ::WQ-A5 | Pass |
| A | No untranslated English in AR deck strings (brand/technical names excluded: Lint, Git pull, CPU, Spotify, main, Web, PNG) | ::WQ-A6 | Pass |
| A | No missing FR/AR keys for features.html, index.html and every data.js string | ::WQ-A7 | Pass |
| A | data.js Automation entries describe workflows, queue, schedules, progress; FR/AR translations carry the same meaning | ::WQ-A8 | Pass |
| A | One term for "queue" per language (FR "file d'attente"/"en file", AR "الطابور") across homepage, features page and mock-up | ::WQ-A9 | Pass |
| A | The queue screenshot (`assets/media/shot-queue.jpg`) exists | ::WQ-A10 | Pass |
| A | Guide's "explorable feature map" link points at the page with the map | ::WQ-6 | Fail (todo) |
| B | `concurrency: group: catalog`, `cancel-in-progress: false`; checkout `ref: main`, `persist-credentials: false`; `contents: write`; timeout; push-to-main trigger | ::WQ-B1 | Pass |
| B | validate.yml and site.yml: no concurrency group, `contents: read`, `pull_request` only, no push | ::WQ-B2 | Pass |
| B | The real push step (extracted from catalog.yml, run in bash against a local bare origin) commits and pushes | ::WQ-B3 | Pass |
| B | Push step survives a commit landing on main during the run | ::WQ-1 | Fail (todo) |
| B | Header comment matches GitHub concurrency behaviour | ::WQ-2 | Fail (todo) |
| B | Trigger paths cover every module build-catalog.mjs imports | ::WQ-3 | Fail (todo) |
| B | A pack PR that follows CONTRIBUTING passes site.yml's check-site | ::WQ-5 | Fail (todo) |
| B | Guide pack-list check requires only official packs | ::WQ-7 | Fail (todo) |

## Totals

- Full suite (`node --test "tests/**/*.test.mjs"`) before adding tests: 388 tests, 385 passed, 0 failed, 3 skipped (SEC-9/SEC-10 symlink tests; Windows does not let this user create file symlinks). The browser e2e tests ran.
- New file alone: 19 tests, 13 passed, 0 failed, 6 todo (the open defects below).
- Full suite with the new file: 407 tests, 398 passed, 0 failed, 3 skipped, 6 todo (the WQ defects). Exit code 0.
- Coverage was not measured in this pass. Sprint 4's main report gives 98.6% lines.

## Exploratory notes (no defect)

- deckui.js: every visible string goes through `tr()` except `p.host` ("MacBook Pro", "Studio PC"), the times and the icons. These are product or device names, so that is acceptable.
- The Creative profile's `Export` widget has a `Queue: 2 jobs` chip. That is an export queue, not the workflow queue, but it uses the same "Queue" label and translation. It does no harm in a mock-up.
- French keeps "workflow" as a loanword in every place it appears, and Arabic always uses "سير العمل". Each language is consistent with itself.
- Platform claims: features.html (`x.a.hint`, FAQ) and index.html (`os.win`) say Windows supports workflows. The guide's Workflows table marks no platform limit (guide:7 says limits are marked), and "macOS notifications" is the only Mac-specific row. Nothing contradicts. The guide does not list a Windows equivalent of the Mac Preferences "Workflows, Queue" panes.
- Walkthrough step 9 says "Run it from Queue". The pages table gives running to the Workflow page ("Run a workflow with variables") and gives the Queue page "queue, schedules and run history". This is ambiguous rather than wrong, so I did not raise it as a defect.
- `docs/workflow-status.md` (6a smoke test, 2026-11-29) records "no catalog rebuild commit" on the live site. That fits WQ-1/WQ-4 but does not prove either.

## Defects

### WQ-1: catalog push has no fetch/rebase/retry, so a commit landing on main during the rebuild makes it fail and leaves catalog.json stale
- Severity: Medium
- File: `.github/workflows/catalog.yml:52` (push), `:6-7` (comment claiming it is safe)
- Steps to reproduce: `node --test --test-name-pattern=WQ-1 tests/sprint4-workflow-queue-qa.test.mjs`. The test runs the real "Commit catalog.json if it changed" script. (1) The runner clone checks out main and changes catalog.json. (2) A docs-only commit is pushed to origin/main. (3) The push step runs.
- Expected: the step fetches and rebases (or retries) and pushes the catalog commit on top of the new main.
- Actual: `! [rejected] HEAD -> main (fetch first)` and the step exits 1. The concurrency group serializes only catalog runs. Merges outside the `paths` filter (docs, site pages) are not in the group and start no follow-up rebuild, so catalog.json stays stale until the next pack change. Two pack merges in a row also make the first run fail red; the pending second run fixes the content.

### WQ-2: the catalog.yml header comment misdescribes concurrency
- Severity: Low
- File: `.github/workflows/catalog.yml:6-7`
- Steps to reproduce: read the comment, then compare it with GitHub's concurrency rules. Or run `::WQ-2`.
- Expected: the comment matches the behaviour.
- Actual: it says rebuilds are "queued, never cancelled" and that "two quick merges cannot race on git push". With `cancel-in-progress: false`, GitHub keeps at most one pending run per group, and a newer pending run cancels the older pending one. That is harmless because the survivor checks out the tip of main, but the runs show as cancelled. The race in WQ-1 also still exists.

### WQ-3: catalog.yml trigger paths miss tools/lib/regular-file.mjs
- Severity: Low
- File: `.github/workflows/catalog.yml:16` (build-catalog.mjs imports `./lib/regular-file.mjs` at `tools/build-catalog.mjs:27`)
- Steps to reproduce: `::WQ-3`. Or merge a change to `tools/lib/regular-file.mjs` only.
- Expected: every module that can change the catalogue output or its validation triggers a rebuild.
- Actual: no rebuild runs for that change.

### WQ-4: the bot pushes straight to main, which conflicts with the branch protection validate.yml relies on
- Severity: Medium (depends on configuration; GitHub settings cannot be checked locally)
- File: `.github/workflows/catalog.yml:52`; `.github/workflows/validate.yml:18-19`
- Steps to reproduce: enable the protection that validate.yml's header calls the control ("Require review from Code Owners" and required status checks on main), then merge a pack PR.
- Expected: the catalog rebuild lands, through a bypass rule for the Actions bot or through a bot pull request.
- Actual (by analysis): `git push origin HEAD:main` with `GITHUB_TOKEN` is refused by protected-branch rules unless github-actions is on a bypass list. Neither workflow nor CONTRIBUTING documents a bypass. The 6a smoke test saw no rebuild commit.

### WQ-5: following CONTRIBUTING makes site.yml fail, or breaks main for the next pull request
- Severity: High
- Files: `CONTRIBUTING.md:165` ("You do not need to update `catalog.json`") vs `CONTRIBUTING.md:92` (update the guide pack table in the same PR); `tools/check-site.mjs:86-87`; `.github/workflows/site.yml:9,26`; `.github/workflows/catalog.yml:3`
- Steps to reproduce: `node --test --test-name-pattern=WQ-5 tests/sprint4-workflow-queue-qa.test.mjs`. That is a site copy with a new pack row in the guide and catalog.json left alone, then `node tools/check-site.mjs`.
- Expected: a pack PR that follows CONTRIBUTING (guide row added, catalog.json left to the bot) passes site.yml.
- Actual: check-site exits 1 with `docs/feature-guide.md:259: pack list names "AAA New Pack", which is not an official pack in catalog.json`. In the other case, where the PR leaves the guide alone (for example the generator upload flow, "Easiest way"), site.yml passes. Then catalog.yml adds the pack to catalog.json on main, the guide falls behind, and the next unrelated PR that touches the site fails site.yml with "pack list is missing ...". Either way CI turns red for contributors who did what the docs say.

### WQ-6: the guide says the features page has an explorable feature map; the map is on the homepage
- Severity: Low
- File: `docs/feature-guide.md:5`
- Steps to reproduce: follow the "features page" link from the guide's intro and look for a feature map. Or run `::WQ-6`.
- Expected: the link points at the page with the map (`index.html#map`, index.html:205), or the sentence drops the map claim.
- Actual: features.html has no feature map (it has a searchable feature grid).

### WQ-7: the guide pack-list check requires community packs too
- Severity: Medium
- File: `tools/lib/guide-packs.mjs:53-55` (`comparePackList` maps every `catalog.packs` entry); the rule is stated as "every official pack" in `CONTRIBUTING.md:92`
- Steps to reproduce: `::WQ-7`. Add a pack with `official: false` to the catalogue and run `checkGuidePackList`.
- Expected: only official packs must appear in the guide table.
- Actual: `pack list is missing "Community X" (community-x) from catalog.json; add the row: ...`. Once a community pack is merged and the catalogue rebuilt, check-site fails for every later site PR. This makes WQ-5 worse.

## Verdict

**FAIL.** Area A (workflow/queue content) has no defects except WQ-6 (Low): anchors resolve, terms match, and every workflow/queue string is translated in FR and AR. Area B: catalog.yml does serialize catalog runs correctly (`group: catalog`, `cancel-in-progress: false`, checkout of the tip of main). But the push does not survive other commits landing on main (WQ-1). And the catalog bot conflicts with the site.yml guide check, which breaks the documented contributor flow (WQ-5, High).

Back to sprint-developer: WQ-5 (must fix), WQ-1 and WQ-7 (should fix), WQ-4 (confirm the branch-protection setup and document a bypass or switch to a bot PR). WQ-2, WQ-3 and WQ-6 are Low and can ride along.

## Re-test (fix loop 2)

- Branch: `sprint/4`, HEAD `349e3ab` (fix commits `9500682`, `30f153f`, `deedabc`, `375efc8`, `39c1d87`; reviewed as `git diff 2549137..349e3ab`). Date: 2026-12-05.
- Method: read every diff, re-ran the original repros, and ran new repros against the real push step (extracted from `catalog.yml`, run with `bash -eo pipefail` like GitHub's run shell) and against site copies with `packs/`. No production code changed. Nothing committed.
- New tests (in `tests/sprint4-workflow-queue-qa.test.mjs`): `raceFixture({ shallow })` option, plus 5 tests: `WQ-1 re-test` (shallow clone; permanent refusal), `WQ-5 re-test` (rename, platform change, no writes), `WQ-8` (todo), `WQ-9` (todo).

### Per-defect status

| Defect | Status | Evidence |
|---|---|---|
| WQ-1 (Medium) push has no fetch/rebase/retry | **Resolved** | Original repro passes. Also checked: (a) from a depth-1 clone (what `actions/checkout` makes) with two commits landing on main, the step fetches, rebases and pushes on top (new test); (b) rebase conflict on catalog.json: rebase is aborted, reset to `origin/main`, rebuilt, committed and pushed (existing test), and when the rebuild on the new tip is already current it exits 0 without an empty commit (manual repro); no rebase is left in progress; (c) a push refused twice then accepted succeeds on attempt 3; (d) a push that is always refused stops after exactly 5 attempts with `::error::` and exit 1, origin unchanged (new test). Token: `persist-credentials: false`; the token is only in the `-c http.https://github.com/.extraheader` argument of `push` and `fetch` (both use `$header`); `git config --local` holds no credential; the raw token never appears in stdout/stderr, and the base64 header value appears only in the `::add-mask::` command (new test). The loop is bounded (5 attempts, at most 15 s of sleeps, well inside the 10 min timeout). See WQ-9 for a Low issue with how it handles a permanent refusal. |
| WQ-2 (Low) header comment | **Resolved** | `catalog.yml:6-13` now describes one pending run per group, superseded pending runs, and the push retry. Matches GitHub's documented behaviour. |
| WQ-3 (Low) trigger paths | **Resolved** | `paths` now has `tools/lib/**`; the test walks build-catalog's imports transitively and every one is covered. `docs/` is still not a trigger. |
| WQ-4 (Medium) bot push vs branch protection | **Needs maintainer** | Documented in `CONTRIBUTING.md:98-109` and `catalog.yml:19-22`. Cannot be verified locally: GitHub repository settings (rulesets, bypass list, plan) are not visible from the working tree. The documentation is reasonable and includes a fallback (GitHub App / deploy key / bot PR) for when the Actions app cannot be added to a bypass list. One inaccuracy in the setup steps is raised as WQ-10. |
| WQ-5 (High) CONTRIBUTING flow breaks site.yml | **Resolved** | check-site and sync-facts now read `packs/` through `sourceCatalog()` (built in memory). Verified: added pack (row + counts needed, named in the message), removed pack (stale row named), renamed pack (old row "not an official pack in packs/", new row "missing ... add the row"), platform change ("shows ... on Mac, packs/ has Windows, Mac"); a stale `catalog.json` does not matter; after the bot rebuild the next PR stays green; `sourceCatalog()` output equals the committed `catalog.json`. No writes: a hash of the whole site copy is unchanged after `check-site` and `sync-facts --check`; on the real repo `git status` shows no tracked change after all tool checks. Failure mode: unreadable pack sources (`packs/tags.json` invalid) fail both check-site (`packs/: cannot read the pack sources ...`) and sync-facts, with no silent fallback to `catalog.json`. site.yml's path filter (`**.json`) does run on pack PRs. CONTRIBUTING:92 and :178/:180 now agree for official packs. Community packs are excluded from the table, but not from the stamped counts: see WQ-8. |
| WQ-6 (Low) feature map link | **Resolved** | `docs/feature-guide.md:5` links `../index.html#map`; `index.html` has `id="map"`. |
| WQ-7 (Medium) community packs required in the table | **Resolved** | `officialPacks()` filters `official !== false`; build-catalog writes `official: m.official === true`, so a meta without `official: true` is a community pack in both paths. A community pack is neither required nor accepted in the table. Side effect raised as WQ-8. |

### Exploratory notes (no defect)

- A pack file with invalid JSON is still listed by `sourceCatalog()` (its entry comes from the meta file), so check-site does not report it; validate.yml's gate does. Acceptable: check-site is not the pack gate.
- If `packs` exists but is a regular file, `sourceCatalog()` returns null and check-site silently checks against `catalog.json`. The pack gate rejects that tree (`packsFolderProblems`), so this is not raised.
- check-site now builds the catalogue twice (pack list and sync-facts). Each build is well under a second on 61 packs.
- On Windows the conflict path leaves catalog.json shown as modified in `git status` because of the machine's `core.autocrlf`; on the Linux runner this does not occur. Not a defect.

### New defects

#### WQ-8: community packs count toward the stamped "official packs" counts, so CONTRIBUTING's "Community packs need neither" is wrong and the guide's count disagrees with its table
- Severity: Medium
- Story: US-46 (with US-2 facts); introduced by the WQ-5/WQ-7 fixes together.
- Files: `CONTRIBUTING.md:180` ("Community packs need neither"); `tools/lib/facts.mjs:44-46` (`packCount`, `macPackCount`, `windowsPackCount` count every pack); `docs/feature-guide.md:246` ("`packCount` official packs ..., `macPackCount` of them with Mac support"); `tools/lib/guide-packs.mjs:53` (table is official-only).
- Steps to reproduce: `node --test --test-name-pattern=WQ-8 tests/sprint4-workflow-queue-qa.test.mjs`. Or in a site copy with `packs/`: add a valid pack whose meta has `official: false` (it passes `build-catalog --validate`, 62 packs), add no guide row, do not run sync-facts, run `node tools/check-site.mjs`.
- Expected: as CONTRIBUTING says, a community pack PR needs neither a guide row nor a counts update, and the guide's "N official packs, M of them with Mac support" equals the official rows of its table.
- Actual: check-site exits 1: `index.html:270: data-fact "packCount" (text) shows "61", expected "62"`, `docs/feature-guide.md:246: ... "packCount" ... expected "62"` and `"macPackCount" ... "37", expected "38"`. After running sync-facts the guide says "62 official packs, 38 of them with Mac support" while the table lists 61 official packs (37 Mac). Before WQ-7 the table and the counts used the same set; now they differ. Latent today (all 61 packs are official), but the first community pack makes either CI red for a contributor following CONTRIBUTING, or the guide's claim false.
- Fix direction (for the developer): either derive separate official counts for the guide sentence (or count official packs only where the text says "official"), or change CONTRIBUTING:180 to say community packs need `sync-facts` too and reword guide:246.

#### WQ-9: the push retry treats every refusal as "main moved" and tells the user to re-run
- Severity: Low
- Story: CI (catalog.yml, WQ-1 fix)
- File: `.github/workflows/catalog.yml:66-84`
- Steps to reproduce: `node --test --test-name-pattern=WQ-9 tests/sprint4-workflow-queue-qa.test.mjs` (origin with a pre-receive hook that always refuses, standing in for a protected branch without bypass, the WQ-4 case).
- Expected: a refusal that is not a non-fast-forward (protected branch, missing permission) fails at once with a message naming the cause, and the final attempt does not sleep/fetch/rebase before giving up.
- Actual: five attempts, each logged as `Push rejected (attempt n of 5): main moved. Rebasing onto origin/main.`, about 15 s of sleeps, a fetch and rebase after the last attempt too, then `Could not push ... re-run this workflow`, which cannot help when protection refuses the push. The git error lines above each message do show the real cause, so the impact is a misleading log, not a wrong outcome.

#### WQ-10: the WQ-4 setup steps name the required status checks by workflow name and require path-filtered checks
- Severity: Low (maintainer guidance; cannot be verified locally)
- Story: CI (WQ-4 documentation)
- File: `CONTRIBUTING.md:104`; `.github/workflows/validate.yml:20-21,28`; `.github/workflows/site.yml:9-10,16`
- Steps to reproduce: follow step 1 of "Catalogue rebuild and branch protection": require status checks "Validate packs" and "Site checks" on `main`.
- Expected: the steps name the check contexts GitHub lists for a required check, and do not block pull requests that never trigger those workflows.
- Actual: the jobs have no `name:`, so the check contexts are the job ids `validate` and `site` ("Validate packs" and "Site checks" are the workflow names). Both workflows are path-filtered (`validate.yml` only for `packs/**`, `tools/**`, `pack-schema.js`, `.github/**`); GitHub documents that a required check whose workflow is skipped by a path filter stays "Expected / Pending" and blocks the merge. Requiring `validate` as written would block every docs-only or site-only pull request.

### Test counts and tool checks

- Full suite (`node --test "tests/**/*.test.mjs"`), before my tests: 416 tests, 413 pass, 0 fail, 3 skipped (SEC-9/SEC-10 file symlinks on Windows), 0 todo. Exit 0.
- Full suite with my tests: 421 tests, 416 pass, 0 fail, 3 skipped, 2 todo (WQ-8, WQ-9). Exit 0.
- `tests/sprint4-workflow-queue-qa.test.mjs`: 29 tests, 27 pass, 0 fail, 2 todo (WQ-8, WQ-9).
- Coverage (`--experimental-test-coverage`, tests excluded): 98.51% lines, 93.18% branches, 98.56% functions (Sprint 4 DoD baseline 98.6% lines). Changed files: build-catalog.mjs 100% lines, guide-packs.mjs 100%, check-site.mjs 93.3%, sync-facts.mjs 90.0% (uncovered lines are not in the fix-loop changes).
- Tool checks, all exit 0: `check-site` (15 accepted release-blocker warnings), `sync-facts --check`, `sync-layout --check`, `build-catalog --check` and `--validate` (61 packs), `icon-coverage` (rewrote `docs/control-icon-coverage.json` with no change), `check-pack-changes --base main`. No tracked file changed.

### Verdict (fix loop 2)

**PASS.** WQ-1, WQ-2, WQ-3, WQ-5, WQ-6 and WQ-7 are resolved; WQ-5 (the only High) is fixed at the source, and the fix holds for added, removed and renamed packs and for platform changes. WQ-4 needs the maintainer: GitHub settings cannot be checked locally. No Critical or High defects are open. New: WQ-8 (Medium, a regression from the WQ-5/WQ-7 fixes that is latent until the first community pack), WQ-9 (Low) and WQ-10 (Low).

Back to sprint-developer (should fix, not release-blocking): WQ-8 before the first community pack is merged; WQ-9 and WQ-10 can ride along. Maintainer: confirm WQ-4 (bypass list) and set the required checks as WQ-10 describes.
