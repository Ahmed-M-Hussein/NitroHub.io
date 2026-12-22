# Sprint 1 test report: "One name, one set of facts, one way to download"

| Field | Value |
|---|---|
| Sprint | 1 (US-2, US-1, US-5, US-3, US-6; 20 points) |
| Date | 2026-11-28 |
| Branch / code under test | `sprint/1` at `b5f963c` (commits `c8226a7..b5f963c` on `ec94e77`) |
| Inputs | `docs/02-stories/backlog.md`, `definition-of-done.md`, `sprint-plan.md`, `docs/03-development/sprint-1-report.md`, `adr-001-build-time-stamping.md` |
| Environment | Windows 11, Node 26.13.0 (CI uses Node 22), Microsoft Edge (headless) for the browser tests |
| **Verdict** | **PASS** (all 20 acceptance scenarios pass; no Critical or High defects; 95.0% line coverage, DoD threshold 80%). Three Medium and three Low defects are open; see section 4. |

## 1. What QA added

All new files are under `tests/`; no production file was changed.

| File | Kind | What it covers |
|---|---|---|
| `tests/integration/site-copy.mjs` | helper | Throwaway copies of the site, so the real CLI tools run end to end without touching the working tree |
| `tests/integration/facts-cli.test.mjs` | integration | US-2 and US-3 through `node tools/sync-facts.mjs` (exit codes, messages, written files), idempotency, invalid input, boundary values, concurrency |
| `tests/integration/layout-cli.test.mjs` | integration | US-5 through `node tools/sync-layout.mjs` (drift, broken-link refusal, markers, invalid config) |
| `tests/integration/defects.test.mjs` | defect reproductions | One test per open defect. Each asserts the correct behaviour and is marked `todo`, so it reports the defect without failing CI. Remove the `todo` flag when the defect is fixed |
| `tests/e2e/cdp.mjs` | helper | No-dependency browser driver: a `node:http` static server plus a locally installed Edge or Chrome, driven over the Chrome DevTools Protocol with Node's built-in `WebSocket`. External URLs are answered by a local stub (no network). It skips, not fails, when no browser is found (`BROWSER_PATH` chooses one, `NH_SKIP_E2E=1` skips) |
| `tests/e2e/content.test.mjs` | e2e | US-1 and US-3 on the rendered DOM in EN, FR and AR; US-2 facts reaching translated strings |
| `tests/e2e/layout.test.mjs` | e2e | US-5 rendered navigation and footer, link targets, and real keyboard use at 320 px |
| `tests/e2e/download.test.mjs` | e2e | US-6 real two-click journeys from the homepage, version line, unset store URL, no-JavaScript, 320 px and 2560 px |
| `tests/e2e/nfr.test.mjs` | e2e | NFRs measurable locally: script errors, missing resources, third-party scripts, load timing, overflow from 320 to 2560 px |

Note for CI: `ubuntu-latest` has Google Chrome, so the e2e tests will run in the `site.yml` "Unit tests" step. The driver adds `--no-sandbox` only on Linux when `CI` is set. If the maintainer prefers to keep browser tests out of CI, set `NH_SKIP_E2E=1` in that step.

## 2. Test plan (acceptance criteria to automated tests)

Unit tests are the developer's; integration and e2e tests are QA's. "Pass" means every listed test passes.

