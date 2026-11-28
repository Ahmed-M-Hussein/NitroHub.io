# Sprint 3 development report: "Mac apps get packs"

| Field | Value |
|---|---|
| Sprint | 3 (20 points), `docs/02-stories/sprint-plan.md` revision 2 |
| Branch | `sprint/3`, from the `sprint/2` tip `95660b7` (v0.2.0 prepared, awaiting deploy). Not pushed, not merged |
| Dates | 2026-11-28 to 2026-11-29 |
| Result | 5 of 5 stories done. 5 wave 1 packs published and CapCut excluded with a documented reason. The catalogue goes from 50 to 55 packs (Mac: 26 to 31) |

## 1. Stories

| Story | Pts | Status | Commit(s) |
|---|---|---|---|
| US-33 Apply the 13 categories and tags | 3 | Done | `ca8b42e` |
| US-32 Pack compatibility check before each catalogue release | 2 | Done (the tool and checklist). The Sprint 3 record is committed with every result `pending`: the maintainer has to run the check (see section 7) | `a39995e`, `8e6b3be` |
| US-42 Wave 1: Final Cut Pro and iMovie | 5 | Done | `3fcd3c8` |
| US-43 Wave 1: After Effects and CapCut | 5 | Done: After Effects is published, CapCut is excluded with a reason | `fe3eeda` |
| US-44 Wave 1: Lightroom Classic and Affinity Photo | 5 | Done | `ff226c4` |

**Merge order (SEC-1).** CI validates a pull request with the base branch's rules and vocabularies (`CATEGORIES` in `tools/lib/pack-meta.mjs`, `packs/tags.json`, `packs/source-domains.json`). The new categories, the 9 new tags and the new hosts `support.apple.com` and `affinity.help` therefore only take effect after they reach `main`. Land the work in this order:
1. US-33 (`ca8b42e`), which also carries the vocabulary for the packs.
2. US-32.
3. The pack stories (US-42, US-43, US-44).

A single pull request for the whole branch would fail the "Validate packs" job: the base copy of the tools rejects the new categories and hosts.

## 2. What changed, per story

### US-33: 13 categories and tags (BR-18, D-10, D-11, OI-4 accepted)
- `tools/lib/pack-meta.mjs`: `CATEGORIES` is now the 13 approved categories (frozen). "Community" is removed (D-11).
- `generator.js`: offers the same 13 categories with card icons. Only existing icon values are used.
- All 50 meta files now use the BR-18 category and have 2 tags.
  - Teams moves to Communication.
  - Cursor moves to Development and is tagged `ai`.
  - Blender moves to Game development and 3D.
  - The Windows tools packs move to System tools.
- `packs/tags.json`: 9 new tags (animation, beginner-friendly, color-grading, monitoring, motion-graphics, music, photography, recording, ui-design).
- `packs/source-domains.json`: added `affinity.help` and `support.apple.com`.
- `tools/quality-baseline.json`: the 50 `tags-min` entries are fixed and removed by the ratchet (217 to 167 entries).
- The marketplace already builds its category chips from `catalog.json`, so it needs no change. A test guards against hard-coded category names.
- `CONTRIBUTING.md` has a new "Categories and tags" section, including the vocabulary-first rule.
- Files: `tools/lib/pack-meta.mjs`, `generator.js`, `packs/*.meta.json` (50), `packs/tags.json`, `packs/source-domains.json`, `tools/quality-baseline.json`, `catalog.json`, `CONTRIBUTING.md`, `tests/categories.test.mjs` (new). Older tests that hard-coded 50 packs, the old categories or the 217-entry baseline now derive these values: `tests/helpers.mjs` (`packCount()`), `pack-meta`, `verification`, `regular-files`, `integration/catalog-cli`, `integration/validate-workflow`.

