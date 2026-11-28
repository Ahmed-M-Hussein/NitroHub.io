# Sprint 4 test report: "Wave 1 complete; wave 2 starts"

| Field | Value |
|---|---|
| Sprint | 4 (US-45, US-46, US-31, US-68, US-70; 20 points), `docs/02-stories/sprint-plan.md` revision 2 |
| Date | 2026-11-29 |
| Branch / code under test | `sprint/4` at `3bf7631` (commits `1fff0f6..3bf7631` on `bf3a49b`, the `sprint/3` tip) |
| Inputs | `docs/02-stories/backlog.md`, `definition-of-done.md`, `sprint-plan.md`, `docs/03-development/sprint-4-report.md`, `docs/04-testing/sprint-3-test-report.md`, `docs/control-pack-review.json` and `.md` |
| Environment | Windows 11, Node 26.13.0 (CI uses Node 22), Microsoft Edge (headless) for the browser tests. No dependency installed, nothing downloaded, no process stopped |
| **Verdict** | **PASS**. All 10 Gherkin scenarios and the common pack acceptance pass. No Critical or High defects. Line coverage is 98.59% overall, and 100% on the new `tools/lib/guide-packs.mjs` (DoD: 80%). One Medium and four Low defects are open; see section 4 |

## 1. What QA added

Both files are new and under `tests/`. No production file was changed.

