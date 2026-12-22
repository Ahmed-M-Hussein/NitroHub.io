# Sprint 1 development report: "One name, one set of facts, one way to download"

| Field | Value |
|---|---|
| Sprint | 1 (20 points, 5 stories) |
| Date | 2026-11-28 |
| Branch | `sprint/1` (from `chore/sdlc-agents` at `ec94e77`; not pushed, not merged) |
| Inputs | `docs/02-stories/sprint-plan.md`, `backlog.md`, `definition-of-done.md`, `traceability.md`, `docs/01-brd/BRD.md` v0.2 (approved 2026-11-28) |
| Result | 5 of 5 stories implemented; 53 of 53 unit tests passing; release blockers recorded (OI-1, D1, OI-2) |

## 1. Stories

| Story | Title | Pts | Status | Commit |
|---|---|---|---|---|
| US-2 | Single source of truth for shared site facts | 5 | Done (dev) | `c8226a7` |
| US-1 | Remove visitor-facing NitroDeck references | 2 | Done (dev); releases URL pending OI-1 | `429eb63` |
| US-5 | Shared global navigation and footer | 5 | Done (dev) | `ceeb689` |
| US-3 | Correct contradictory platform and count claims | 3 | Done (dev) | `9844124` |
| US-6 | Download page with per-platform paths and current version | 5 | Done (dev); store options hidden pending OI-1 | `108d479` |

The commit order follows the dependencies. US-1's "single configured releases URL" needs the US-2 facts file, so US-2 was built first. "Done (dev)" means every developer-side DoD item is met. Three DoD items need the maintainer: the pull request review (DoD 1), the merge and live smoke check (DoD 9), and the manual checks noted below. `docs/workflow-status.md` was not edited, as instructed.

No stories are incomplete.

## 2. Acceptance criteria and how each is met

### US-2: Single source of truth for shared site facts
Design: `site-facts.json` holds the typed facts. `packCount`, `macPackCount` and `windowsPackCount` are derived from `catalog.json`, and typing them in the facts file is an error. `tools/sync-facts.mjs` stamps the values into `data-fact` (text), `data-fact-href` (link) and `data-fact-require` (show only when every listed fact is set). It runs on every root page and on `docs/feature-guide.md`. Translated strings use `{fact.<name>}` placeholders, which `i18n.js` fills from the stamped page.

| Scenario | How it is met | Automated by |
|---|---|---|
| A changed fact updates every page | Changing `maxComputers` and running the sync updates all bound pages; `--check` then passes | `tests/facts.test.mjs` "A changed fact updates every page" |
| Pack counts are derived from the catalogue | 50 packs and 26 Mac packs from `catalog.json` | `tests/facts.test.mjs` "Pack counts are derived" |
| Hand-edited stale value is caught | `--check` fails with `features.html:2: data-fact "macPackCount" (text) shows "43", expected "26"` | `tests/facts.test.mjs` "Hand-edited stale value"; CI step in `.github/workflows/site.yml` |
| Unset URL fact never renders a broken link | An empty fact adds `hidden` and removes the `href`. The output lists "Google Play URL missing (OI-1)" as a release blocker | `tests/facts.test.mjs` "Unset URL fact", "round trip is idempotent" |

### US-1: Remove visitor-facing NitroDeck references

| Scenario | How it is met | Automated by |
|---|---|---|
| No unintended old-name references remain | All root pages, scripts (including the i18n dictionaries), data, styles and `docs/feature-guide.md` are scanned case-insensitively. Every match must be on `tools/old-name-allowlist.json`, which gives a reason and status for each. No link text or heading says NitroDeck: the marketplace link text "NitroDeck.io" became "NitroHub site repository" | `tests/old-name.test.mjs` |
| Release link pending OI-1 | Every releases link is bound to the one `releasesUrl` fact. The allowlist marks that URL `pending OI-1`. After US-6, visitors reach it through `download.html` | `tests/old-name.test.mjs` "Release link pending OI-1" |
| Old name in translated strings | No FR or AR string contains NitroDeck | `tests/old-name.test.mjs` "Old name in translated strings" |

Allowlisted references:
- the releases URL (pending OI-1)
- the site repository URL (intentional, BR-13)
- the live GitHub Pages address (intentional)
- the `git clone` line in `docs/feature-guide.md` (pending US-15, file-scoped)