### US-32: compatibility check (BR-32, NFR-13, R-9)
- `docs/pack-release-checklist.md`: who runs the check, when, and in which four released apps (Mac agent, Windows agent, iOS app, Android app). It has the steps, a record template, the hold rule and how to copy the results into the release note.
- `tools/check-pack-compat.mjs --base <last release> --record <file> [--markdown]`, with the rules in `tools/lib/pack-compat.mjs`:
  - It lists the packs that were added or whose pack file changed since the base. Metadata-only changes need no import but may be listed as a sample.
  - It requires `pass`, `fail` or `pending` for all four apps for each of those packs.
  - It holds the release (exit 1) on any `fail` or `pending` result, or on a missing pack.
  - Once any result is recorded, it requires `date`, `checkedBy` and the four app versions.
  - `--markdown` prints the table for the release note.
- `docs/06-release/pack-compat-sprint-3.json`: the record for this sprint's five added packs, all `pending`.
- `CONTRIBUTING.md` has a new "Catalogue releases" section.
- This check is deliberately not in pull request CI, because it needs the maintainer's devices.
- Files: `docs/pack-release-checklist.md`, `tools/check-pack-compat.mjs`, `tools/lib/pack-compat.mjs`, `docs/06-release/pack-compat-sprint-3.json`, `tests/pack-compat.test.mjs`.

### US-42, US-43, US-44: wave 1 packs (BR-21)
- New packs: `packs/{finalcutpro,imovie,aftereffects,lightroomclassic,affinityphoto}.nitrohub-pack.json` and `.meta.json`.
  - `pack-schema.js` is unchanged.
  - Each meta file has tags, version 1.0.0, added and updated dates, sources and assumptions.
  - No meta file has a `verification` record, so the catalogue derives "schema-validated".
- `packs/changelog.json`: one `added` 1.0.0 entry per pack. A new optional `excluded` list holds CapCut (see US-43).
- `tools/lib/pack-changes.mjs` (`validateExclusions`) and `tools/build-catalog.mjs`: exclusion records are validated, and an app cannot be both published and excluded.
- `tools/icon-coverage.mjs` (new): regenerates `docs/control-icon-coverage.json` from `packs/`. `--check` fails on drift or on an unregistered icon, and the test suite runs it.
  - The tool reproduced the existing 853 entries byte for byte before any pack was added.
  - The record now has 1038 entries, all registered.
- `docs/control-pack-review.md` and `.json`: one review row per new pack.
- The derived counts are re-stamped by `tools/sync-facts.mjs` in `index.html` and `docs/feature-guide.md`: 55 packs, 31 with Mac.
- Tests: `tests/wave1-packs.test.mjs` (new). The snapshot counts in `site-check`, `integration/facts-cli` and `integration/site-check-cli` now derive from `packs/`.

## 3. Packs: control counts, sources and assumptions

All packs are **schema-validated only**. None is "Tested in app": that needs the maintainer, and Final Cut Pro, After Effects, Lightroom Classic and Affinity Photo are paid apps. All bindings use only the `primary`, `alt` and `shift` modifiers. Pack format constraint C3 means a pack cannot send the Mac Control key, so every Control-key shortcut is left out.

| Pack | Category | Platforms | Meaningful top-level controls (gate: 8 or more) | Shortcuts incl. nested and bindings | Source (in meta) |
|---|---|---|---|---|---|
| finalcutpro | Video editing | mac | 24 | 36 | https://support.apple.com/guide/final-cut-pro/welcome/mac |
| imovie | Video editing | mac | 15 | 15 | https://support.apple.com/guide/imovie/welcome/mac |
| aftereffects | Video editing | windows, mac | 22 | 38 | https://helpx.adobe.com/after-effects/using/keyboard-shortcuts-reference.html |
| lightroomclassic | Design and photo | windows, mac | 21 | 35 | https://helpx.adobe.com/lightroom-classic/help/keyboard-shortcuts.html |
| affinityphoto | Design and photo | windows, mac | 17 | 27 | https://affinity.help/photo2/en-US.lproj/index.html |
| capcut | Video editing (planned) | (not published) | Excluded | - | none could be cited |