| File | Tests | What it covers |
|---|---|---|
| `tests/sprint4-qa.test.mjs` | 22 | **Binding hygiene, per new pack (6 tests).** No key combination bound twice, no repeated label, and only `primary`/`alt`/`shift`. No combination the OS keeps for itself: on Mac ⌘Tab, ⌘Space, ⌘H, ⌘Q, ⌘M, ⌘\`, ⌥⌘Esc, ⇧⌘3/4/5 and others; on Windows (for GIMP) Alt+Tab, Alt+F4, Ctrl+Esc and others. 8 or more meaningful controls even without counting the app launcher. No pack-file field changes and no `macKeys`.<br>**Sources and metadata (6 tests).** Sources are https on the vendor's own host. The launcher `appName` is a meta `match` name. Exactly one `added` 1.0.0 change note, dated like the meta. A review row in both review files. Assumptions state the focus requirement and the Control/Ctrl handling.<br>**Binding table (6 tests).** A QA-reviewed table of all 136 bindings across the 6 packs. An added or removed binding fails too.<br>**GIMP.** The Mac mapping matches its assumption: Ctrl is sent as `primary` and no Alt/Option is used.<br>**US-31.** For each of the 50 original packs, `added` and `updated` are computed from `git log --follow` instead of being hard-coded. Each source is the reviewed URL and is also cited in `control-pack-review.md` (no invented URL). The review notes are carried over, and no change note was added.<br>**US-46 through the real CLI.** A stale row, an extra row, platform drift and a missing row each make `check-site` exit 1, naming the pack.<br>**Derived counts.** 61 and 37 agree across `packs/`, `catalog.json`, `index.html`, the guide facts and the guide pack list. FR and AR use `{fact.packCount}`. No page or i18n file still says 50, 55 or 57 packs |
| `tests/e2e/sprint4-qa.test.mjs` | 3 | Browser tests with bounded waits. **Mac-only packs** (Pixelmator Pro, Safari, Keynote, Xcode, Logic Pro): every shortcut tile shows ⌘ ⌥ ⇧ only, never "Ctrl", "Alt" or "Shift", and no raw token such as "bracketleft". Sampled texts are checked, for example Safari "Show tab overview" `⌘+⇧+\`, Xcode "Stop" `⌘+.`, "Step over" `F6`. **GIMP** shows `Ctrl/⌘+Z` and `Ctrl/⌘+Shift+E`. Each new pack is found by search. The home page shows 61 in EN, FR and AR |

## 2. Test plan (acceptance criteria to automated tests)

| US | Scenario | Test file::name | Pass/Fail |
|---|---|---|---|
| US-45 | Platforms match app availability | `tests/wave1-packs.test.mjs::US-45 Scenario: Platforms match app availability (Pixelmator Pro lists [mac] and GIMP lists [mac, windows])`; `tests/e2e/sprint4-marketplace.test.mjs::US-45, US-68, US-70 (rendered): the six new packs show in their category with the right platform label; ...`; `tests/e2e/sprint4-qa.test.mjs::QA (rendered): GIMP (Mac and Windows) shows both modifiers` | Pass |
| US-45 | Wave 1 complete (8 of 8) | `tests/wave1-packs.test.mjs::US-45 Scenario: Wave 1 complete (8 of 8 wave 1 apps are published or excluded with a documented reason)` | Pass |
| US-46 | Lists agree | `tests/guide-packs.test.mjs::US-46 Scenario: Lists agree (...)`; `::US-46: the real check-site run passes on the repository`; `tests/sprint4-qa.test.mjs::QA derived counts: 61 packs and 37 with Mac agree across ...`; `node tools/check-site.mjs` | Pass |
| US-46 | Drift detected (fails naming the missing pack) | `tests/guide-packs.test.mjs::US-46 Scenario: Drift detected (...)`; `::guide-packs: missing markers, bad rows, unknown, repeated, missing packs and platform drift are named`; `tests/sprint4-qa.test.mjs::QA US-46 (CLI): the guide check fails both ways: stale row, extra row, platform drift and missing row are each named` | Pass (see DEF-2, DEF-3) |
| US-31 | All 50 packs have the metadata | `tests/backfill.test.mjs::US-31 Scenario: All 50 packs have the metadata (...)`; `::US-31: version 1.0.0, dates from git history, ...`; `::US-31: removing the version again fails the gate`; `tests/sprint4-qa.test.mjs::QA US-31: the 50 backfilled packs carry dates from git history, ...` | Pass. The data is complete. The gate does not check source, assumptions or the added date (DEF-1) |
| US-31 | Review condition carried over (focus) | `tests/backfill.test.mjs::US-31 Scenario: Review condition carried over (...)`; `tests/sprint4-qa.test.mjs::QA US-31: ...` (every pack's assumptions start with its review notes verbatim) | Pass |
| US-68 | Published (Safari in Browsers, Keynote in Office and documents, [mac]) | `tests/wave2-packs.test.mjs::US-68 Scenario: Published (...)`; `::US-68 Safari/Keynote: published with the common wave 2 acceptance`; `tests/e2e/sprint4-marketplace.test.mjs::...the six new packs show in their category...` | Pass |
| US-68 | Dropped app (reason recorded in changelog data) | `tests/wave2-packs.test.mjs::US-68 Scenario: Dropped app (...)` (site copy: an `excluded` record with a reason validates, and one without a reason is rejected); `::BR-31: wave 2 so far (Sprint 4) is 4 of 4 published, none dropped` | Pass |
| US-70 | Published (Xcode in Development, Logic Pro in Audio and music, both meet the gate) | `tests/wave2-packs.test.mjs::US-70 Scenario: Published (...)`; `::US-70 Xcode/Logic Pro: published with the common wave 2 acceptance`; `tests/e2e/sprint4-marketplace.test.mjs::...` | Pass |
| US-70 | Thin result (Control actions excluded, 8 or more meaningful controls or a justification) | `tests/wave2-packs.test.mjs::US-70 Scenario: Thin result (...)`; `tests/sprint4-qa.test.mjs::QA logicpro: ... 8+ meaningful controls` (16 without the launcher) | Pass |
| US-45/68/70 | Common pack acceptance: format v2, US-27 fields, gate, allowlisted sources, registered icons, BR-18 category, 1.0.0 with an "added" note, review row, guide row | `tests/wave1-packs.test.mjs` and `tests/wave2-packs.test.mjs` (6 table-driven tests); `tests/sprint4-qa.test.mjs::QA <id>: ...` (18 tests); `tests/e2e/sprint4-marketplace.test.mjs::...each new detail dialog validates the pack and renders its controls`; `tests/e2e/sprint4-qa.test.mjs::QA (rendered): Mac-only Sprint 4 packs show Mac modifiers only and readable key names`; `node tools/icon-coverage.mjs --check` | Pass |

### 2.1 Pack content review (QA, by hand, against well-known vendor defaults)

Every binding of the 6 new packs was reviewed by hand. `primary` is Command on Mac and Ctrl on Windows. `tests/sprint4-qa.test.mjs` locks all 136 of them.

| Pack | Bindings | Meaningful top-level (incl. launcher) | Duplicates | OS-reserved combos | Disallowed modifiers | Review |
|---|---|---|---|---|---|---|
| pixelmatorpro | 21 | 12 | none | none | none | Correct. Tools: V Arrange, M Rectangular selection, L Lasso, B Paint, E Erase, P Pen, T Type, C Crop, Z Zoom. Also ⌘Z, ⇧⌘Z, ⇧⌘N new layer, ⌘G group, ⌘A, ⌘D deselect, ⇧⌘I invert, ⌘S, [ and ] brush size, ⌘- and ⌘= zoom. These match the defaults |
| gimp | 31 | 17 | none | none | none | Correct. Selection tools R, E, F, U. Paint tools P, N, Shift+E, C, H, O. Transform tools M, Shift+C, Shift+R, Shift+S. Text T and Zoom Z. Ctrl+Z, Ctrl+Y, Ctrl+Shift+N, Ctrl+Shift+D, Ctrl+Shift+A, Ctrl+I, X, D, Ctrl+Shift+E, Ctrl+Shift+J and Tab. [ and ] for brush size; - and + (Shift+=) for zoom. **Mac mapping:** GIMP's `<Primary>` accelerator is Command on macOS, so sending `primary` is right. The pack sends no Alt, so the Alt to Option half of the assumption is not relied on. Cosmetic: Text and Zoom sit in the "Transform tools" group (observation 5.2) |
| safari | 21 | 15 | none | none | none | Correct. ⌘T, ⌘W, ⇧⌘T reopen tab, ⇧⌘N private window, ⌘R, ⌘L, ⌘F, ⌘D, ⇧⌘\ tab overview, ⇧⌘R Reader, ⌘Y history, ⌥⌘L downloads, ⇧⌘L sidebar, ⇧⌘H homepage, ⌘0, ⌘[ and ⌘] back and forward, ⇧⌘[ and ⇧⌘] tabs, ⌘- and ⌘= zoom. ⌘W and ⇧⌘H are Safari's own commands, not system-reserved |
| keynote | 21 | 15 | none | none | none | Correct. ⌥⌘P play, ⇧⌘N new slide, ⌘D duplicate, ⌘Z and ⇧⌘Z, ⌘B, ⌘I, ⌘U, ⌥⌘C and ⌥⌘V copy and paste style, ⌥⌘G group, ⇧⌘K comment, ⌘F, ⌘S. In the slideshow: Home, End, B, W, Esc, and Left and Right |
| xcode | 19 | 14 | none | none | none | Correct for Xcode 10 and later. ⌘B, ⌘R, ⌘U, ⌘. stop, ⇧⌘K clean build folder, ⇧⌘O, ⇧⌘F, ⌘/, ⌘\ breakpoint, F6, F7 and F8 stepping, ⌘Y activate breakpoints, ⌘0 navigator, ⌥⌘0 inspectors, ⇧⌘Y debug area, ⌥⌘← and ⌥⌘→ fold and unfold, ⌘S |
| logicpro | 23 | 17 | none | none | none | Correct. Space play and stop, R record, Return go to beginning (token `enter`), C cycle, K metronome, Shift+R capture as recording, ⌘T split, ⌘J join, Q quantize, ⌥⌘N new tracks, ⌘B bounce, X, Y, I, E, P and A windows, ⌘Z and ⇧⌘Z, comma and period for bars, ⌘← and ⌘→ zoom. The tile label reads "Enter" (DEF-5) |

No binding looks wrong, and none collides with a system shortcut. All 6 packs are `schema-validated`: none is "Tested in app".

**Meta files.** Every new meta file has:
- version 1.0.0, with `added` = `updated` = 2026-11-29
- 2 tags from `tags.json`
- a 2-sentence description that names the focus requirement
- assumptions that give the app version, keymap, focus and Control-key handling
- sources on allowlisted vendor hosts
- a matching `added` changelog note

The source URLs could not be opened (no network). They are on the right vendor hosts, and the review rows cite the same URLs (observation 5.1).

**US-31 backfill (all 50).**
- `version`: 1.0.0.
- `added`: 2026-11-09, `updated`: 2026-11-22. These equal the first and last commit of each pack file (`git log --follow`, checked per pack, not assumed).
- `sources`: the reviewed URL. Each is also linked in `control-pack-review.md` and is on the allowlist, so no URL was invented.
- `assumptions`: begin with the review notes verbatim. All 50 state that the app version was not recorded, and every focus note is carried over.
- No pack file and no changelog entry changed. The 100 `version-missing` and `updated-missing` baseline entries are gone (167 to 67).

### 2.2 Review of the `tests/e2e/cdp.mjs` change (EBUSY retry)

- **Correct and contained.** Before the change, a transient `EBUSY` from `readFileSync` on `DevToolsActivePort` threw out of `launch()` before `proc.kill()`. That left the browser running and the run waiting for the outer timeout.
- Now the read is wrapped, so an error counts as "not ready yet". The existing bounded loop retries 50 times at 50 ms (2.5 s after the file appears). If the file is still unreadable, it reaches the existing `proc.kill()` and a clear error. Production code is not affected.
- **Residual, unchanged by this sprint:**
  - A WebSocket `onerror` after a successful read still throws without killing the browser.
  - A half-written file that already has two lines would build a bad URL and take that path.

  Neither happened in the 3 QA runs. This is not a defect.
- The full browser suite passed twice in parallel (38 of 38) and once with QA's file alone (3 of 3).

## 3. Results

### 3.1 Totals

| Suite | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| Unit + integration (`node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/*.test.mjs" "tests/integration/*.test.mjs"`, 103 s) | 341 | 338 | 0 | 3 |
| Browser e2e (`node --test --test-timeout=240000 "tests/e2e/*.test.mjs"`, under a 540 s outer timeout; 23.3 s) | 38 | 38 | 0 | 0 |
| **Total** | **379** | **376** | **0** | **3** |

- The 3 skipped tests are the existing SEC-9 and SEC-10 file-symlink tests: Windows does not let this user create file symlinks.
- Developer baseline: 354 tests (351 pass, 3 skipped). QA added 25.

### 3.2 Coverage (in-process, test helpers excluded)

| File | Line % | Branch % |
|---|---|---|
| `tools/lib/guide-packs.mjs` (new) | 100.00 | 95.92 |
| `tools/check-site.mjs` (changed) | 92.70 | 87.69 |
| `tools/lib/quality.mjs` | 100.00 | 95.45 |
| `tools/lib/pack-meta.mjs` | 100.00 | 99.47 |
| `tools/build-catalog.mjs` | 100.00 | 88.57 |
| **All files** | **98.59** | 93.17 |

The uncovered lines in `check-site.mjs` (128-137) are its CLI entry point, which the integration tests and the QA US-46 test run in a child process.

### 3.3 Repository checks

| Command | Result |
|---|---|
| `node tools/build-catalog.mjs --check` | Pass. 61 packs; the gate passes with 67 known failures (was 167) |
| `node tools/icon-coverage.mjs --check` | Pass. 1201 controls and bindings in 61 packs, all registered |
| `node tools/sync-facts.mjs --check` | Pass (OI-1, D1 and OI-2 release-blocker warnings, accepted) |
| `node tools/sync-layout.mjs --check` | Pass |
| `node tools/check-site.mjs` | Pass with 15 release-blocker warnings (accepted), including the pack list check |
| `node tools/check-pack-changes.mjs --base main --author Ahmed-M-Hussein` and `--base sprint/3` | Pass |
| `node tools/check-pack-compat.mjs --base bf3a49b --record docs/06-release/pack-compat-sprint-4.json` | Exit 1 by design: 24 results pending for the 6 packs (accepted: maintainer import check) |

**Derived counts.**
- `catalog.json`: 61 packs, 37 with Mac, 54 with Windows.
- `index.html` and `docs/feature-guide.md` show 61 and 37.
- The guide pack list has 61 rows, and 37 of them list Mac.
- The home page renders 61 in EN, FR and AR.
- No visitor page or i18n file still says 50, 55 or 57 packs.

### 3.4 Exploratory checks

Run on throwaway copies (`tests/pack-site.mjs`, `tests/integration/site-copy.mjs`), never on the working tree.

| Input | Result |
|---|---|
| Meta `sources` removed, `assumptions` removed or `added` removed (chrome) | **Accepted**: `build-catalog --validate` exits 0 (DEF-1) |
| `sources: []`, `assumptions: ""`, `added` after `updated`, version `1.0` | Rejected with a clear message |
| `version` removed (chrome) | Rejected: `version-missing` is no longer tolerated (the ratchet works) |
| Guide: row removed / extra row / stale row (pack gone from the catalogue) / platform drift | `check-site` exits 1 and names the pack in each case. The line number is printed as `docs/feature-guide.md: 282: ...` (DEF-2) |
| `docs/feature-guide.md` deleted | `check-site` and `sync-facts --check` both pass; the pack list check is skipped silently (DEF-3) |
| Each new pack: duplicate combinations, labels, OS-reserved combinations | None |
| Marketplace: search for each new pack; Mac filter | Found; the Mac filter shows 37 including all 6 |
| Marketplace: key labels on Mac-only packs | Mac modifiers only; friendly key names. Return is shown as "Enter" (DEF-5) |

### 3.5 Non-functional requirements (measured locally)

| NFR | Result |
|---|---|
| NFR-1 | Existing e2e: every page loads with no script error or missing resource (5.6 s for all pages). `catalog.json` grows from 44.4 KB to 76.3 KB (gzip 7.4 KB to 12.6 KB), mostly from the backfilled sources and assumptions; the marketplace renders 61 cards and the Sprint 4 card test runs in under 2 s |
| NFR-11 | Existing e2e: no horizontal overflow from 320 to 2560 px |
| NFR-7 | The platform is shown as text ("Mac only", "Mac and Windows"); filter buttons keep `aria-pressed` |
| NFR-10 | Pack and Mac counts are stamped facts, and the guide's pack list is checked against the catalogue |
| NFR-13 | Pack files have no new fields. The compatibility check holds the release while results are pending (by design) |

## 4. Defects

No Critical or High defects. One Medium and four Low.

### DEF-1 (Medium) US-31: the gate does not fail for a missing source, assumptions or added date
- **Steps.**
  1. In a copy of the catalogue, delete `sources` from `packs/chrome.meta.json` (or delete `assumptions`, or `added`).
  2. Run `node tools/build-catalog.mjs --validate`.
- **Expected.** The scenario says "when the gate runs after the backfill, no pack fails for missing version, date, source or assumptions". Now that all 61 packs have these fields, the gate should fail when one is missing, as it already does for `version` and `updated`. The same goes for a new pack published without sources: the DoD Pack addendum says every shortcut cites an official source.
- **Actual.**
  - Exit 0. `tools/lib/quality.mjs` has rules only for `version-missing` and `updated-missing`.
  - `pack-meta.mjs` rejects an empty `sources` or `assumptions`, but not an absent one.
  - `check-pack-changes` would ask for a version bump and a change note, but still lets the field be dropped.
  - The backfilled data itself is complete and correct, so the scenario passes on today's data. The guarantee is just not enforced.
- **Fix (suggested).** Add `sources-missing`, `assumptions-missing` and `added-missing` gate rules with an empty baseline, plus a test.

### DEF-2 (Low) US-46: pack list errors print the line number with a stray space
- **Steps.** Remove the `| Xcode | Mac |` row, or add an extra row, to `docs/feature-guide.md`, then run `node tools/check-site.mjs`.
- **Expected.** `docs/feature-guide.md:282: pack list names ...`, the `file:line` form used elsewhere, so editors can jump to it.
- **Actual.** `docs/feature-guide.md: 282: pack list names ...`. In `tools/check-site.mjs` the test is `/^d/.test(e)`, which matches a literal "d". It should be `/^\d/`. Cosmetic.

### DEF-3 (Low) US-46: a missing or renamed feature guide silently skips the pack list check
- **Steps.** In a site copy, delete `docs/feature-guide.md`, then run `node tools/check-site.mjs` and `node tools/sync-facts.mjs --check`.
- **Expected.** The check fails: the guide that US-46 keeps in step with the catalogue is gone.
- **Actual.** Both pass. `check-site` only runs the comparison `if (files.includes(GUIDE))`, and `sync-facts` skips a missing guide. This is unlikely in practice, but the "Lists agree" check passes when the list does not exist.

### DEF-4 (Low) US-45: the GIMP launcher and match names may not find GIMP 2.10
- **Steps.** Read `packs/gimp.meta.json` (`match: ["GIMP", "GNU Image Manipulation Program"]`) and the launcher `appName: "GIMP"`. Then compare with the assumption "GIMP 2.10 or 3.0".
- **Expected.** The launcher and app matching work for both supported versions.
- **Actual.** GIMP 2.10 installs as `GIMP-2.10.app` on Mac and runs as `gimp-2.10.exe` on Windows. GIMP 3.0 installs as `GIMP.app`. Unless the agent matches by prefix or window title, the launcher tile and app switching may not work with 2.10.
- **Fix (suggested).** QA could not check how the agent resolves names. Confirm during the US-32 import check. If needed, add `GIMP-2.10` to `match`, or narrow the assumption to 3.0.

### DEF-5 (Low) Marketplace: Logic Pro "Go to beginning" shows "Enter" on a Mac-only pack
- **Steps.** Open `marketplace.html?pack=logicpro` and read the "Go to beginning" tile.
- **Expected.** "Return" (the Mac key name). In Logic Pro, keypad Enter is a different command (Play), and Logic's own reference says Return.
- **Actual.** "Enter": `KEY_NAMES.enter` in `marketplace.js` is the same for every platform. This only affects the label; the key sent is the same. Cosmetic. Pre-existing for other Mac packs that use `enter`.

## 5. Observations (not defects)

1. **Source URLs not opened.** QA had no network access, so the new pack URLs were not opened. They are on the expected vendor hosts and match the review rows.
   - The Xcode source is Apple's archived reference, as the pack states.
   - The `pixelmator.com` vs `www.pixelmator.com` question is open with the maintainer.
   - Several backfilled sources are not shortcut pages (ChatGPT, Claude, OBS, Docker, PowerToys, Task Manager, Windows Settings), as the developer flagged. They were carried over honestly.
2. **Labels and grouping.**
   - GIMP's "Transform tools" group also holds Text and Zoom.
   - The guide's "Video and photo packs" row now names Pixelmator Pro and GIMP, but its jog-dial wording fits the video packs.
   - The Logic Pro card icon is `palette` (logos are BR-24, later).
3. **Stale test title.** `tests/e2e/sprint3-marketplace.test.mjs` still has the title "the home page shows 55 packs in EN, FR and AR", but the assertion now uses the catalogue count.
4. **Accepted by the caller, not defects:**
   - the US-32 record is all `pending`, and `check-pack-compat` exits 1
   - the OI-1, D1 and OI-2 release-blocker warnings
   - the merge-order constraint (SEC-1: Sprint 3 first, then US-45 first within Sprint 4)
5. **Earlier defects.** The Sprint 3 DEF-1 (future dates accepted) is still open; this sprint did not change it. The Sprint 3 DEF-3 (key labels) is fixed, and the new packs render correctly.

## 6. Verdict

**PASS.**
- All 10 Gherkin scenarios of US-45, US-46, US-31, US-68 and US-70, plus the common pack acceptance, are automated and pass (unit, CLI and browser).
- All 136 bindings of the 6 new packs were reviewed by hand: no wrong default, no duplicate, no OS-reserved combination, and no disallowed modifier.
- The US-31 backfill matches git history and the review for all 50 packs.
- There are no Critical or High defects.
- Coverage is 98.59% overall, and 100% on the new `tools/lib/guide-packs.mjs` (DoD: 80%).
- 379 tests: 376 pass, 0 fail, 3 skipped (environment).

DEF-1 (Medium) should be scheduled soon: it is a one-rule change to the gate. DEF-2 to DEF-5 are Low and do not block.
