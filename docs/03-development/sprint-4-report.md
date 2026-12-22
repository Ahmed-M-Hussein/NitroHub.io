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

## Fix loop 1

Date: 2026-11-29. Branch `sprint/4`, starting from `3033fab`. Inputs: `docs/04-testing/sprint-4-test-report.md` (QA PASS, DEF-1 to DEF-5) and `docs/05-security/sprint-4-security-report.md` (APPROVED, SEC-15). Nothing was downloaded, no dependency was added, `pack-schema.js` and every pack file are unchanged.

### Fixes

| Item | Commit | Fix | Files | Tests |
|---|---|---|---|---|
| DEF-1 (Medium) | `788d557`, `db77702` | New gate rules `added-missing`, `sources-missing` and `assumptions-missing` in `tools/lib/quality.mjs`. An absent field fails, and so does an empty one. The baseline gets no entries for them: all 61 packs already comply. Test fixtures that build a complete pack now carry sources and assumptions. `CONTRIBUTING.md` lists the rules | `tools/lib/quality.mjs`, `CONTRIBUTING.md`, `tests/quality.test.mjs`, `tests/pack-meta.test.mjs`, `tests/integration/catalog-cli.test.mjs`, `tests/integration/versioning-cli.test.mjs`, `tests/integration/pr-check-cli.test.mjs`, `tests/integration/sprint4-fix-loop-1-cli.test.mjs` | Through the CLI: the baseline has no entry for the 3 rules and the real catalogue passes. For each field, removing it from `chrome` makes `build-catalog --validate` and `--check` exit 1 and print `[<rule>]`. Unit: absent and empty values |
| DEF-2 / SEC-15 (Low) | `84fe000` | `tools/check-site.mjs` now tests `/^\d/` instead of `/^d/`, so pack list locations print as `docs/feature-guide.md:287: ...` | `tools/check-site.mjs` | CLI: an extra row prints `file:line:` at its own line and never `file: line`; a message with no line keeps `file: message` |
| DEF-3 (Low) | `84fe000` | A missing or renamed `docs/feature-guide.md` is a failure. `check-site` reports `docs/feature-guide.md: missing; ...`. `sync-facts` reports it from the command line, in `--check` and in write mode (write mode then writes nothing). In-process callers keep `requireGuide: false` as the default, because the unit tests use minimal sites. `check-site` reports the missing guide itself, so it does not report it twice | `tools/check-site.mjs`, `tools/sync-facts.mjs` | CLI: in a site copy with the guide renamed, `check-site` exits 1, `sync-facts --check` exits 1, and `sync-facts` exits 1 without touching `index.html` |
| DEF-5 (Low) | `bceb185` | The key-label code in `marketplace.js` now takes a Mac-only flag. On Mac-only packs the `enter` token reads "Return". Packs for Windows, or for both platforms, keep "Enter". The key that is sent does not change | `marketplace.js`, `tests/e2e/key-labels.test.mjs`, `tests/e2e/sprint4-qa.test.mjs` (the QA expectation is now "Return") | Browser: Logic Pro "Go to beginning" shows `Return` and no tile shows "Enter". Figma "Present" shows `Ctrl/⌘+Alt/⌥+Enter` and Outlook "Send" shows `Ctrl+Enter`. The pack file still sends `{ mods: [], key: "enter" }` |
| Pixelmator host | `1d80c3a` | `pixelmator.com` redirects (301) to `www.pixelmator.com`. The allowlist now has `www.pixelmator.com`, and the bare host is removed (no other pack used it). The Pixelmator Pro source is `https://www.pixelmator.com/support/guide/pixelmator-pro/1212`. `catalog.json` was rebuilt | `packs/source-domains.json`, `packs/pixelmatorpro.meta.json`, `catalog.json`, `tests/sprint4-qa.test.mjs` (host list), `tests/sprint4-fixes.test.mjs` | Unit: the new URL passes the allowlist, the old URL is rejected, and the catalogue matches |
| DEF-4 (Low) | `fe04953` | The meta `match` list already takes several names; Acrobat, Edge and JetBrains, for example, list process names. GIMP now matches `GIMP`, `GNU Image Manipulation Program`, `GIMP-2.10` (the Mac app) and `gimp-2.10.exe` (Windows). The launcher tile is in the pack file (`appName: "GIMP"`), so it is unchanged. Instead, the gimp row of `docs/06-release/pack-compat-sprint-4.json` has an import-check note: try GIMP 2.10, confirm it is recognised and that the launcher starts it, and if it does not, narrow the assumption to GIMP 3.0 | `packs/gimp.meta.json`, `catalog.json`, `docs/06-release/pack-compat-sprint-4.json`, `tests/sprint4-fixes.test.mjs` | Unit: the match names, the catalogue, the launcher unchanged, version 1.0.0 with one `added` note |

