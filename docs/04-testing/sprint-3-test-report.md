# Sprint 3 test report: "Mac apps get packs"

| Field | Value |
|---|---|
| Sprint | 3 (US-33, US-32, US-42, US-43, US-44; 20 points), `docs/02-stories/sprint-plan.md` revision 2 |
| Date | 2026-11-29 |
| Branch / code under test | `sprint/3` at `ee34cef` (commits `ca8b42e..ee34cef` on `95660b7`, the `sprint/2` tip) |
| Inputs | `docs/02-stories/backlog.md`, `definition-of-done.md`, `sprint-plan.md`, `docs/03-development/sprint-3-report.md`, `docs/pack-release-checklist.md`, `docs/01-brd/BRD.md` (BR-18, BR-21) |
| Environment | Windows 11, Node 26.13.0 (CI uses Node 22), Microsoft Edge (headless) for the browser tests. No dependency installed, nothing downloaded |
| **Verdict** | **PASS**. All 11 acceptance scenarios and the common wave 1 acceptance pass. There are no Critical or High defects. Line coverage is 98.48% overall and 100% on every new or changed tool file, above the DoD threshold of 80%. Three Low defects are open; see section 4 |

## 1. What QA added

All new files are under `tests/`. No production file was changed.

| File | Tests | What it covers |
|---|---|---|
| `tests/sprint3-qa.test.mjs` | 18 | For each of the 5 new packs: no key combination bound twice, no repeated label, only `primary`/`alt`/`shift` modifiers on every platform (the developer's test covered Mac-only packs only), 8 or more meaningful controls. Sources are https on the app vendor's own host (Apple, Adobe, Affinity). The launcher `appName` is one of the meta `match` names. A QA-reviewed table of 91 vendor anchor bindings, so a change to a well-known default must be deliberate. Derived counts (55, 31) agree across `packs/`, `catalog.json`, `index.html` and the feature guide, and no page still says "50 packs" or "26 with Mac". Every one of the 13 categories has 2 or more packs. CapCut is the only exclusion, its id is reserved (no pack or meta file), it is not in the catalogue, and its date is not in the future |
| `tests/e2e/sprint3-marketplace.test.mjs` | 5 | Browser tests, bounded waits: the category chips are "All" plus the 13 BR-18 categories (no "Community", no "Gaming and chat") and each chip filters to its own packs. The 5 new packs show in the right category with "Mac only" or "Mac and Windows" and never "Windows only". The Mac filter shows 31 packs including all 5; the Windows filter hides Final Cut Pro and iMovie. A search for "capcut" shows the empty state; the new packs are found by name. Each new pack's detail dialog validates the pack in the browser and renders 8 or more tiles, the right meta line and a well-formed install link, with no page errors. The home page shows 55 packs in EN, FR and AR |

## 2. Test plan (acceptance criteria to automated tests)

| US | Scenario | Test file::name | Pass/Fail |
|---|---|---|---|
| US-33 | Every pack is mapped as approved | `tests/categories.test.mjs::Scenario: Every pack is mapped as approved (category equals BR-18, 2 or more tags from tags.json)` (QA cross-checked its table against BRD BR-18: identical); `tests/e2e/sprint3-marketplace.test.mjs::US-33 (rendered): the category chips are All plus the 13 BR-18 categories; each chip filters to its packs` | Pass |
| US-33 | Category size rule | `tests/categories.test.mjs::Scenario: Category size rule (no category has fewer than 2 packs)`; `tests/sprint3-qa.test.mjs::QA categories: every one of the 13 categories has 2 or more packs and every pack uses one of them`; gate rule `category-size` (no baseline entry) | Pass |
| US-33 | Unknown tag rejected ("misc-stuff") | `tests/categories.test.mjs::Scenario: Unknown tag rejected ("misc-stuff" fails naming the tag)` | Pass |
| US-32 | Release is checked | `tests/pack-compat.test.mjs::Scenario: Release is checked (each changed pack has a result for Mac, Windows, iOS and Android)`; `::the Sprint 3 record lists every pack added since v0.2.0 (sprint/2 tip) with a result for all four apps` | Pass |
| US-32 | Import failure blocks the release | `tests/pack-compat.test.mjs::Scenario: Import failure blocks the release (one pack fails in the Windows agent)`; `::CLI: a failed import or a pending result holds the release (exit 1)` | Pass |
| US-42 | Published Mac-only packs | `tests/wave1-packs.test.mjs::US-42 Scenario: Published Mac-only packs (Video editing, platforms [mac], no "Windows only" note)`; `tests/e2e/sprint3-marketplace.test.mjs::US-42/43/44 (rendered): the five wave 1 packs show in their category with the right platform label` | Pass |
| US-42 | Pack below the minimum | `tests/wave1-packs.test.mjs::US-42 Scenario: Pack below the minimum (an iMovie draft with 7 meaningful controls fails until enriched or justified)` | Pass |
| US-43 | Both platforms covered (After Effects, macKeys where bindings differ) | `tests/wave1-packs.test.mjs::US-43 Scenario: Both platforms covered (...)`; QA review in section 2.1 confirms no After Effects binding differs between Windows and Mac | Pass |
| US-43 | App excluded with reason (CapCut) | `tests/wave1-packs.test.mjs::US-43 Scenario: App excluded with reason (...)`; `::BR-21 count: each Sprint 3 wave 1 app is published or excluded with a documented reason`; `tests/sprint3-qa.test.mjs::QA CapCut exclusion: ...`; `tests/e2e/sprint3-marketplace.test.mjs::US-43 (rendered): CapCut is not offered; searching for it shows the empty state` | Pass |
| US-44 | Published in Design and photo | `tests/wave1-packs.test.mjs::US-44 Scenario: Published in Design and photo (...)`; `tests/e2e/sprint3-marketplace.test.mjs::US-42/43/44 (rendered): the five wave 1 packs show ...` | Pass |
| US-44 | Version-specific shortcut | `tests/wave1-packs.test.mjs::US-44 Scenario: Version-specific shortcut (the supported Affinity Photo version is stated in assumptions)` | Pass |
| US-42 to US-44 | Common wave 1 acceptance: format v2 plus meta with US-27 fields, gate with 8 or more meaningful controls, all platforms with official sources, registered icons, BR-18 category with 2 or more tags, 1.0.0 with an "added" note | `tests/wave1-packs.test.mjs::<story> <name>: published with the common wave 1 acceptance` (5 tests); `tests/sprint3-qa.test.mjs::QA <id>: ...` (15 tests); `tests/e2e/sprint3-marketplace.test.mjs::US-42/43/44 (rendered): each wave 1 detail dialog validates the pack and renders its controls`; `node tools/icon-coverage.mjs --check` | Pass |

### 2.1 Pack content review (QA, by hand, against well-known vendor defaults)

Every binding of the 5 new packs was reviewed against the app's documented default shortcuts (Windows notation; `primary` is Ctrl on Windows and Command on Mac). The QA anchor table in `tests/sprint3-qa.test.mjs` locks 91 of them.

| Pack | Bindings (incl. nested and control bindings) | Meaningful top-level controls | Duplicates / conflicts | Disallowed modifiers | Bindings that look wrong |
|---|---|---|---|---|---|
| finalcutpro | 38 | 24 | none | none | none. J/K/L, Q/W/E/D edits, A/T/P/R/B/Z/H tools, Cmd+B, Option+[ and Option+], M, N, S, Cmd+R, Shift+Z, Cmd+Shift+F, Cmd+minus/equal, Up/Down edits and Left/Right frames all match the defaults |
| imovie | 16 | 15 | none | none | none. Cmd+B split, Cmd+Option+B detach audio, Option+F freeze frame, Cmd+E share file, Cmd+L loop, Cmd+Shift+F full screen match the defaults |
| aftereffects | 40 | 22 | none | none | none. V/H/Z/W/G/Q/Y/C tools, Ctrl+T type, A/P/S/R/T properties, Ctrl+M render queue, Ctrl+Shift+D split, Ctrl+Shift+C pre-compose, Ctrl+Y solid, Ctrl+Alt+Shift+Y null, Alt+[ and Alt+], [ and ], B/N work area, comma/period zoom, PageUp/PageDown frames match. Ctrl and Alt map to Command and Option, so no `macKeys` is needed |
| lightroomclassic | 35 | 21 | none | none | none. G/E/C/N/D views, 0 to 5 stars, P/X/U flags, 6 to 9 labels, R crop, Q remove, \ before/after, Ctrl+U auto tone, V black and white, Ctrl+Shift+C/V settings, Ctrl+' virtual copy, Ctrl+Shift+I/E import/export, Ctrl+[ and Ctrl+], Z, L match |
| affinityphoto | 28 | 17 | none | none | none. V/B/E/C/W/M/L/I/T/H/Z tools, Ctrl+Shift+N pixel layer, Ctrl+J, Ctrl+G, Ctrl+E merge down, Ctrl+D deselect, Ctrl+Shift+I invert, Ctrl+Alt+Shift+W export, Ctrl+0, Ctrl+1, Tab, [ and ] brush size match the Affinity Photo 2 defaults |

Meta files: all 5 have version 1.0.0, `added` = `updated`, 2 or 3 tags from `tags.json`, sources on allowed hosts (`support.apple.com`, `helpx.adobe.com`, `affinity.help`), assumptions that state the app version, keymap and focus requirement, and no `verification` record, so the catalogue derives `schema-validated`. Each has exactly one `added` 1.0.0 change note dated the same day. `docs/control-pack-review.md` has a row per new pack.

## 3. Results

### 3.1 Totals

| Suite | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| Unit + integration (`node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/*.test.mjs" "tests/integration/*.test.mjs"`) | 274 | 272 | 0 | 2 |
| Browser e2e (`node --test --test-timeout=240000 "tests/e2e/*.test.mjs"`, under a 540 s outer timeout; 13.6 s) | 29 | 29 | 0 | 0 |
| **Total** | **303** | **301** | **0** | **2** |

The 2 skipped tests are the existing SEC-9 file-symlink tests: Windows does not let this user create file symlinks. Developer baseline was 280 (278 pass, 2 skipped); QA added 23.

### 3.2 Coverage (in-process, test helpers excluded)

| File | Line % | Branch % |
|---|---|---|
| `tools/lib/pack-compat.mjs` (new) | 100.00 | 100.00 |
| `tools/check-pack-compat.mjs` (new) | 100.00 | 96.97 |
| `tools/icon-coverage.mjs` (new) | 100.00 | 96.97 |
| `tools/lib/pack-changes.mjs` (changed) | 100.00 | 99.28 |
| `tools/lib/pack-meta.mjs` (changed) | 100.00 | 99.42 |
| `tools/build-catalog.mjs` (changed) | 100.00 | 88.41 |
| **All files** | **98.48** | 92.97 |

`generator.js` (changed: the category list) is browser-only and not instrumented; `tests/categories.test.mjs` checks that it offers the same 13 categories.

### 3.3 Repository checks

| Command | Result |
|---|---|
| `node tools/build-catalog.mjs --check` | Pass. 55 packs; gate passes with 167 known failures (was 217) |
| `node tools/icon-coverage.mjs --check` | Pass. 1038 controls and bindings in 55 packs, all registered |
| `node tools/sync-facts.mjs --check` | Pass (OI-1/OI-2 release-blocker warnings, accepted) |
| `node tools/sync-layout.mjs --check` | Pass |
| `node tools/check-site.mjs` | Pass with 15 release-blocker warnings (unchanged from Sprint 2, accepted) |
| `node tools/check-pack-changes.mjs --base sprint/2 --author Ahmed-M-Hussein` | Pass |
| `node tools/check-pack-compat.mjs --base sprint/2 --record docs/06-release/pack-compat-sprint-3.json` | Exit 1 by design: 20 results pending for the 5 packs (accepted: maintainer import check) |

Derived counts: `catalog.json` 55 packs, 31 with Mac, 53 with Windows. `index.html` and `docs/feature-guide.md` show 55 and 31; the home page renders 55 in EN, FR and AR. Category sizes: Development 11, Design and photo 6, Video editing 5, Communication 5, Office and documents 5, System tools 4, Audio and music 3, Browsers 3, Game development and 3D 3, Notes and tasks 3, Streaming and media 3, AI assistants 2, Gaming 2.

### 3.4 Exploratory checks

Run on throwaway copies of the catalogue (`tests/pack-site.mjs`), never on the working tree.

| Input | Result |
|---|---|
| Repeated tag, upper-case tag, a single tag | Rejected (`must not repeat a tag`, `not a tag slug`, `tags-min`) |
| Category with a trailing space, or "Community" | Rejected (must be one of the 13) |
| Source `http://`, look-alike host `support.apple.com.evil.example`, sub-domain `evil.support.apple.com`, user-info `support.apple.com@evil.example`, empty list | All rejected |
| Platforms `["mac","linux"]` or `[]` | Rejected |
| `updated` before `added` | Rejected |
| `added`/`updated` or the CapCut exclusion `date` set to 2099-01-01 | Accepted (DEF-1) |
| Meta with no `assumptions` | Accepted by `--validate`: no gate rule checks it (US-31 scope; observation 5.1) |
| CapCut exclusion record removed | Accepted: the list is optional. The BR-21 count test then fails, which guards it |
| Duplicate key combination or label inside each new pack | None found |
| Marketplace: search "capcut" | Empty state shown, "0 packs" |
| Marketplace: Mac and Windows filters, each of the 13 chips | Counts and contents correct |

### 3.5 Non-functional requirements (measured locally)

| NFR | Result |
|---|---|
| NFR-1 (smoke) | Existing e2e: download page loads in under 1 s locally (431 ms). `catalog.json` grows from 33.8 KB to 44.4 KB for 5 more packs; the marketplace renders 55 cards and the chip and filter test runs in under 2 s |
| NFR-11 | Existing e2e: no horizontal overflow at 320, 768, 1280 and 2560 px on any page |
| NFR-7 | Chips and platform buttons keep `aria-pressed`; the platform is shown as text ("Mac only"), not by colour |
| NFR-13 | The compatibility check exists and holds the release while results are pending (by design) |

## 4. Defects

No Critical, High or Medium defects. Three Low defects:

### DEF-1 (Low) US-43 / US-27: dates in the future are accepted
- Steps: in a copy of the catalogue, set `packs/changelog.json` `excluded[0].date` to `2099-01-01` (or a meta file's `added` and `updated` to `2099-01-01`), then run `node tools/build-catalog.mjs --validate`.
- Expected: the date is rejected, or at least flagged, because an exclusion or an "added" date cannot be in the future.
- Actual: exit 0. `validateExclusions` (new in Sprint 3) checks that the date is a real calendar date, not that it is not in the future; the meta dates behave the same.

### DEF-2 (Low) US-42 / US-44: Apple and Affinity sources cite the user-guide root, not the keyboard-shortcut chapter
- Steps: open `packs/finalcutpro.meta.json`, `imovie.meta.json`, `affinityphoto.meta.json` → `sources`.
- Expected (BR-19, DoD Pack addendum): every shortcut cites an official vendor source that lists the shortcuts.
- Actual: `https://support.apple.com/guide/final-cut-pro/welcome/mac`, `https://support.apple.com/guide/imovie/welcome/mac` and `https://affinity.help/photo2/en-US.lproj/index.html` are the guide landing pages; the chapter is only named in the assumptions. The host is official and allowed. The developer flagged this (sprint report section 7, item 3). Replace with the chapter URLs (a display-field change: free before the first merge, otherwise version 1.0.1 with a change note).

### DEF-3 (Low) Marketplace: shortcut tiles show raw key tokens and "Ctrl/⌘" on Mac-only packs
- Steps: open `marketplace.html?pack=finalcutpro` (or `lightroomclassic`, `aftereffects`) and expand the tiles.
- Expected: readable keys, for example "⌥+[" for Final Cut Pro "Trim start" and "Ctrl/⌘+'" for Lightroom "Virtual copy"; a Mac-only pack shows Mac modifiers only.
- Actual: `keyText` in `marketplace.js` prints multi-character key names as they are: "Alt/⌥+bracketleft", "Ctrl/⌘+quote", "backslash", "pageup". Final Cut Pro and iMovie show "Ctrl/⌘+B". This is existing behaviour (Photoshop has the same), but the new packs use these keys heavily. Cosmetic; suited to the marketplace stories (US-31 or the detail-page work).

## 5. Observations (not defects)

1. The quality gate has no rule for missing `sources` or `assumptions` (US-31, a later sprint). The 5 new packs have both, and `tests/wave1-packs.test.mjs` checks them.
2. Icon choices that could be clearer: After Effects "Shape" uses `crop`, Affinity "Erase brush" uses `delete`, and Lightroom "Previous / next photo" is a vertical rocker bound to Left/Right. All icons are registered.
3. Redo is omitted from Lightroom Classic and Affinity Photo because the default differs by platform. A `macKeys` override could add it in a later version.
4. Accepted by the caller, not defects: the US-32 record is all `pending` (maintainer import check); `check-pack-compat` exits 1 by design; the OI-1, D1 and OI-2 release-blocker warnings; the feature guide prose still lists CapCut, Pixelmator Pro and GIMP (US-46, Sprint 4); the merge-order constraint (SEC-1: US-33 first, then US-32, then the pack stories).
5. Processes PIDs 28180, 29592 and 35968 (`node.exe`) were still running at the start and end of this test run. QA did not stop them. QA's own browser runs used hard timeouts and finished cleanly.

## 6. Verdict

**PASS.**
- All 11 Gherkin scenarios of US-33, US-32, US-42, US-43 and US-44 and the common wave 1 acceptance are automated and pass (unit, CLI and browser).
- There are no Critical or High defects, and no binding in the 5 new packs looks wrong, conflicts or uses a disallowed modifier.
- Coverage is 98.48% overall and 100% on new and changed tool code (DoD: 80%).
- 303 tests: 301 pass, 0 fail, 2 skipped (environment).

DEF-1 to DEF-3 are Low and do not block. DEF-2 is cheapest to fix before the first merge.