| US | Scenario | Test file::name | Pass/Fail |
|---|---|---|---|
| US-2 | A changed fact updates every page | `tests/facts.test.mjs`::Scenario: A changed fact updates every page · `tests/integration/facts-cli.test.mjs`::US-2 Scenario: A changed fact updates every page, then --check passes · `tests/e2e/content.test.mjs`::US-2: a changed fact reaches the French and Arabic pages after one sync | Pass (see DEF-1) |
| US-2 | Pack counts are derived from the catalogue | `tests/facts.test.mjs`::Pack counts are derived · `tests/integration/facts-cli.test.mjs`::US-2 Scenario: Pack counts are derived from the catalogue (independent count) | Pass |
| US-2 | Hand-edited stale value is caught | `tests/facts.test.mjs`::Hand-edited stale value · `tests/integration/facts-cli.test.mjs`::US-2 Scenario: Hand-edited stale value is caught, naming the file and the expected value | Pass (see DEF-2) |
| US-2 | Unset URL fact never renders a broken link | `tests/facts.test.mjs`::Unset URL fact · `tests/integration/facts-cli.test.mjs`::US-2 Scenario: Unset URL fact never renders a broken link (set, then cleared) | Pass |
| US-1 | No unintended old-name references remain | `tests/old-name.test.mjs`::Scenario: No unintended old-name references remain · `tests/e2e/content.test.mjs`::US-1 Scenario: No unintended old-name references remain (rendered pages, all languages) | Pass |
| US-1 | Release link pending OI-1 | `tests/old-name.test.mjs`::Scenario: Release link pending OI-1 · `tests/e2e/content.test.mjs`::US-1 Scenario: Release link pending OI-1 (every Download / releases link leads to the one configured URL) | Pass |
| US-1 | Old name in translated strings | `tests/old-name.test.mjs`::Scenario: Old name in translated strings · `tests/e2e/content.test.mjs`::US-1 Scenario: Old name in translated strings (FR and AR homepage and features page) | Pass |
| US-5 | Identical navigation and footer | `tests/layout.test.mjs`::Scenario: Identical navigation and footer · `tests/integration/layout-cli.test.mjs`::US-5 Scenario: Identical navigation and footer (independent comparison of every page) · `tests/e2e/layout.test.mjs`::US-5 Scenario: Identical navigation and footer, with aria-current on the current page (rendered) | Pass |
| US-5 | Entry for a page that does not exist yet | `tests/layout.test.mjs`::Scenario: Entry for a page that does not exist yet · `tests/integration/layout-cli.test.mjs`::US-5 Scenario: Entry for a page that does not exist yet (Changelog disabled, then enabled) · `tests/e2e/layout.test.mjs`::US-5 Scenario: Entry for a page that does not exist yet (no Changelog link, no broken link) | Pass |
| US-5 | Hand-edited header drifts | `tests/layout.test.mjs`::Scenario: Hand-edited header drifts · `tests/integration/layout-cli.test.mjs`::US-5 Scenario: Hand-edited header drifts and --check names marketplace.html only | Pass |
| US-5 | Narrow screen and keyboard use | `tests/layout.test.mjs`::Scenario: Narrow screen and keyboard use (menu structure), ...menu opens, closes on Escape · `tests/e2e/layout.test.mjs`::US-5 Scenario: Narrow screen and keyboard use (320 px, Tab through the menu, Escape closes it) · ...choosing a menu link at 320 px | Pass |
| US-3 | Windows AI claim matches the feature guide | `tests/claims.test.mjs`::Scenario: Windows AI claim matches the feature guide (EN, FR, AR) · `tests/e2e/content.test.mjs`::US-3 Scenario: Windows AI claim matches the feature guide (EN, FR, AR, rendered) | Pass |
| US-3 | Supported devices include phones | `tests/claims.test.mjs`::Scenario: Supported devices include phones · `tests/e2e/content.test.mjs`::US-3 Scenario: Supported devices include phones (hero platform line, EN, FR, AR) | Pass (see DEF-5) |
| US-3 | Count claim without a fact binding is rejected | `tests/facts.test.mjs`::Scenario (US-3) · `tests/claims.test.mjs`::Count claim without a fact binding is rejected · `tests/integration/facts-cli.test.mjs`::US-3 Scenario: Count claim without a fact binding is rejected by the check | Pass (see DEF-3) |
| US-6 | Each target within two clicks: iPhone/iPad to configured App Store listing | `tests/download.test.mjs`::Scenario Outline: iPhone/iPad · `tests/e2e/download.test.mjs`::US-6 Scenario Outline: iPhone/iPad is within two clicks of the homepage | Pass |
| US-6 | Each target within two clicks: Android to configured Google Play listing | `tests/download.test.mjs`::Scenario Outline: Android · `tests/e2e/download.test.mjs`::US-6 Scenario Outline: Android is within two clicks of the homepage | Pass |
| US-6 | Each target within two clicks: Mac to configured GitHub Releases page | `tests/download.test.mjs`::Scenario Outline: Mac · `tests/e2e/download.test.mjs`::US-6 Scenario Outline: Mac is within two clicks of the homepage | Pass |
| US-6 | Each target within two clicks: Windows to configured GitHub Releases page | `tests/download.test.mjs`::Scenario Outline: Windows · `tests/e2e/download.test.mjs`::US-6 Scenario Outline: Windows is within two clicks of the homepage | Pass |
| US-6 | Desktop version and date are shown | `tests/download.test.mjs`::Scenario: Desktop version and date are shown · `tests/e2e/download.test.mjs`::US-6 Scenario: Desktop version and date are shown (Mac 1.8.0, 2026-11-20) | Pass |
| US-6 | Store URL not yet configured | `tests/download.test.mjs`::Scenario: Store URL not yet configured · `tests/e2e/download.test.mjs`::US-6 Scenario: Store URL not yet configured (committed site: no App Store or Google Play option or link) | Pass |