Assumptions recorded in each meta file (summary):
- **Final Cut Pro:**
  - Version 10.6 or later (including 11) with the default command set; the app must be focused.
  - Left out because they need the Control key: render, and the browser, inspector and timeline index toggles.
- **iMovie:** iMovie 10 with its default shortcuts; the app is focused with a project open. Control-key shortcuts are left out.
- **After Effects:**
  - Version 2024 or later with the defaults; the Timeline panel must be active for layer and time shortcuts.
  - Ctrl maps to Command and Alt to Option, so no `macKeys` overrides are needed (none of the bindings differ).
  - Zoom uses the main keyboard; there are no numeric keypad bindings, so no RAM preview.
- **Lightroom Classic:**
  - Version 13 or later with the defaults; the Library or Develop module must be open.
  - The Remove tool was called Spot Removal before version 13; both use Q.
- **Affinity Photo:**
  - Affinity Photo 2 (version 2) in the Photo persona.
  - Not checked against Affinity Photo 1 or the later all-in-one Affinity app.
  - Redo is left out because its default differs by platform.
  - This assumption covers the US-44 "version-specific shortcut" scenario.

Where I was not confident of a default binding, I left it out:
- Final Cut Pro: color board.
- iMovie: crop, voiceover and markers.
- After Effects: easy ease (F9) and fit composition.
- Affinity Photo: clone, healing, swap colors and redo.

**Source caveat.** I had no web access, so every binding comes from well-known default vendor shortcuts. The Adobe URLs are the vendors' keyboard-shortcut pages. For Apple and Affinity, I could not confirm the deep-link IDs of the "Keyboard shortcuts" chapters, so the meta files cite the user-guide root on the same host and name the chapter in the assumptions. The maintainer should replace them with the exact chapter URLs. That is a display-field change, so it needs a version bump to 1.0.1 and a change note. If made before the first merge, it needs neither.

**CapCut, excluded (US-43 "App excluded with reason", BR-21).** I could not cite official vendor documentation of CapCut desktop shortcuts for 8 meaningful controls (BR-19), and CapCut changes its desktop shortcuts between frequent releases. The exclusion is recorded in `packs/changelog.json` → `excluded` with the app, the reserved pack id `capcut`, the story, the date and the reason. A test counts it as "excluded with a documented reason". This is also descoping option (c) in the sprint plan.

## 4. Acceptance criteria and how they are automated

| Scenario | Automated by |
|---|---|
| US-33 Every pack is mapped as approved | `tests/categories.test.mjs`: the BR-18 table against `catalog.json`, 2 or more tags from `tags.json`, and the notable moves |
| US-33 Category size rule | Quality gate `category-size` (no failure, no baseline entry) plus the test |
| US-33 Unknown tag rejected ("misc-stuff") | Unit test and CLI test: the failure names the tag |
| US-32 Release is checked | `tests/pack-compat.test.mjs`: every changed pack has a result for mac, windows, ios and android, and missing packs or targets are errors |
| US-32 Import failure blocks the release | The same file (library and real-git CLI): a Windows `fail` returns exit 1, "Release held ... revert or fix" |
| US-42 Published Mac-only packs | `tests/wave1-packs.test.mjs`: Video editing, `[mac]`, no `platformNote` |
| US-42 Pack below the minimum | The same file: an iMovie draft with 7 controls fails `min-controls`, a duplicate tile does not count, and an approved justification passes |
| US-43 Both platforms covered | The same file: mac and windows, and `macKeys` is absent because no binding differs (stated in the assumptions) |
| US-43 App excluded with reason | The same file: CapCut is in `excluded` with a reason, is not in the catalogue, and the BR-21 count passes |
| US-44 Published in Design and photo | The same file |
| US-44 Version-specific shortcut | The same file: the Affinity Photo 2 version is stated in the assumptions |
| Common wave 1 acceptance (format v2, US-27 fields, gate, sources on the allowlist, registered icons, BR-18 category, 1.0.0 with an "added" note) | A table-driven test per published pack, plus `node tools/icon-coverage.mjs --check` |

