# Sprint 4 development report: "Wave 1 complete; wave 2 starts"

| Field | Value |
|---|---|
| Sprint | 4 (20 points), `docs/02-stories/sprint-plan.md` revision 2 |
| Branch | `sprint/4`, from the `sprint/3` tip `bf3a49b`. Not pushed, not merged |
| Date | 2026-11-29 |
| Result | 5 of 5 stories done. 6 packs published (Pixelmator Pro, GIMP, Safari, Keynote, Xcode, Logic Pro). The catalogue goes from 55 to 61 packs (Mac: 31 to 37). Wave 1 is 8 of 8 decided (7 published, CapCut excluded). All 50 original packs carry version, dates, sources and assumptions |

## 1. Stories

| Story | Pts | Status | Commit |
|---|---|---|---|
| US-45 Wave 1: Pixelmator Pro and GIMP | 5 | Done | `1fff0f6` |
| US-46 Align feature guide pack list and Mac count | 2 | Done | `17c7d33` |
| US-31 Backfill version, dates, sources and assumptions (50 packs) | 3 | Done | `1e855bd` |
| US-68 Wave 2: Safari and Keynote | 5 | Done | `40d337e` |
| US-70 Wave 2: Xcode and Logic Pro | 5 | Done | `200192f` |
| (US-32 record for this sprint's packs, as requested) | - | Record committed, every result `pending` | `4096b0d` |
| (Browser tests for the new packs) | - | Done | `12edaf4` |

Commit order follows the dependencies: US-45 before US-46 (US-46 depends on US-45), and US-46 before the wave 2 packs, so that US-68 and US-70 update the guide's pack list in the same commit as their packs.

**Merge order (SEC-1).** As in Sprint 3, CI validates with the base branch's vocabularies. The three new source hosts (`developer.apple.com`, `docs.gimp.org`, `pixelmator.com`) are added in the US-45 commit, so the Xcode, GIMP and Pixelmator Pro sources only validate once that commit is on the base branch. Sprint 3 must land first (its categories and the `support.apple.com` host). Within Sprint 4, land US-45 first.

## 2. What changed, per story

### US-45: Pixelmator Pro and GIMP (BR-21)
- New packs: `packs/pixelmatorpro.*` (mac) and `packs/gimp.*` (windows, mac), both in Design and photo.
- `packs/source-domains.json`: adds the exact hosts `developer.apple.com`, `docs.gimp.org` and `pixelmator.com` (the Xcode host is added here so the allowlist changes once).
- `packs/changelog.json`: one `added` 1.0.0 entry per pack.
- `docs/control-pack-review.md` and `.json`: one row per pack. `docs/control-icon-coverage.json` regenerated (all icons registered).
- `catalog.json` rebuilt; `index.html` and `docs/feature-guide.md` re-stamped by `sync-facts` (57 packs, 33 with Mac).
- Tests: `tests/wave1-packs.test.mjs` (both packs in the table-driven wave 1 acceptance, plus the two US-45 scenarios). `tests/categories.test.mjs` (BR-18 map). `tests/sprint3-qa.test.mjs`: the Sprint 3 QA snapshot (55 packs, 31 Mac, 6 Design and photo) now derives its counts from `packs/`.

### US-46: feature guide pack list (BR-21, BR-13, NFR-10)
- `docs/feature-guide.md`: new "Official packs" section with a marked table (`<!-- pack-list:start -->` to `<!-- pack-list:end -->`), one row per official pack with its platforms. CapCut is removed from the "Video and photo packs" row, and the section says it is not offered and why.
- `tools/lib/guide-packs.mjs` (new): parses the table, compares it with `catalog.json` by pack name and platforms, and renders it. A failure names the pack: missing (with the row to add), unknown, repeated, a bad row, or different platforms (which would make the Mac count wrong).
- `tools/check-site.mjs`: runs the comparison as part of the site-consistency check (also in CI, which already runs `check-site`).
- `CONTRIBUTING.md`: a "Feature guide pack list (US-46)" section with the rule that every pack pull request updates the table.
- Tests: `tests/guide-packs.test.mjs` (new).

### US-31: backfill for the 50 original packs (BR-22, BR-23, BR-17, BR-29)
- `packs/*.meta.json` (50 files):
  - `version` 1.0.0.
  - `added` 2026-11-09: the first commit of the pack file (`c5e54a3`), followed through the `nitrodeck-pack` to `nitrohub-pack` rename.
  - `updated` 2026-11-22: the last commit that changed the pack file (`3cfc573`, the format rename).
  - `sources`: the reviewed vendor URL from `docs/control-pack-review.json`. Every one of the 50 packs had a reviewed source, and all of them were already on the allowlist, so no source had to be recorded as unknown.
  - `assumptions`: the review notes verbatim (so "focused application required" and similar conditions carry over), plus "Default shortcuts as reviewed in November 2026; the app version was not recorded at review time, and custom keymaps or other keyboard layouts may differ." This is stated honestly because the review did not record app versions.
- No change notes: the US-30 rules treat a first version on an existing pack as enrolment, and no pack file changed.
- `tools/quality-baseline.json`: the 50 `version-missing` and 50 `updated-missing` entries are removed (167 to 67 entries). The "about" text records that US-31 fixed them.
- Tests: `tests/backfill.test.mjs` (new). Older tests that relied on the 50 packs having no optional fields now build that state themselves: `tests/pack-meta.test.mjs`, `tests/versioning.test.mjs` (enrolment), `tests/integration/catalog-cli.test.mjs` (US-27 scenario and the baseline size).

### US-68 and US-70: wave 2 (BR-31, D-17)
- New packs: `packs/{safari,keynote,xcode,logicpro}.*`, all Mac only.
- Changelog `added` entries, review rows, icon coverage, catalogue and counts as for US-45.
- The feature guide pack list and counts are updated in the same commit as the packs (US-46 rule). `check-site` reported the two missing rows before the update, which shows the drift check working on real data.
- Tests: `tests/wave2-packs.test.mjs` (new), `tests/categories.test.mjs`, and the browser test `tests/e2e/sprint4-marketplace.test.mjs` (new). `tests/e2e/sprint3-marketplace.test.mjs` derives its counts now instead of using the Sprint 3 snapshot.

### US-32 record
- `docs/06-release/pack-compat-sprint-4.json`: the six added packs, every result `pending`, base `bf3a49b` (the Sprint 3 catalogue). The 50 backfilled packs changed metadata only, so they need no import. `tests/pack-compat.test.mjs` checks the record against git.

## 3. Packs: control counts, sources and assumptions

All six packs are **schema-validated only**. They use only the `primary`, `alt` and `shift` modifiers, so no Control-key shortcut is sent (C3). None needs a `minControlsJustification`, and none has a `macKeys` override.

| Pack | Category | Platforms | Meaningful top-level controls (gate: 8) | Shortcuts incl. nested and bindings | Source(s) in meta |
|---|---|---|---|---|---|
| pixelmatorpro | Design and photo | mac | 12 | 21 | https://support.apple.com/guide/pixelmator-pro/pix71a3304c4/mac, https://pixelmator.com/support/guide/pixelmator-pro/1212 |
| gimp | Design and photo | windows, mac | 17 | 31 | https://docs.gimp.org/quickreference/gimp-keys-en.pdf |
| safari | Browsers | mac | 15 | 21 | https://support.apple.com/guide/safari/keyboard-shortcuts-and-gestures-cpsh003/mac |
| keynote | Office and documents | mac | 15 | 21 | https://support.apple.com/guide/keynote/keyboard-shortcuts-tanfde4a3e6d/mac |
| xcode | Development | mac | 14 | 19 | https://developer.apple.com/library/archive/documentation/IDEs/Conceptual/xcode_help-command_shortcuts/MenuCommands/MenuCommands014.html |
| logicpro | Audio and music | mac | 17 | 23 | https://support.apple.com/guide/logicpro/global-commands-lgcp02bf31b6/mac, https://support.apple.com/guide/logicpro/various-windows-lgcp665bbccc/mac |

Assumptions recorded in each meta file (summary):
- **Pixelmator Pro:**
  - Pixelmator Pro 3 or later with the defaults; the app is focused with an image open.
  - Single-key tools work only while no text field is being edited.
  - Control-key shortcuts (full screen) are left out.
- **GIMP:**
  - GIMP 2.10 or 3.0 with the quick-reference defaults; the image window is focused.
  - The reference lists Ctrl and Alt. On Mac, GIMP maps Ctrl to Command and Alt to Option, so no Mac overrides are used. This is an assumption, as the orchestrator asked.
  - Zoom in sends Shift and the equals key (a plus sign on a US layout).
- **Safari:**
  - Safari 17 or later with the defaults; Safari is focused.
  - Control-Tab and the sidebar toggles are left out (Control). Tab navigation uses Shift-Command and the square brackets instead.
- **Keynote:**
  - Keynote 13 or later with the defaults; a presentation is open and focused.
  - The slideshow keys (arrows, Home, End, B, W, Escape) work only while the slideshow plays.
  - Control-key shortcuts are left out.
- **Xcode:**
  - Xcode 15 or later with the Default key bindings; a project is open and focused.
  - The source is Apple's archived shortcut reference, which predates current Xcode, so only long-stable bindings are used: Build, Run, Test, Stop, Clean build folder, Open quickly, Find in project, Comment, breakpoints, F6 to F8 stepping, the navigator, inspector and debug area toggles, and code folding.
  - F6 to F8 may need the Fn key.
  - Control-key shortcuts (jump to definition, re-indent) are left out.
- **Logic Pro:**
  - Logic Pro 10.7 or later with the default key command set (US keyboard); a project is open and focused.
  - Single-key commands do not work while Musical Typing is open.
  - Actions whose default key command needs Control are left out. US-70 "Thin result" therefore does not apply: the pack still has 17 meaningful controls.

Where I was not confident of a default binding, I left it out:
- Pixelmator Pro: Duplicate layer, Export, Zoom to fit and the Hand tool.
- GIMP: Full screen (F11 on Mac).
- Keynote: zoom and inspector shortcuts.
- Xcode: the Library (Shift-Command-L). It is a long-standing current default, but it is not in the archived source.
- Logic Pro: track mute and solo (the defaults differ between versions).

**Source caveats.**
- I had no web access. The URLs are the ones the orchestrator found, and the bindings are well-known vendor defaults. The maintainer's review and the US-32 import check cover whether each binding works in the real app.
- **Pixelmator host.** As instructed, the allowlist entry is the exact host `pixelmator.com` and the meta URL uses that host. The live site may redirect to `www.pixelmator.com`. If the maintainer prefers the `www` host, change both the allowlist entry and the URL in the same pull request, before the first merge (no version bump needed while the pack is unreleased).
- **Weak sources among the 50 backfilled packs.** Some review sources are not shortcut pages: ChatGPT (release notes), Claude (desktop installation), OBS (websocket protocol), Docker (Desktop overview), PowerToys (Run), Task Manager and Windows Settings (Windows support articles). They are carried over from the review as they are. Replacing them is a display-field change that needs a version bump to 1.0.1 and a change note.

## 4. Acceptance criteria and how they are automated

| Scenario | Automated by |
|---|---|
| US-45 Platforms match app availability | `tests/wave1-packs.test.mjs` (catalogue platforms; GIMP has no `macKeys`, as its assumptions say) and `tests/e2e/sprint4-marketplace.test.mjs` (card labels "Mac only" and "Mac and Windows") |
| US-45 Wave 1 complete (8 of 8) | `tests/wave1-packs.test.mjs`: each of the 8 wave 1 apps is either published or excluded with a reason, never both |
| US-46 Lists agree | `tests/guide-packs.test.mjs`: the marked list and `catalog.json` have the same pack names, the guide's Mac rows equal the catalogue's Mac packs and the stamped `macPackCount`, and `checkSite()` has no pack-list failure |
| US-46 Drift detected | The same file: in a site copy, a pack added to `catalog.json` but not to the guide makes `check-site` fail (library and CLI, exit 1) with `pack list is missing "New App" (newapp) ...` |
| US-31 All 50 packs have the metadata | `tests/backfill.test.mjs`: every pack has a version, dates, allowlisted sources and assumptions; the gate has no `version-missing` or `updated-missing` failure and the baseline has no such rule; removing a version fails the gate again |
| US-31 Review condition carried over | The same file: each review note that mentions focus appears in that pack's assumptions (the review notes are carried over verbatim) |
| US-68 Published | `tests/wave2-packs.test.mjs` (Safari in Browsers, Keynote in Office and documents, `[mac]`) and the browser test |
| US-68 Dropped app | The same file: in a pack-site copy, dropping Keynote with an `excluded` record (story US-68, reason) validates, and a drop without a reason is rejected. The real data has no wave 2 drop |
| US-70 Published | `tests/wave2-packs.test.mjs`: Xcode in Development, Logic Pro in Audio and music, both meet the gate with no baseline entry and no justification |
| US-70 Thin result | The same file: Logic Pro uses only primary, alt and shift (no Control), its assumptions state the exclusion, and it still has 8 or more meaningful controls. A 7-control draft fails, and passes with an approved justification |
| Common pack acceptance (format v2, US-27 fields, gate, allowlisted sources, registered icons, BR-18 category, 1.0.0 with an "added" note, review row, guide row) | Table-driven tests in `tests/wave1-packs.test.mjs` and `tests/wave2-packs.test.mjs`, plus `node tools/icon-coverage.mjs --check` |

These are judgement calls, not automated:
- whether each control is "meaningful"
- whether each binding is the real default in the app

The maintainer's review and the US-32 import check cover them.

## 5. Tests and checks

| Command | Result |
|---|---|
| `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/*.test.mjs" "tests/integration/*.test.mjs"` | 319 tests: 316 pass, 0 fail, 3 skipped (the existing file-symlink tests; Windows does not let this user create file symlinks) |
| `node --test --test-timeout=120000 "tests/e2e/*.test.mjs"` (headless Edge, bounded waits) | 35 tests: 35 pass (about 21 s) |
| Total | 354 tests: 351 pass, 0 fail, 3 skipped (at the start of the sprint: 323 tests, 320 pass, 3 skipped) |
| `node tools/build-catalog.mjs --check` | Pass. 61 packs; the quality gate passes with 67 known failures (was 167) |
| `node tools/icon-coverage.mjs --check` | Pass. 1201 controls and bindings in 61 packs, all registered |
| `node tools/sync-facts.mjs --check`, `node tools/sync-layout.mjs --check`, `node tools/check-site.mjs` | Pass. The 15 release-blocker warnings are the same 14 fact blockers as before, plus the shrinking baseline |
| `node tools/check-pack-changes.mjs --base main --author Ahmed-M-Hussein` and `--base sprint/3` | Pass |
| `node tools/check-pack-compat.mjs --base bf3a49b --record docs/06-release/pack-compat-sprint-4.json` | Exit 1, as intended: release held, 24 results pending |

Line coverage of new and changed code: `tools/lib/guide-packs.mjs` 100% (branches 95.9%). `tools/check-site.mjs` 92.7%; the uncovered lines are its command-line entry point, which the integration tests run in a child process. All files: 98.59%.

No dependencies were added and nothing was downloaded.

## 6. How to run locally

```bash
node tools/build-catalog.mjs            # validate, run the quality gate, rewrite catalog.json
node tools/icon-coverage.mjs            # refresh docs/control-icon-coverage.json after a pack change
node tools/sync-facts.mjs               # re-stamp derived pack counts into pages
node tools/check-site.mjs               # includes the feature guide pack list check (US-46)
node --test "tests/*.test.mjs" "tests/integration/*.test.mjs"
node --test --test-timeout=120000 "tests/e2e/*.test.mjs"   # needs Microsoft Edge or Chrome
node tools/check-pack-compat.mjs --base bf3a49b --record docs/06-release/pack-compat-sprint-4.json --markdown
```

When a pack is added, `check-site` prints the exact row to add to the guide's pack list.

## 7. Blockers, limitations and tech debt

1. **The US-32 import check has not been run** for the Sprint 3 or the Sprint 4 packs (release blocker for both catalogue releases). The maintainer needs to:
   - import the packs in the released Mac agent, Windows agent, iOS app and Android app;
   - fill in `docs/06-release/pack-compat-sprint-3.json` and `pack-compat-sprint-4.json`.

   If Sprint 3's catalogue has not shipped when Sprint 4's does, run the check against `95660b7` and use both records.
2. **Merge order (SEC-1):** see section 1.
3. **Bindings were not verified in the apps.** Logic Pro and Pixelmator Pro are paid apps, and Xcode's source is an archived reference.
4. **The guide's pack list is checked but not generated.** Adding the row is a manual step, guided by the error message. A `--write` mode could be added later if it becomes a chore.
5. **US-31 dates are file-level.** `updated` for all 50 packs is the 2026-11-22 format rename, which changed one line in each pack file. This is accurate to the git history, but it is not a content review date.
6. **Browser test launcher (fixed).** My first full e2e run failed 5 Sprint 3 browser tests with `EBUSY` on `DevToolsActivePort`: the browser still had the file open while the launcher read it. The failed launch also left that browser running, so the run waited until my 15-minute outer timeout. `tests/e2e/cdp.mjs` now retries the read instead of throwing (`12edaf4`). After the fix, the full browser suite passed twice, once in parallel and once with `--test-concurrency=1`. I did not kill any process.
7. **Pack card icons** are reused from the existing set (`palette`, `globe`, `document`, `code`). Logos are BR-24, a later sprint.

## 8. Questions for the stakeholder or maintainer

1. Pixelmator Pro source host: keep `pixelmator.com` (as instructed) or switch to `www.pixelmator.com`?
2. Should the weak sources among the 50 backfilled packs (section 3) be replaced with shortcut-specific pages in a later sprint? Each replacement needs a 1.0.1 bump and a change note.
3. Xcode: may a current Apple page replace the archived reference, so that bindings such as the Library (Shift-Command-L) can be added?
4. US-32: which app versions count as "latest released" for the Sprint 3 and Sprint 4 checks?