**Why Pixelmator Pro and GIMP stay at 1.0.0.** This is the rule used in Sprint 3: a version bump and a `changed` note describe a change to a released pack. Neither pack is on `main` or on `sprint/3`, so 1.0.0 has not been released. The fix is part of the first release and is covered by the existing `added` note. `check-pack-changes` agrees: against `main` and against `sprint/3` it sees both packs as added and passes. The sprint-plan merge order is unchanged: land US-45 first, and the allowlist change goes with it.

### Results

| Suite | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| Unit + integration (`node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/*.test.mjs" "tests/integration/*.test.mjs"`, 95 s, 540 s outer timeout) | 349 | 346 | 0 | 3 (SEC-9/SEC-10 file symlinks, Windows) |
| Browser e2e (`node --test --test-timeout=240000 "tests/e2e/*.test.mjs"`, 23 s, 540 s outer timeout) | 39 | 39 | 0 | 0 |

- The new tests:
  - 6 CLI tests in `tests/integration/sprint4-fix-loop-1-cli.test.mjs`;
  - 2 unit tests in `tests/sprint4-fixes.test.mjs`;
  - 1 browser test in `tests/e2e/key-labels.test.mjs`;
  - new assertions in `tests/quality.test.mjs`.
- Line coverage is 98.48% overall and 100% for `quality.mjs`. For `check-site.mjs` it is 92.81%, and for `sync-facts.mjs` 89.00%: the uncovered lines are the command-line entry points and the `requireGuide` branch, which the CLI tests run in child processes.
- Tool checks:
  - `build-catalog --check` passes: 61 packs, 67 known failures, and no new baseline entry.
  - `icon-coverage --check`, `sync-facts --check`, `sync-layout --check` and `check-site` pass (`check-site` with the 15 accepted release-blocker warnings).
  - `check-pack-changes --base main` and `--base sprint/3` pass.
  - `check-pack-compat --base bf3a49b` exits 1 by design: 24 results are pending.

### Notes

- The question in section 8, item 1 (Pixelmator host) is answered: `www.pixelmator.com`.
- Section 1 and section 2 still name `pixelmator.com` as they were written in the sprint. The allowlist now holds `www.pixelmator.com`.
- Not changed in this loop (outside the requested scope):
  - In `tools/check-site.mjs`, `VIDEO_TEXT` is `/.(md|...)$/`. It has the same kind of missing backslash as DEF-2, but it has no visible effect, because any character before the extension still matches.
  - Mac-only packs that use `backspace` still read "Backspace" (a Mac keyboard says "Delete").

## Fix loop 2

Source: [sprint-4-workflow-queue-test-report.md](../04-testing/sprint-4-workflow-queue-test-report.md) (targeted QA: workflow/queue content and `catalog.yml`), issue drafts in [sprint-4-workflow-queue-issues.md](../04-testing/sprint-4-workflow-queue-issues.md). Branch `sprint/4`, 2026-12-05. Nothing pushed, merged or tagged.

### Fixes

| Defect | Commit | Change | Files |
|---|---|---|---|
| (QA artefacts) | `bf453f2` | The QA report, the issue drafts and `tests/sprint4-workflow-queue-qa.test.mjs` committed as delivered (6 `todo` tests) | `docs/04-testing/sprint-4-workflow-queue-*.md`, `tests/sprint4-workflow-queue-qa.test.mjs` |
| WQ-6 (Low) | `9500682` | The guide intro now sends the feature map to `index.html#map` and calls the features page the searchable version of the guide | `docs/feature-guide.md:5` |
| WQ-7 (Medium) | `30f153f` | `officialPacks()` keeps packs with `official !== false`; `comparePackList` and `renderPackList` use it, so a community pack is neither required nor accepted in the guide table. `comparePackList` takes a `source` label for its messages | `tools/lib/guide-packs.mjs:53-81`, `tests/guide-packs.test.mjs` |
| WQ-1 (Medium), WQ-2 (Low), WQ-3 (Low) | `deedabc` | Push step: commit, then up to 5 attempts of `push`; on rejection `fetch` + `rebase` onto `origin/main`; if the rebase conflicts (catalog.json changed on main too) abort, reset to `origin/main`, rebuild with `node tools/build-catalog.mjs` and commit again (or stop if already current); after 5 failures it reports an error and exits 1. The token is still a per-command `extraheader`, masked, never persisted; the fetch uses the same header. Header comment rewritten (one pending run per group, older pending runs superseded, each run checks out the tip of main, push retries handle races, WQ-4 bypass note). Paths filter is now `tools/lib/**` instead of three named lib files | `.github/workflows/catalog.yml:6-22, 28, 51-85`, `tests/integration/base-tools-cli.test.mjs` (SEC-5 test) |
| WQ-4 (Medium, needs maintainer confirmation) | `375efc8` (+ header in `deedabc`) | Documented that `github-actions` must be on main's bypass list for the direct push, how to configure it (ruleset bypass list), what to do if the bot cannot be added (GitHub App / deploy key, or a bot PR: both need a workflow change), and how to verify it. No switch to a PR flow | `CONTRIBUTING.md:98-109`, `.github/workflows/catalog.yml:19-22` |
| WQ-5 (High) | `39c1d87` | New `sourceCatalog(base)` in build-catalog builds the catalogue from `packs/` in memory (no writes; null when there is no `packs/`). check-site's guide pack-list check and sync-facts' derived counts (`packCount`, `macPackCount`, `windowsPackCount`) use it, so neither depends on the post-merge `catalog.json`. A tree without `packs/` (site-only copy) still reads `catalog.json`; unreadable pack sources are a failure, with no fallback. CONTRIBUTING's two rules now agree (guide row and sync-facts in the PR, `catalog.json` left to the bot; the generator flow is covered) | `tools/build-catalog.mjs:122-133`, `tools/check-site.mjs:82-98`, `tools/sync-facts.mjs:27-39`, `tools/lib/guide-packs.mjs:1-13`, `CONTRIBUTING.md:92, 180`, `tests/integration/site-copy.mjs` (`makeSite({ packs })`), `tests/guide-packs.test.mjs` |