These are judgement calls, not automated:
- whether each control is "meaningful"
- whether the bindings are correct in the real apps

The maintainer's review and the US-32 import check cover them.

## 5. Tests and checks

| Command | Result |
|---|---|
| `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/*.test.mjs" "tests/integration/*.test.mjs"` | 256 tests: 254 pass, 0 fail, 2 skipped (the existing file-symlink tests; Windows does not let this user create file symlinks) |
| `node --test "tests/e2e/*.test.mjs"` (headless Edge) | 24 tests: 24 pass |
| Total | 280 tests, 278 pass, 2 skipped (baseline at the start of the sprint: 241, 239 pass, 2 skipped) |
| `node tools/build-catalog.mjs --check` | Pass. 55 packs; quality gate passes with 167 known failures (was 217) |
| `node tools/icon-coverage.mjs --check` | Pass. 1038 controls and bindings in 55 packs, all registered |
| `node tools/sync-facts.mjs --check`, `node tools/sync-layout.mjs --check`, `node tools/check-site.mjs` | Pass (the 15 release-blocker warnings are unchanged from Sprint 2) |
| `node tools/check-pack-changes.mjs --base sprint/2 --author Ahmed-M-Hussein` | Pass |
| `node tools/check-pack-compat.mjs --base sprint/2 --record docs/06-release/pack-compat-sprint-3.json` | Exit 1, as intended: release held, 20 results pending |

Line coverage of new and changed code:

| File | Line coverage |
|---|---|
| `tools/lib/pack-compat.mjs` | 100% |
| `tools/check-pack-compat.mjs` | 100% |
| `tools/icon-coverage.mjs` | 100% |
| `tools/lib/pack-changes.mjs` | 100% |
| `tools/lib/pack-meta.mjs` | 100% |
| `tools/build-catalog.mjs` | 100% |
| All files | 98.48% |

No dependencies were added and nothing was downloaded.

## 6. How to run locally

```bash
node tools/build-catalog.mjs            # validate, run the quality gate, rewrite catalog.json
node tools/icon-coverage.mjs            # refresh docs/control-icon-coverage.json after a pack change
node tools/sync-facts.mjs               # re-stamp derived pack counts into pages
node tools/check-site.mjs
node --test "tests/**/*.test.mjs"       # e2e needs Microsoft Edge or Chrome installed
node tools/check-pack-compat.mjs --base 95660b7 --record docs/06-release/pack-compat-sprint-3.json --markdown
```

## 7. Blockers, limitations and tech debt

1. **The US-32 import check has not been run (release blocker for the Sprint 3 catalogue release).** The maintainer needs to:
   - import the five packs in the released Mac agent, Windows agent, iOS app and Android app;
   - fill in `docs/06-release/pack-compat-sprint-3.json`;
   - paste the `--markdown` table into the release note.
   
   OI-9 is still open, but the design does not depend on it.
2. **The merge order matters (SEC-1).** See section 1.
3. **Source URLs for Apple and Affinity** point to the user-guide root; the maintainer should confirm the exact chapter links (see section 3).
4. **The feature guide still lists CapCut, Pixelmator Pro and GIMP as packs.** The derived counts are consistent (55 and 31), but the prose list is aligned in US-46 (Sprint 4). It must then drop CapCut, or name it as excluded.
5. **Older QA tests hard-coded the catalogue snapshot** (50 packs, 26 Mac, 217 baseline entries, `Gaming and chat`). They now derive these values from `packs/`, so later pack stories will not break them.
6. **Pack card icons for existing packs were not changed** (for example, Teams still uses `document`). Changing them is a visible change and is better done with US-31 or BR-24 (logos). No logo assets were added (BR-24 is a later sprint).
7. **A test run of mine is still running (PID 35968).** A full-suite run started at 22:48 hung in `tests/e2e/download.test.mjs`. The run that hung was probably competing with the two other test runs still active, PIDs 28180 and 29592, which I left alone as instructed. I could not stop PID 35968 because the permission system denied the kill. Rerunning e2e on its own later passed 24 of 24. The maintainer can end PID 35968 safely.