The US-6 iPhone/iPad and Android journeys are verified against a site copy with the store URLs configured, because the committed values are empty (OI-1). On the committed site those options are correctly hidden; this is the "Store URL not yet configured" scenario.

## 3. Results

### 3.1 Totals

Command: `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/**/*.test.mjs"` (13.4 s; run three times with identical results).

| Tests | Passed | Failed | Skipped | Todo (open-defect reproductions) |
|---|---|---|---|---|
| 96 (53 developer unit + 43 QA) | **90** | **0** | 0 | 6 |

QA tests: 21 integration (15 pass, 6 `todo` for defects) and 22 e2e (22 pass).

### 3.2 Coverage (in-process, test helpers excluded)

| File | Line % | Branch % | Funcs % | Uncovered lines |
|---|---|---|---|---|
| `layout.js` | 85.42 | 95.24 | 92.31 | 8, 40-45 (browser `init`; exercised by `tests/e2e/layout.test.mjs`) |
| `tools/lib/facts.mjs` | 100 | 100 | 100 | |
| `tools/lib/layout.mjs` | 100 | 97.92 | 92.86 | |
| `tools/lib/old-name.mjs` | 100 | 100 | 100 | |
| `tools/sync-facts.mjs` | 87.10 | 95.00 | 100 | 55-62 (CLI entry; exercised in a child process by `tests/integration/facts-cli.test.mjs`) |
| `tools/sync-layout.mjs` | 82.50 | 93.33 | 100 | 34-40 (CLI entry; exercised in a child process by `tests/integration/layout-cli.test.mjs`) |
| **All files** | **95.01** | **98.00** | **96.92** | Meets the DoD (80% or more on new code) |

The browser scripts changed this sprint (`i18n.js` fact placeholders, `download.js`) are not loaded by `node:test`, so they are not in this figure. Their behaviour is covered by the e2e tests (see DEF-6).

### 3.3 Repository checks

| Check | Result |
|---|---|
| `node tools/sync-facts.mjs --check` | Pass ("Site facts are up to date."). It prints 14 release-blocker warnings (OI-1, D1, OI-2), which is expected |
| `node tools/sync-layout.mjs --check` | Pass ("Layout is up to date on every page.") |
| `node tools/build-catalog.mjs --validate` | Pass ("Validated 50 packs.") |
| `node tools/build-catalog.mjs --check` | Reports "catalog.json is out of date" on this Windows checkout. **Pre-existing, not a sprint defect** (PRE-1 below); `catalog.json` and `packs/` are unchanged since `ec94e77` |

### 3.4 Exploratory checks

| Area | Check | Result |
|---|---|---|
| Invalid input | Malformed `site-facts.json`, a non-object, an unknown fact name in a page, a `catalog.json` without a packs array, malformed or invalid `tools/layout.json`, a page missing its layout markers | All exit 1 with a clear message naming the problem. Pass |
| Boundary values | `maxComputers: 0` renders "0"; a version containing `< > & "` is escaped and stable under `--check`; a Google Play URL containing `&` is attribute-escaped | Pass |
| Empty states | Every release fact empty (committed state): no placeholder text, no visible link without `href`, only the Mac and Windows options shown | Pass |
| Idempotency | `sync-layout`, then `sync-facts`, then `sync-layout` on the committed site changes no bytes | Pass |
| Concurrency | Three `sync-facts` runs at once on the same site: all exit 0 and the result passes `--check` | Pass |
| Error handling (browser) | No uncaught exception or `console.error` on any of the 5 pages; no 4xx resource | Pass |
| No JavaScript | Download page links (all four when configured) work with script execution disabled | Pass |
| Accessibility (keyboard) | At 320 px on all 5 pages: Tab reaches the menu button; Enter opens the menu; every entry gets focus in order with a visible `:focus-visible` outline inside the viewport; Escape closes it and returns focus to the button | Pass |
| Count-claim detector | Variants: `43&nbsp;Mac-compatible`, `50+ packs`, `43 Mac compatible apps`, word numbers; and the feature guide | Not detected (DEF-3) |
| Binding robustness | A binding with nested markup or single-quoted attributes | Silently skipped by the stamper and `--check` (DEF-2) |
| URL facts | `javascript:` value in a URL fact | Stamped into an `href` (DEF-4) |