### US-5: Shared global navigation and footer
Design: `tools/layout.json` holds the BR-15 entries, each with an `enabled` flag and the story that turns it on. `tools/sync-layout.mjs` stamps the header and footer between `<!-- layout:header -->` and `<!-- layout:footer -->` markers on every root page. `layout.js` provides the narrow-screen menu on every page. The language switch is in the shared header but `hidden`; `i18n.js` shows it only on translated pages.

Enabled in Sprint 1:
- Navigation: Features, Download (US-6), Packs, Generator, FAQ (points at `features.html#faq-section` until US-19).
- Footer: GitHub (the site repository, already linked before this sprint).
- Disabled until their story ships: Product (US-10), Guides (US-15), Changelog (US-56), Support (US-23), Privacy Policy and Terms of Use (US-21/22), Trademark notice (US-22), Cookie settings (US-24), Get help (US-23), For developers (US-15).

| Scenario | How it is met | Automated by |
|---|---|---|
| Identical navigation and footer | Every page's header and footer are byte-identical except `aria-current="page"`, which is on exactly one link per page (the brand link on the homepage) | `tests/layout.test.mjs` "Identical navigation and footer" |
| Entry for a page that does not exist yet | Changelog is disabled, so no link renders. Config validation reports no broken links. Enabling an entry whose target is missing fails with "... does not exist (broken link)" | `tests/layout.test.mjs` "Entry for a page that does not exist yet" |
| Hand-edited header drifts | `sync-layout --check` fails with `marketplace.html: navigation or footer differs from tools/layout.json` | `tests/layout.test.mjs` "Hand-edited header drifts"; CI step in `site.yml` |
| Narrow screen and keyboard use | The menu button comes before the menu in DOM order, so Tab moves into the open menu. Every entry is a focusable link. `:focus-visible` gives an outline. Escape closes the menu and returns focus to the button. At 320 px the brand text is visually hidden (still announced) so all controls fit | Unit: `tests/layout.test.mjs` (menu logic with fakes, DOM order). Manual: headless Edge at a real 320 px viewport (section 4) |

Every navigation and footer label has FR and AR translations (test: "every navigation and footer label has French and Arabic translations").

### US-3: Correct contradictory platform and count claims

| Scenario | How it is met | Automated by |
|---|---|---|
| Windows AI claim matches the feature guide | `os.win` no longer says "AI assistant setup" in EN, FR or AR. The Windows companion "AI assistants" tab (screenshot `agent-windows-ai.jpg`, "Set up any of 19 assistants ... on this PC") was removed, along with its FR and AR strings | `tests/claims.test.mjs` "Windows AI claim" (checks the whole companion section except the Mac line) |
| Supported devices include phones | The hero platform line is "iPhone · iPad · Android phone · Android tablet · Mac · Windows PC", matching the `supportedDevices` fact, in EN, FR and AR. Phones were also added to the hero lede, FAQ "What works with what?", features lede and setup card, and page metadata | `tests/claims.test.mjs` "Supported devices include phones" |
| Count claim without a fact binding is rejected | Done now rather than waiting for US-4: `sync-facts --check` fails on number-plus-keyword claims (packs, assistants, providers, tile types, computers, Mac-compatible) that are not inside a `data-fact` element: `count claim not bound to a site fact: "43 Mac-compatible"`. All existing numeric claims on the homepage are bound | `tests/facts.test.mjs` "Scenario (US-3)"; `tests/claims.test.mjs` "no unbound counts on any page" |

Other US-3 changes:
- In `docs/feature-guide.md`, "43 Mac-compatible apps" became bound `packCount` and `macPackCount` values (50 and 26).
- The README no longer describes sections that do not exist (architecture, playgrounds, integrations, tour).

### US-6: Download page

| Scenario | How it is met | Automated by |
|---|---|---|
| Each target within two clicks of the homepage | Click 1 is "Download" in the shared navigation, or the homepage and features CTAs, which now point to `download.html`. Click 2 is the option for the platform (`#ios`, `#android`, `#mac`, `#windows`), which links straight to its configured destination with `rel="noopener"` | `tests/download.test.mjs` (scenario outline, one test per target) |
| Desktop version and date are shown | With `macVersion` 1.8.0 and `macReleaseDate` 2026-11-20, the Mac section reads "Version 1.8.0 · released 2026-11-20". If either value is missing, the whole line is hidden | `tests/download.test.mjs` "Desktop version and date are shown" |
| Store URL not yet configured | The App Store and Google Play options are `hidden` and have no `href`. Both URLs are listed as release blockers | `tests/download.test.mjs` "Store URL not yet configured" |