## 8. Questions for the stakeholder or maintainer

1. Do you accept the exclusion of CapCut? The alternative is that the maintainer supplies an official CapCut shortcut source, and the pack is built in Sprint 4.
2. Can you confirm or replace the Apple (Final Cut Pro, iMovie) and Affinity chapter URLs?
3. Affinity Photo 2 is targeted. Should a pack for the new all-in-one Affinity app follow later?
4. US-32: which app versions count as "latest released" for the Sprint 3 check (D2)?

## Fix loop 1

The fixes for the Low and Info items from the QA report (`docs/04-testing/sprint-3-test-report.md`, PASS) and the security report (`docs/05-security/sprint-3-security-report.md`, APPROVED). Branch `sprint/3`. Nothing was pushed.

### Commits

| Commit | Item | Summary |
|---|---|---|
| `d867981` | DEF-3 | Marketplace detail dialog: friendly key names, and modifiers that match the pack's platforms |
| `472f5d5` | DEF-2 | Final Cut Pro, iMovie and Affinity Photo cite the keyboard-shortcut chapter |
| `06197f5` | DEF-1 | Reject future `added`, `updated` and exclusion dates |
| `ffcdcd6` | SEC-10 | `icon-coverage.mjs` reads and writes only regular files |
| `b7d1174` | SEC-11, SEC-12, SEC-13 | Gate hardening: an append-only `excluded` list, escaped log output, and no option-like `--base` refs |
| `46a8c5a` | QA observation 2 | Clearer icons for After Effects "Shape" and Affinity Photo "Erase brush" |

SEC-11, SEC-12 and SEC-13 share one commit because they change the same lines in `tools/check-pack-changes.mjs`, `tools/check-pack-compat.mjs` and `tools/lib/pack-changes.mjs`.

### What changed

- **DEF-2.** The three meta files now cite:
  - https://support.apple.com/guide/final-cut-pro/keyboard-shortcuts-ver90ba5929/mac
  - https://support.apple.com/guide/imovie/keyboard-shortcuts-movd9d8f91e8/mac
  - https://affinity.help/photo2/en-US.lproj/pages/Workspace/shortcuts.html

  The orchestrator verified these URLs. `support.apple.com` and `affinity.help` are exact-host entries in `packs/source-domains.json`, so any path on those hosts is accepted and the allowlist did not change. A test checks the three URLs against the real allowlist. `docs/control-pack-review.md` and `.json` and `catalog.json` were updated to match.

  **Versions.** The packs stay at 1.0.0. The US-30 rules in `check-pack-changes` compare against the base branch (`main`). None of the five wave 1 packs is on `main`, so for the gate each one is a new pack that needs only a version, an `added` date and an "added" change note, and all three are present. A bump to 1.0.1 is needed only after a pack has been published. `node tools/check-pack-changes.mjs --base main` passes. The US-32 compatibility record lists them as `added` at 1.0.0, and that also does not change.
- **DEF-1.** `isFutureDate(value, now)` (`tools/lib/pack-meta.mjs`) treats a date as in the future when it is later than today (UTC) plus one day. The one day allows for time zones. `validateMeta` rejects a future `added` or `updated` ("must not be in the future"). `validateExclusions` and `validateChangelog` reject a future exclusion `date`. "Today" can be injected for tests (`ctx.now`, and a `now` argument). Test fixtures that used December 2026 for `added`/`updated` now use November 2026 dates. Changelog entry dates and "Tested in app" dates are not checked, because the task did not ask for them.
- **DEF-3.** In `marketplace.js`, `keyText(item, platforms)` maps key tokens to readable names ("[", "]", "'", "\\", ";", "`", "-", "=", ",", ".", "/", Esc, Page Up, ↑ and so on; F-keys in capitals). It shows the modifiers of the pack's platforms:
  - Mac only: ⌘ ⌥ ⇧, using `macKeys` when present
  - Windows only: Ctrl, Alt, Shift
  - Both platforms: Ctrl/⌘, Alt/⌥, Shift

  The fix is central, so every pack benefits, Photoshop included. The text is still set with `textContent`. `pack-schema.js` did not change (OI-9).