### 3.5 Non-functional requirements (measured locally)

| NFR | Measurement | Result |
|---|---|---|
| NFR-1 (load, smoke level only) | Load event on a local server: index 186 ms, features 154 ms, marketplace 60 ms, generator 113 ms, download 44 ms (download median of 5 runs 18 ms). Page weight: download 48.8 KB, index 351 KB | Pass. A local server is not a field LCP/CLS measurement, which needs the live site |
| NFR-4 (no third-party scripts) | No script loaded from another origin on any page; external links in header, footer and download page have `rel="noopener"` | Pass |
| NFR-11 (320 to 2560 px) | No horizontal page overflow on any of the 5 pages at 320, 768, 1280 and 2560 px; download buttons fit at 320 and 2560 px | Pass. The known `features.html` hero heading clipping at 320 px (US-73) is pre-existing and hidden by `overflow-x: hidden` |
| NFR-3 / NFR-12 (static, works without JS) | Header, footer, facts and download links are static HTML | Pass |

## 4. Defects

None is Critical or High. Each has a `todo` reproduction in `tests/integration/defects.test.mjs`.

### DEF-1 (Medium) US-2 / US-3: "up to four computers" is hand-typed and does not follow `maxComputers`
- **Steps:** set `"maxComputers": 6` in `site-facts.json`, run `node tools/sync-facts.mjs`, then read `index.html` and `features.html` (EN) and the FR/AR strings.
- **Expected:** every computer-count claim shows 6 (NFR-10, the purpose of US-2).
- **Actual:** only the two `<span data-fact="maxComputers">` elements on `index.html` change. These still say four:
  - `index.html` `b5.p` "Control up to four Macs and PCs"
  - `features.html` `x.a.lede` "Connect up to four computers"
  - `f4.t` "Four computers. One tablet."
  - the FR and AR strings in `i18n.js` and `i18n-features.js` ("jusqu'à quatre", "أربعة حواسيب")
- **Effect:** `--check` passes, so the site can contradict itself after a fact change. The developer report lists this as tech debt (section 9). It does not fail the scenario as written, but it defeats the story's intent.

### DEF-2 (Medium) US-2: `--check` silently passes stale values in bindings with nested markup or single-quoted attributes
- **Steps:** add `<p>Apple: <span data-fact="macPackCount"><strong>43</strong></span></p>` to `features.html` and run `node tools/sync-facts.mjs --check`. Separately, `applyFacts("<a data-fact-href='appStoreUrl' href='https://old.example'>…</a>", { appStoreUrl: '' })`.
- **Expected:** the check fails, either with the stale value ("expected 26") or with "binding must contain plain text / use double quotes". The empty URL hides the link.
- **Actual:** exit 0, "Site facts are up to date." The stale 43 ships. The single-quoted link keeps its old `href` and stays visible.
- **Note:** ADR-001 says bindings must hold plain text, but nothing enforces that contract. A contributor who adds `<strong>` inside a binding gets no warning.

### DEF-3 (Low) US-3: the unbound-count detector misses common variants and does not scan the feature guide
- **Steps:** run `findUnboundCounts` on `43&nbsp;Mac-compatible apps`, `50+ packs`, `43 Mac compatible apps` and `19 AI assistant providers`. Add "43 Mac-compatible apps" to `docs/feature-guide.md` and run `--check`.
- **Expected:** each is reported as "count claim not bound to a site fact".
- **Actual:** none is reported. The check scans only `*.html`, not `docs/feature-guide.md`, which already holds unbound "16 tile types" (line 46) and "19 providers" (line 80). Translated dictionary strings are not scanned either.
- **Note:** the scenario as written ("43 Mac-compatible apps" on a page) passes. US-4 (Sprint 2) extends this check and should take these cases.