Today the committed page shows only the Mac and Windows options, and no version line, because the store URLs and the desktop version and date facts are empty (section 6).

## 3. Files changed per story

| Story | Files |
|---|---|
| US-2 | New: `site-facts.json`, `tools/lib/facts.mjs`, `tools/sync-facts.mjs`, `tests/facts.test.mjs`, `tests/i18n-facts.test.mjs`, `tests/helpers.mjs`, `.github/workflows/site.yml`, `docs/03-development/adr-001-build-time-stamping.md`. Changed: `index.html` (counts bound), `i18n.js` (fact placeholders, reads stamped facts), `styles.css` (`[hidden]` rule) |
| US-1 | New: `tools/old-name-allowlist.json`, `tools/lib/old-name.mjs`, `tests/old-name.test.mjs`. Changed: `index.html`, `features.html` (releases links bound to `releasesUrl`), `marketplace.html` (link text) |
| US-5 | New: `tools/layout.json`, `tools/lib/layout.mjs`, `tools/sync-layout.mjs`, `layout.js`, `tests/layout.test.mjs`. Changed: `index.html`, `features.html`, `marketplace.html`, `generator.html` (header and footer replaced by stamped blocks; marketplace and generator page notes kept above the footer), `app.js` (menu code moved to `layout.js`), `i18n.js` (nav and footer FR/AR, shows the language switch), `styles.css`, `home.css` (menu, current page, footer, 320 px), `.github/workflows/site.yml` (layout check), `README.md` (tools section) |
| US-3 | New: `tests/claims.test.mjs`. Changed: `index.html`, `features.html`, `i18n.js`, `i18n-features.js`, `docs/feature-guide.md`, `README.md` |
| US-6 | New: `download.html`, `download.css`, `download.js`, `tests/download.test.mjs`. Changed: `tools/layout.json` (Download enabled), all pages (layout re-stamped), `index.html`, `features.html`, `i18n.js`, `i18n-features.js` (CTAs to `download.html`), `tools/lib/facts.mjs` and `tests/facts.test.mjs` (`data-fact-require` accepts several facts), `README.md` |

## 4. Tests and coverage

Command: `node --test --experimental-test-coverage "tests/**/*.test.mjs"` (Node 26 locally; CI uses Node 22).

- **53 tests, 53 passed, 0 failed.**
- Line coverage of new code:

| File | Lines | Branches | Note |
|---|---|---|---|
| `tools/lib/facts.mjs` | 100% | 100% | |
| `tools/lib/layout.mjs` | 100% | 97.9% | |
| `tools/lib/old-name.mjs` | 100% | 100% | |
| `tools/sync-facts.mjs` | 87.1% | 95.0% | Uncovered lines are the command-line entry block |
| `layout.js` | 85.4% | 95.2% | Uncovered lines are the browser `init` wiring |
| `tools/sync-layout.mjs` | 82.5% | 93.3% | Uncovered lines are the command-line entry block |
| **All files** | **95.3%** | **98.1%** | All above the 80% DoD threshold |

- Other checks:
  - `node tools/sync-layout.mjs --check` and `node tools/sync-facts.mjs --check` pass.
  - `node tools/build-catalog.mjs --validate` passes (50 packs).
  - `node --check` passes on every changed browser script.

Manual checks (record in the pull request, DoD 3):
- Headless Edge, using an iframe harness to get a true 320 px viewport:
  - The header fits on `index.html`, `download.html`, `marketplace.html` and `features.html`, with no horizontal page overflow on the homepage and marketplace.
  - The menu opens with `display: flex`; the focused first link shows the focus outline; Escape closes the menu and focus returns to the menu button.
  - The language switch is visible only on translated pages.
- Desktop at 1280 px: the download page shows the Mac and Windows options and the "Download" item is marked current.
- Screenshots were taken in a temporary scratch folder and are not committed. Re-run with a real phone or browser before merge.

## 5. How to run locally

```sh
python -m http.server 8765              # then open http://localhost:8765/
node tools/sync-layout.mjs              # re-stamp header and footer after editing tools/layout.json
node tools/sync-facts.mjs               # re-stamp facts after editing site-facts.json or catalog.json
node tools/sync-layout.mjs --check      # CI mode, never writes
node tools/sync-facts.mjs --check       # CI mode, never writes; prints release blockers
node --test "tests/**/*.test.mjs"       # unit tests (add --experimental-test-coverage for coverage)
```

No install step and no new dependency. There are no secrets or environment variables. The GA measurement ID (`gaMeasurementId`) is public configuration in `site-facts.json` and stays empty with `analyticsEnabled: false`.

