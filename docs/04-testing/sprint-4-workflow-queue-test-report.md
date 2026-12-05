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