**Why sync-facts changed too (WQ-5).** The QA repro covers only the guide row. But the stamped counts had the same flaw: they were derived from `catalog.json`. A pack PR could not update them, and after the bot rebuilt the catalogue, the next site PR failed with `data-fact "packCount" shows 61, expected 62`. Both checks now read `packs/`.

**Test changes beyond removing `todo`.**
- WQ-5: the original repro used a site copy without `packs/` or `assets/` (so check-site failed on images too) and did not add a pack. It now adds a real pack (a copy of Ableton Live) to a copy with `packs/` and `assets/`. Four tests cover it: (1) the PR that follows CONTRIBUTING passes and leaves `catalog.json` alone; (2) a PR that forgets the row, then the counts, fails and names the fix; (3) main stays green after the bot rebuild; (4) a community pack needs no row.
- WQ-1 adds a conflict-path test (catalog.json changed on main as well) and a static test: the loop is bounded and the token appears only as a masked header.
- The push-step tests now run under `bash -eo pipefail`, like GitHub's run shell.
- WQ-3 now walks build-catalog's imports transitively and matches them against the path globs.

### Results

- Full suite `node --test "tests/**/*.test.mjs"`: **416 tests, 413 pass, 0 fail, 3 skipped (SEC-9/SEC-10 file symlinks on Windows), 0 todo**, exit 0 (before: 407 / 398 pass / 3 skipped / 6 todo).
- `tests/sprint4-workflow-queue-qa.test.mjs`: 24 tests, 24 pass, 0 todo.
- Tool checks, all exit 0:
  - `check-site` (with the 15 accepted release-blocker warnings);
  - `sync-facts --check`, `sync-layout --check`;
  - `build-catalog --check` and `--validate` (61 packs);
  - `icon-coverage`;
  - `check-pack-changes --base main`.
- `check-site --release` exits 1 by design. The release blockers are unchanged from before this loop.

### Notes and items for the maintainer

- **WQ-4 needs confirmation.** The branch-protection settings of the GitHub repository cannot be checked from here. Confirm that `main` has a ruleset whose bypass list includes the GitHub Actions app. If the bot cannot be added there, the direct push cannot work, and the rebuild needs a GitHub App token, a deploy key or a bot PR (a reviewed workflow change). The 2026-11-29 smoke test saw no rebuild commit on `main`, which fits a refused push.
- The catalog.yml conflict path rebuilds with the `tools/build-catalog.mjs` of the new tip of `main`. That code has already been merged, so it is the same trust level as the first build in the job.
- After a clean rebase, the push step does not rebuild. If another pack change landed meanwhile, that merge queued its own catalog run, and that run rebuilds from the new tip.
- Retry sleeps total at most 15 s, well inside the 10-minute job timeout.
- A pack submitted only through the generator's upload button now fails "Site checks" until someone adds the guide row and the counts. This is intended: it fails on the PR, not on main. CONTRIBUTING says a maintainer adds them before merging.

## Fix loop 3 (2026-12-11): WQ-8 to WQ-10

- **WQ-8:** the derived pack counts (`tools/lib/facts.mjs`) include official packs only, so they match the guide table and a community pack PR needs no page change.
- **WQ-9:** the catalog push step retries only when `main` has moved. A refusal with `main` unchanged fails at once and points to the branch-protection bypass. No rebase after the fifth attempt.
- **WQ-10:** `validate.yml` and `site.yml` no longer have a `paths` filter, so both can be required checks. CONTRIBUTING names them `validate` and `site`.

Tests: the full run had 428 tests, 421 pass, 3 skipped and 4 failures. Two failures were assertions on the removed `paths` filters (updated). Two were Windows `EPERM` errors while deleting the temporary browser profile in `tests/e2e/content.test.mjs` and `download.test.mjs`. All four files pass when re-run on their own; the full suite was not re-run after that, and the full run did not exit before its 540 s limit. All tool checks exit 0. WQ-4 still needs the maintainer. Done without the sprint-developer and qa-tester agents, so there is no independent re-test.