- **SEC-10.** `icon-coverage.mjs` calls `packsFolderProblems` before it reads any pack. The record path must be a regular file or missing, otherwise the tool refuses it with `notRegularMessage` (exit 1). `coverage()` also throws on a link or folder under `packs/`.
- **SEC-11.** `checkChangelogAppendOnly` compares the `excluded` list with the base as well. An entry cannot be edited. It can be removed only by the pull request that publishes that pack id (`addedPacks(base, head)`). Without that exception, publishing an excluded app would be impossible, because `build-catalog` rejects an id that is both published and excluded.
- **SEC-12.** New helpers in `tools/lib/pack-meta.mjs`:
  - `quote` (JSON.stringify)
  - `plain` (a token such as an id or version prints as it is; anything else is JSON-quoted)
  - `keyPath` (`at.key` for a plain key, otherwise `at["<JSON-quoted key>"]`)
  - `oneLine` (escapes control characters and U+2028/U+2029)

  Every "is not a known field" message now uses them, in `pack-changes.mjs`, `pack-compat.mjs` (including the `--markdown` table cells) and `pack-meta.mjs`. So do the echoed values: tags, sources, author, versions, platform, level, the baseline rule (`quality.mjs`), the `facts.mjs` URLs and fact names, and `packs/<name>` in `regular-file.mjs`. As a second layer, every error and warning line printed by `build-catalog`, `check-pack-changes`, `check-pack-compat`, `icon-coverage`, `check-site` and `sync-facts` goes through `oneLine`. Messages for normal input are unchanged.
- **SEC-13.** `refError(ref)` refuses a missing ref or one that starts with "-". `check-pack-compat` exits 2 with the usage line, and `check-pack-changes` exits 2. `packsAt` and `showAt` throw on such a ref, and git also gets `--end-of-options` before the ref (`ls-tree`, `show`).
- **Icons.** After Effects "Shape" now uses `select` (▱), the icon the Figma and Illustrator shape tools use. Affinity Photo "Erase brush" now uses `brush`, as the Photoshop "Eraser" does. Both packs are unreleased and stay at 1.0.0. `catalog.json` and `docs/control-icon-coverage.json` were regenerated, and `icon-coverage --check` passes.

### Tests and checks (fix loop 1)

| Command | Result |
|---|---|
| `node --test "tests/*.test.mjs" "tests/integration/*.test.mjs"` | 290 tests: 287 pass, 0 fail, 3 skipped (the file-symlink tests: the two existing ones plus the new SEC-10 one; Windows does not let this user create file symlinks. The directory-junction variants run) |
| `node --test "tests/e2e/*.test.mjs"` (headless Edge, bounded waits) | 33 tests: 33 pass |
| `build-catalog --check` and `--validate`, `icon-coverage --check`, `check-site`, `sync-facts --check`, `sync-layout --check`, `check-pack-changes --base main` | All exit 0 |
| `check-pack-compat --base 95660b7 --record docs/06-release/pack-compat-sprint-3.json` | Exit 1, by design: the record is still `pending` (SEC-14) |

New tests: `tests/sprint3-fixes.test.mjs` (DEF-1, DEF-2, SEC-10 to SEC-13) and `tests/e2e/key-labels.test.mjs` (DEF-3; it also checks every pack in the catalogue for raw key tokens).

### Still open

- SEC-14: the maintainer must record `pass` on all four apps before the merge to `main`.
- The section 7 item 3 and section 8 question 2 about the Apple and Affinity URLs are resolved by DEF-2.
- Changelog entry dates and "Tested in app" dates are still not checked against the clock (not in scope).