### DEF-4 (Low) US-2: URL facts are not validated
- **Steps:** set `"appStoreUrl": "javascript:alert(1)"` and run `node tools/sync-facts.mjs`.
- **Expected:** the sync refuses a non-`https:` URL fact.
- **Actual:** it writes `href="javascript:alert(1)"` and shows the App Store option. Exposure is low, because only the maintainer edits `site-facts.json` and changes go through PR review (DoD 4), but a typo such as `htps://` would also ship as a broken link.

### DEF-5 (Medium) US-3: the features page mobile app card still describes tablets only
- **Steps:** open `features.html` and read the first card under "Your devices, working together" (`#appCards`, from `data.js` line 24) in EN, FR or AR.
- **Expected:** platform claims agree everywhere (US-3 goal and Content DoD): the mobile app runs on iPhone, iPad, Android phone and Android tablet.
- **Actual:** the title is "iPad & Android" and the text is "Use your tablet to launch actions…". iPhone and phones are missing, which contradicts the hero line and the `supportedDevices` fact. This is outside the literal Gherkin, which covers the homepage hero only.

### DEF-6 (Low) US-2 (DoD item 2): `i18n.js` fact-placeholder logic has no `node:test` unit test
- **Steps:** look at the coverage report; `i18n.js` is not loaded by any unit test.
- **Expected:** DoD 2 names i18n as JS logic that needs unit tests with 80% line coverage of new code.
- **Actual:** the new code (reading stamped facts and replacing `{fact.x}`) is verified only by QA's browser test `tests/e2e/content.test.mjs`::US-2: a changed fact reaches the French and Arabic pages. The behaviour is correct; this is a test-coverage gap.

### Pre-existing (not sprint defects)
- **PRE-1:** `node tools/build-catalog.mjs --check` reports `catalog.json` out of date on Windows checkouts. `core.autocrlf` changes the pack file hashes. It is present at `ec94e77` and CI on Linux is unaffected. Suggested fix: add `.gitattributes` with `packs/*.json text eol=lf`.

### Known and accepted (not defects)
- The App Store and Google Play options are hidden and the Mac and Windows version lines are hidden, because the OI-1 and D1 values are not supplied yet. This is designed behaviour and a release blocker, not a sprint defect.
- The releases URL still uses the old `NitroDeck` repository path. It is allowlisted as `pending OI-1` and is a release blocker.

### Observations (no action required for this sprint)
- The US-6 backlog note says the homepage and features CTAs go to `download.html#<platform>`. They go to `download.html`, which still meets the two-click scenario.
- The US-2 scenario says an unset URL element is "removed from the page". The implementation adds `hidden` (with a `[hidden] { display: none !important }` rule) and removes the `href`. The browser tests confirm it is neither rendered nor focusable.
- `isEmpty()` treats `false` as empty, although its comment lists only null, undefined and "". When US-7 binds `macSigned` or `windowsSigned`, a `false` value will hide the bound element. Check this in US-7.
- The download page is English only (FR/AR in US-62), so its language switch stays hidden.

## 5. Verdict

**PASS.**
- All 20 acceptance scenarios of US-1, US-2, US-3, US-5 and US-6 pass, at unit, integration and real-browser e2e level.
- No Critical or High defects.
- Line coverage is 95.01%, against the 80% DoD threshold.
- `sync-facts --check`, `sync-layout --check` and `build-catalog --validate` pass.

These open defects should be scheduled; none blocks the sprint:
- DEF-1, DEF-2, DEF-5 (Medium)
- DEF-3, DEF-4, DEF-6 (Low)

DEF-1, DEF-2 and DEF-3 fit naturally into US-4 (Sprint 2, site-consistency check) or a small follow-up. DEF-5 can go with US-10 or US-11.

DoD items 1 (PR review), 3 (manual checks recorded in the PR), and 9 (merge and live smoke check) remain with the maintainer.