## 6. Release blockers (Release 1 cannot ship until these are resolved)

These are printed by `node tools/sync-facts.mjs` as "Release blocker:" lines. US-4 (Sprint 2) will make them fail in `--release` mode.

| Blocker | Source | Effect today |
|---|---|---|
| App Store URL missing | OI-1 | iPhone/iPad option hidden on the download page |
| Google Play URL missing | OI-1 | Android option hidden on the download page |
| Releases URL still uses the old `NitroDeck` repository path; rename or redirect not confirmed | OI-1 (BR-4: no old-name link unless the redirect is confirmed) | Mac and Windows options link to `github.com/Ahmed-M-Hussein/NitroDeck/releases` (allowlisted, `pending OI-1`). When OI-1 is answered, set `releasesUrl` and `releasesUrlConfirmed: true`, then run the sync |
| Mac and Windows companion version and release date missing | D1 (app release pipeline) | Version lines hidden. Not guessed; GitHub CLI access to the app repository was not available in this environment |
| Minimum iOS, iPadOS, Android, macOS and Windows versions, and signing status, missing | OI-2 (Sprint 3, US-8 and US-7) | Not shown anywhere yet; listed early so nothing is forgotten |
| Official App Store and Google Play badge artwork | BR-4 | When the store URLs arrive, replace the two text buttons on `download.html` with the official, unmodified badges |

## 7. ADRs

- `docs/03-development/adr-001-build-time-stamping.md`: shared facts and layout are stamped into static HTML by Node scripts with `--check` in CI. Tests use `node:test`, with no `package.json` or dependency. A browser test tool is left to stage 3.

## 8. Open questions for the stakeholder

1. **Windows AI.** The approved backlog says to remove the Windows "AI assistant setup" claim, so the claim and the Windows "AI assistants" tab are gone. However, `assets/media/agent-windows-ai.jpg` shows a Windows companion AI page. Does the Windows companion have AI provider setup (chat) without the managed runner? If so, the feature guide and the US-11 comparison should say "limited" rather than "unavailable", and the tab can return with accurate text.
2. **Changelog navigation entry (BR-15 vs BR-8).** It is disabled until US-56 (Sprint 13), following the backlog's "enabled flag" rule, so the site has no dead link. Sprint plan question 7 (move US-56 into Release 1) is still open.
3. **Product and FAQ entries.** Product stays disabled until US-10 decides whether the homepage or a new page is the product overview. FAQ points to the existing FAQ section on `features.html` until US-19.
4. **Footer "GitHub" link** to the site repository. It was already linked before this sprint and is on the allowlist. Should it stay once "For developers" (US-15) exists, given D-11 (no community contributions)?
5. **"Get help" target repository** (sprint plan question 4). The footer entry stays disabled until US-23.

## 9. Known limitations and tech debt

- **Word numbers are not bound.** "Four computers. One tablet." and "up to four computers" (homepage and features page, all languages) are words, not digits, so the unbound-count check does not catch them. Bind or reword them in US-10 or US-11.
- **Theme toggle code is duplicated** in five page scripts (`home.js`, `app.js`, `marketplace.js`, `generator.js`, `download.js`). Consolidating it into `layout.js` needs care because the scripts attach their own handlers. Suggested for US-58.
- **Translation gaps.**
  - The download page strings use `data-i18n` keys, but FR and AR are not written yet (US-62). The page does not load `i18n.js`, so its language switch stays hidden.
  - Marketplace and generator are not translated (US-60).
- **No-JS narrow screens.** Below 980 px the navigation needs `layout.js` to open. Without JavaScript the links are reachable only on wider screens. Before this sprint, marketplace and generator had no menu button at all below 980 px; now they do.
- **Regex HTML handling.** Fact bindings must sit on elements whose content is plain text (no nested tags). ADR-001 records this and the tests cover it.
- **Pre-existing issues, not introduced by this sprint:**
  - `node tools/build-catalog.mjs --check` reports `catalog.json` out of date on Windows checkouts, including the base commit `ec94e77`. Git's `core.autocrlf` converts pack files to CRLF, which changes their SHA-256. CI on Linux is unaffected. Suggest a `.gitattributes` with `packs/*.json text eol=lf` (or `-text`).
  - The `features.html` hero heading overflows at 320 px (US-73).
  - The marketplace `#submit` section still invites community submissions, and two of its GitHub links lack `rel="noopener"` (US-51 and US-4).
