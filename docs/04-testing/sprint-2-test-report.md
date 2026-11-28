# Sprint 2 test report: "Catalogue quality gate in place"

| Field | Value |
|---|---|
| Sprint | 2 (US-27, US-28, US-29, US-30, US-4; 19 points) |
| Date | 2026-11-28 |
| Branch / code under test | `sprint/2` at `6859d23` (commits `d739ae8..6859d23` on `218206d`, the `sprint/1` tip) |
| Inputs | `docs/02-stories/backlog.md`, `definition-of-done.md`, `docs/03-development/sprint-2-report.md`, `adr-002-pack-metadata-and-gates.md`, `docs/04-testing/sprint-1-test-report.md`, `docs/05-security/sprint-1-security-report.md` |
| Environment | Windows 11, Node 26.13.0 (CI uses Node 22), git with `core.autocrlf=true`, Microsoft Edge (headless) for the browser tests. No dependency installed, nothing downloaded |
| **Re-test after fix loop 1** | **PASS** at `25350c0` (fix commits `59cd7a3..25350c0` on `e2a57a8`). See section 7 |
| **Verdict** (first test) | **PASS**. All 18 acceptance scenarios pass. The Sprint 1 carry-over fixes hold. There are no Critical or High defects. Line coverage is 97.8%, above the DoD threshold of 80%. Four Low defects are open; see section 4 |

## 1. What QA added

All new files are under `tests/`. No production file was changed.

| File | Kind | What it covers |
|---|---|---|
| `tests/integration/pr-repo.mjs` | helper | A throwaway git repository with a full copy of the site, committed on `main` and reachable as `origin/main`. A pull request branch is checked out on top. The real tools run as child processes, the way `validate.yml` runs them, including `PR_AUTHOR` passed through the environment |
| `tests/integration/catalog-cli.test.mjs` | integration | US-27, US-28 and US-29 through `node tools/build-catalog.mjs` (`--validate`, `--check`, write mode, `--release`) |
| `tests/integration/pr-check-cli.test.mjs` | integration | US-29 maintainer rule and the US-28 baseline ratchet, through both `validate.yml` steps against `origin/main`. Also covers `check-pack-changes` error handling |
| `tests/integration/versioning-cli.test.mjs` | integration | US-30 through both `validate.yml` steps against `origin/main` |
| `tests/integration/site-check-cli.test.mjs` | integration and defect reproductions | US-4 through `node tools/check-site.mjs` (normal and `--release`); carry-over checks for SEC-1, SEC-2, SEC-5 and PRE-1; `todo` reproductions of DEF-1 to DEF-4 |
| `tests/e2e/cdp.mjs` (changed) | helper | Every DevTools call now times out after 30 s (observation O-7) |
| `tests/e2e/sprint2-content.test.mjs` | e2e | DEF-1 and DEF-5 (Sprint 1) on the rendered DOM in EN, FR and AR, with the committed facts and after a `maxComputers` change. This automates the developer's manual DoD 3 checks in section 6 of the development report |

Notes for CI:

- The integration tests need `git` 2.28 or later (for `git init -b`). `ubuntu-latest` has it.
- The two checks that compare with Sprint 1 (`218206d`) run only when that commit is present. They are skipped on the shallow CI checkout.
- The PR-check tests spawn one `git show` per pack file, so they are the slowest files: about 50 s each on this Windows machine. Linux should be faster. The whole suite took 73 to 83 s locally, well inside the 10-minute job limit.

## 2. Test plan (acceptance criteria to automated tests)

Unit tests are the developer's. Integration and e2e tests are QA's. "Pass" means every listed test passes.

| US | Scenario | Test file::name | Pass/Fail |
|---|---|---|---|
| US-27 | Pack without new fields stays valid | `tests/pack-meta.test.mjs`::Scenario: Pack without new fields stays valid · `tests/integration/catalog-cli.test.mjs`::US-27 Scenario: Pack without new fields stays valid (all 50 committed meta files, CLI) | Pass |
| US-27 | Pack with new fields is published to the catalogue | `tests/pack-meta.test.mjs`::Scenario: Pack with new fields is published to the catalogue (pack bytes and SHA-256 unchanged) · `tests/integration/catalog-cli.test.mjs`::US-27 Scenario: Pack with new fields is published to the catalogue; pack bytes and SHA-256 unchanged | Pass |
| US-27 | Unsafe values are rejected | `tests/pack-meta.test.mjs`::Scenario: Unsafe values are rejected, naming the field and pack id · `tests/integration/catalog-cli.test.mjs`::US-27 Scenario: Unsafe values are rejected, naming the field and pack id (CLI, nothing written) | Pass |
| US-27 | Pack file is untouched by the feature | `tests/pack-meta.test.mjs`::Scenario: Pack file is untouched by the feature (pack-schema.js field list unchanged) · `tests/integration/catalog-cli.test.mjs`::US-27 Scenario: Pack file is untouched by the feature (pack-schema.js still rejects the new fields in pack files) | Pass |
| US-28 | Complete pack passes | `tests/quality.test.mjs`::Scenario: Complete pack passes · `tests/integration/catalog-cli.test.mjs`::US-28 Scenario: Complete pack passes (unique description, category, 3 tags, version, date, level, 12 controls) | Pass |
| US-28 | New thin pack is rejected | `tests/quality.test.mjs`::Scenario: New thin pack is rejected · `tests/integration/catalog-cli.test.mjs`::US-28 Scenario: New thin pack is rejected with "below 8 meaningful controls" (5 controls, and 12 tiles that are only 5 distinct) | Pass |
| US-28 | Existing failure is tolerated only through the baseline | `tests/quality.test.mjs`::Scenario: Existing failure is tolerated only through the baseline · `tests/integration/catalog-cli.test.mjs`::US-28 Scenario: Existing failure is tolerated only through the baseline (docker min-controls) · `tests/integration/pr-check-cli.test.mjs`::US-28 ratchet: a pull request that adds a baseline entry to hide a new failure is rejected | Pass |
| US-28 | Generic description rejected | `tests/quality.test.mjs`::Scenario: Generic description rejected · `tests/integration/catalog-cli.test.mjs`::US-28 Scenario: Generic description rejected on a pack not in the baseline | Pass |
| US-29 | Schema-validated is automatic | `tests/verification.test.mjs`::Scenario: Schema-validated is automatic · `tests/integration/catalog-cli.test.mjs`::US-29 Scenario: Schema-validated is automatic (committed catalogue and a rebuild) | Pass |
| US-29 | Tested in app needs a maintainer | `tests/verification.test.mjs`::Scenario: Tested in app needs a maintainer · ...(command line, author from PR_AUTHOR) · `tests/integration/pr-check-cli.test.mjs`::US-29 Scenario: Tested in app needs a maintainer (mac, 2026-12-10, app 1.8.0) via PR_AUTHOR, as CI passes it · ...US-29: a pull request cannot make its author a maintainer, nor remove or edit a recorded test | Pass |
| US-29 | Level is never raised automatically | `tests/verification.test.mjs`::Scenario: Level is never raised automatically · `tests/integration/catalog-cli.test.mjs`::US-29 Scenario: Level is never raised automatically (no record means never tested-in-app; hand-written levels refused) | Pass |
| US-30 | Change with bump and note passes | `tests/versioning.test.mjs`::Scenario: Change with bump and note passes · `tests/integration/versioning-cli.test.mjs`::US-30 Scenario: Change with bump and note passes (zoom 1.0.0 to 1.1.0, new date, changelog entry) | Pass |
| US-30 | Change without bump fails | `tests/versioning.test.mjs`::Scenario: Change without bump fails · `tests/integration/versioning-cli.test.mjs`::US-30 Scenario: Change without bump fails with "version must increase" (pack file, and a display meta field) | Pass |
| US-30 | Removed pack is recorded | `tests/versioning.test.mjs`::Scenario: Removed pack is recorded · `tests/integration/versioning-cli.test.mjs`::US-30 Scenario: Removed pack is recorded (a changelog entry of type "removed" is required) | Pass |
| US-4 | Clean pull request passes | `tests/site-check.test.mjs`::Scenario: Clean pull request passes (within 10 minutes) · `tests/integration/site-check-cli.test.mjs`::US-4 Scenario: Clean pull request passes (features.html with a valid link, anchor and bound fact), well within 10 minutes | Pass |
| US-4 | External link without noopener | `tests/site-check.test.mjs`::Scenario: External link without noopener fails and names the file and line · `tests/integration/site-check-cli.test.mjs`::US-4 Scenario: External link without noopener fails and names the file and line | Pass (see DEF-1) |
| US-4 | Release blockers only fail in release mode | `tests/site-check.test.mjs`::Scenario: Release blockers only fail in release mode · `tests/integration/site-check-cli.test.mjs`::US-4 Scenario: Release blockers only fail in release mode (empty App Store URL) | Pass |

That is 17 rows for 16 Gherkin scenarios. The US-29 "Tested in app" scenario is covered at two levels: the library and the command line.

### 2.1 Sprint 1 carry-over fixes (independently verified)

| Item | Verification | Result |
|---|---|---|
| SEC-1 / DEF-4 | `site-check-cli`::SEC-1: these values are each set as `appStoreUrl`: `javascript:`, `data:`, `http:`, `htps:`, an unknown host, credentials, and `github.com.evil.example`. For each one, `sync-facts` exits 1, writes no page, and `check-site` fails naming the fact. Library probes also reject `https:\evil.com`, a trailing-dot host, and punycode look-alikes. Sprint 1 `defects.test.mjs` DEF-4 passes | Holds |
| SEC-2 | `site-check-cli`::SEC-2: the value `.../$'$`$&$1$$` is stamped literally (escaped), adds or duplicates no attribute, and `--check` is stable on a second run | Holds |
| SEC-5 | `site-check-cli`::SEC-5 and NFR-4: an independent scan of every committed page, for any quoting style. Every external or fact-bound `<a>` has `rel="noopener"` | Holds |
| DEF-1 | Sprint 1 `defects.test.mjs` DEF-1, plus the new rendered e2e test. In EN, FR and AR, `f4.t`, `b5.p`, `x.a.lede` and the data.js card show 4. After `maxComputers: 6` and one sync, they show 6, with no "four", "quatre" or "أربع" left. The only remaining "Up to 4 computers" is the allowlisted Mermaid node in the feature guide, which is pinned to the fact | Holds (see DEF-4 for an allowlist side effect) |
| DEF-2 | Sprint 1 `defects.test.mjs` DEF-2 (both) passes | Holds for quoted, lower-case bindings (see DEF-2 below for upper case) |
| DEF-3 | Sprint 1 `defects.test.mjs` DEF-3 passes | Holds |
| DEF-5 | Sprint 1 `defects.test.mjs` DEF-5, plus the rendered e2e test (EN "iPhone, iPad & Android", FR "iPhone, iPad et Android", AR "iPhone وiPad وAndroid") | Holds |
| DEF-6 | `tests/i18n-runtime.test.mjs` runs; `i18n.js` line coverage is 98.9% | Holds |
| Sprint 1 `todo` tests | `git diff 218206d -- tests/integration/defects.test.mjs`: only the `todo` flags and the header comment changed. No assertion was weakened | Confirmed |
| PRE-1 (CRLF and `.gitattributes`) | `site-check-cli`::PRE-1 checks the following. `git check-attr eol` is `lf` for all 103 JSON files in `packs/` and for `catalog.json`. No CR byte is in the working tree. The SHA-256 of every committed pack blob equals the `catalog.json` value, and so does the SHA-256 of the working-tree file. All 50 hashes equal the `218206d` (Sprint 1) catalogue. Manual cross-check: `git diff 218206d HEAD -- packs/ pack-schema.js` shows only the three new data files (`changelog.json`, `tags.json`, `source-domains.json`), and the `pack-schema.js` blob is identical | Holds: no pack hash changed |

## 3. Results

### 3.1 Totals

Command: `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/**/*.test.mjs"`.

| Tests | Passed | Failed | Skipped | Todo (open-defect reproductions) |
|---|---|---|---|---|
| 201 (165 developer + 36 QA) | **197** | **0** | 0 | 4 |

The 36 QA tests are 30 integration tests that pass, 4 `todo` tests for DEF-1 to DEF-4, and 2 e2e tests that pass. The final 201-test suite finished twice with identical results, in 83 s and 73 s. One earlier attempt hung in a browser test, before the driver timeout was added (O-7). An earlier 200-test run, before DEF-4 was added, also passed twice. The browser tests did run; none was skipped.

### 3.2 Coverage (in-process, test helpers excluded)

| File | Line % | Branch % | Funcs % | Uncovered lines |
|---|---|---|---|---|
| `tools/lib/pack-meta.mjs` | 100 | 99.42 | 100 | |
| `tools/lib/quality.mjs` | 100 | 95.45 | 100 | |
| `tools/lib/pack-changes.mjs` | 100 | 99.12 | 100 | |
| `tools/lib/site-check.mjs` | 100 | 100 | 100 | |
| `tools/lib/facts.mjs` | 100 | 100 | 100 | |
| `tools/check-pack-changes.mjs` | 100 | 85.00 | 100 | |
| `tools/build-catalog.mjs` | 96.24 | 86.21 | 100 | 129-133 (CLI entry; run as a child process by `catalog-cli`) |
| `tools/check-site.mjs` | 89.80 | 87.50 | 100 | 89-98 (CLI entry; run as a child process by `site-check-cli`) |
| `tools/sync-facts.mjs` | 91.11 | 94.44 | 85.71 | 83-90 (CLI entry) |
| `tools/sync-layout.mjs` | 82.50 | 93.75 | 100 | 34-40 (CLI entry) |
| `tools/lib/layout.mjs`, `tools/lib/old-name.mjs` | 100 | 97.92 / 100 | 92.86 / 100 | |
| `i18n.js` | 98.91 | 78.57 | 100 | 205-207 |
| `layout.js` | 85.42 | 95.24 | 92.31 | 8, 40-45 (browser `init`; covered by e2e) |
| `pack-schema.js` | 100 | 55.66 | 100 | (unchanged since Sprint 1) |
| **All files** | **97.76** | **91.00** | **98.48** | Meets the DoD (80% or more on new code). Every new file is at 89.8% or more |

### 3.3 Repository checks

| Command | Exit | Result |
|---|---|---|
| `node tools/check-site.mjs` | 0 | Passed with 15 release-blocker warnings (14 facts: OI-1, D1, OI-2; plus the 217-entry baseline). Accepted |
| `node tools/check-site.mjs --release` | 1 | Fails on those 15 blockers only. A QA control run with every release fact set and an empty baseline passes `--release`. Expected |
| `node tools/build-catalog.mjs --check` | 0 | "catalog.json is up to date (50 packs)". It passes on this Windows checkout, so PRE-1 is fixed; 217 baseline failures are tolerated |
| `node tools/build-catalog.mjs --validate` | 0 | "Validated 50 packs." |
| `node tools/build-catalog.mjs --validate --release` | 1 | "baseline must be empty for a release". Accepted by design |
| `node tools/sync-layout.mjs --check` | 0 | "Layout is up to date on every page." |
| `node tools/sync-facts.mjs --check` | 0 | "Site facts are up to date." (14 release-blocker lines) |
| `node tools/check-pack-changes.mjs --base sprint/1 --author Ahmed-M-Hussein` | 0 | "Pack changes against sprint/1 are complete." It warns that `tools/maintainers.json` is introduced by this branch. Expected |
| `node tools/check-pack-changes.mjs --base sprint/1 --author someone-else` | 0 | Same. No maintainer-only data changed on this branch |

The test runs left no change in the working tree.

### 3.4 Exploratory checks

| Area | Check | Result |
|---|---|---|
| Invalid input (US-27) | Twelve unsafe or invalid meta values (see `catalog-cli` "Unsafe values"). Covered: a `javascript:` tag; `http:`, unlisted-host and credential sources; markup, a `javascript:` URL and a Windows path in free text; a bad semver; 30 February; `updated` before `added`; a self `macEquivalent`; an unknown field. Each exits 1 in both `--validate` and write mode, names `<id>: meta.<field>`, and leaves `catalog.json` untouched | Pass |
| Source allowlist bypasses | `github.com/obsproject/../evil`, `github.com/obsprojectevil/`, `support.microsoft.com.evil.com`, a trailing-dot host, upper-case host | Rejected or normalised correctly. Pass |
| Boundary values (US-28) | 7 meaningful controls fails and 8 passes. 12 tiles that are only 5 distinct (repeated labels and bindings) count 5. 4 sentences fails. 1 tag fails | Pass |
| Justification abuse | A `minControlsJustification` with `approvedBy` set to the maintainer's login, written by a non-maintainer: `build-catalog` accepts it (well formed), but `check-pack-changes` rejects it | Pass |
| Ratchet abuse | A pull request adds a baseline entry to hide a new thin pack. The gate passes, but the PR check refuses the new entry, even from a maintainer | Pass |
| Privilege escalation (US-29) | A PR adds its author to `tools/maintainers.json`: still refused, because the list is read from `origin/main`. Editing or deleting a recorded test is also maintainer-only. An empty `PR_AUTHOR` is refused | Pass |
| History rewrite (US-30) | Deleting changelog entries, a lower version, a removed version, a note for the wrong version, a note of the wrong type for a removal | All rejected with clear messages. Pass |
| Error handling | `check-pack-changes` with no `--base` exits 2 with usage. An unknown ref exits 1 with "cannot read". A malformed meta file exits 1 naming the file | Pass |
| Release mode (US-4) | One remaining blocker means a warning normally and exactly 1 problem with `--release`. With none, `--release` passes | Pass |
| Site-check rule variants | An unquoted `href`, `>` inside an earlier attribute, an upper-case `DATA-FACT`, `git&nbsp;clone`, `git <b>clone</b>`, developer terms in `data.js` and `i18n.js` | Not detected (DEF-1, DEF-2, DEF-3) |
| Allowlist scope | An unrelated "2 computers" sentence in the feature guide | Rewritten to "4 computers" by the sync (DEF-4) |
| Concurrency | `node:test` runs the files in parallel: five suites spawn the real tools at the same time in separate temp copies. There is no shared state, and no tool test was flaky across runs (see O-7 for the browser driver). The tools have no shared lock files; the same-site concurrency case was covered in Sprint 1 | Pass |

### 3.5 Non-functional requirements (measured locally)

| NFR | Measurement | Result |
|---|---|---|
| US-4 "within 10 minutes" | `check-site.mjs` on the full site: 94 to 122 ms (3 runs). `site.yml` and `validate.yml` have `timeout-minutes: 10` | Pass |
| NFR-9 (CI speed) | `build-catalog.mjs --validate`: 92 to 94 ms. `check-pack-changes.mjs --base sprint/1`: 3.8 to 3.9 s, which is one `git show` per pack file (about 100 files). This scales linearly: about 20 s at the US-53 target of 500 packs on Windows | Pass. See observation O-2 |
| NFR-4 (no third-party script, `noopener`) | Independent scan: every external and fact-bound `<a>` on the 5 pages has `noopener`. No new script was added. Sprint 1 `tests/e2e/nfr.test.mjs` still passes | Pass |
| NFR-13 / OI-9 (released agents) | The `pack-schema.js` blob is identical to Sprint 1. Pack files still reject every new metadata field. All 50 pack hashes are unchanged | Pass |
| NFR-1, NFR-11 | Sprint 1 e2e NFR tests (load timing, 320 to 2560 px overflow) still pass on the changed pages | Pass |

## 4. Defects

None is Critical, High or Medium. Each has a `todo` reproduction in `tests/integration/site-check-cli.test.mjs`. When a defect is fixed, its test passes; then remove the `todo` flag.

### DEF-1 (Low) US-4: unquoted attribute values, and ">" inside an attribute value, bypass the noopener and link rules
- **Steps:** add one of these to `features.html`, then run `node tools/check-site.mjs`:
  - `<a href=https://example.com>Example</a>`
  - `<a title="a > b" href="https://example.com">Example</a>`
  - `<a href=nope.html>Broken</a>`
- **Expected:** exit 1, with `features.html:<line>: external link https://example.com needs rel="noopener"` for the first two and `broken link "nope.html"` for the third.
- **Actual:** exit 0, "Site consistency check passed". In `tools/lib/site-check.mjs`, `attr()` only matches quoted values, so an unquoted `href` is invisible. `/<a\b[^>]*>/` and `relativeLinks` end the tag at the first `>`, even inside a quoted value.
- **Effect:** the scenario as written (quoted `href`) passes. Unquoted attributes are valid HTML, so the NFR-4 rule can be bypassed by accident. The risk is low: modern browsers imply `noopener` for `target="_blank"`, and PR review remains.

### DEF-2 (Low) US-2 / US-4: an upper-case fact binding (`DATA-FACT`, `DATA-FACT-HREF`) is silently skipped
- **Steps:** add `<p>Mac packs: <span DATA-FACT="macPackCount">999</span></p>` to `features.html`, then run `node tools/check-site.mjs` (or `sync-facts.mjs --check`).
- **Expected:** a stale-value error, or a "binding attribute must be lower case" error. The Sprint 2 report says bindings "are never silently skipped". HTML attribute names are case-insensitive, so the browser treats this as a binding.
- **Actual:** exit 0. The stale 999 ships. The regexes `TEXT_BINDING`, `UNQUOTED_BINDING` and `attr()` in `tools/lib/facts.mjs` are case-sensitive.
- **Effect:** this is a rare authoring style, and review would likely catch it. It is the same class as Sprint 1 DEF-2.

### DEF-3 (Low) US-4: the developer-term rule misses script-built visitor text and simple markup variants
- **Steps:** each of these is run separately, followed by `node tools/check-site.mjs`:
  - Add `<p>Run git&nbsp;clone to start</p>` to `features.html`.
  - Add `<p>Run git <b>clone</b> to start</p>` to `features.html`.
  - In `data.js`, change the mobile card text to "Run npm install, then use your phone or tablet ...".
  - In `i18n.js`, change an FR string to "Faites git clone."
- **Expected:** exit 1, naming the file and the developer instruction (D-15, BR-6: "forbidden developer terms on site pages").
- **Actual:** exit 0 in all four cases. `developerTerms()` scans only the static text of `*.html` pages, without normalising `&nbsp;` or inline tags. The feature cards, FAQ and every FR/AR string come from `data.js`, `i18n.js` and `i18n-features.js`, which are not scanned.
- **Effect:** the rule covers the static HTML only. Much of the visible copy on `features.html` is rendered from scripts.

### DEF-4 (Low) US-4 / Sprint 1 DEF-3: count-claim allowlist entries match any claim in the file, so the sync rewrites unrelated sentences
- **Steps:** append "Tip: you can send one file to 2 computers at once." to `docs/feature-guide.md`. Run `node tools/sync-facts.mjs --check`, then `node tools/sync-facts.mjs`.
- **Expected:** the allowlist entry for the Mermaid node "Up to 4 computers" covers that node only. The new sentence is either reported as an unbound count claim, or left alone.
- **Actual:**
  - `--check` reports `data-fact "maxComputers" (count claim) shows "2 computers", expected "4"` and tells the author to run the sync.
  - The sync then rewrites the sentence to "send one file to **4** computers at once", which changes its meaning.
  - The `providers` and `tile types` entries behave the same way. The `two agents` entry, which has no fact, accepts any claim in the guide that ends in "two agents".
  - Cause: `classifyCounts()` in `tools/lib/facts.mjs` matches on `file` plus the end of the wording only.
- **Effect:** this affects documentation only, and the change shows in the pull request diff. A fix would pin each entry to the full claim text (for example `"Up to 4 computers"`), or to the Mermaid block.

## 5. Observations (not defects)

- **O-1, transitional maintainer list.** `check-pack-changes` falls back to the working-tree `tools/maintainers.json` while the base branch has none. That is the case for every pull request against `main` until `sprint/2` is merged. The fallback warns and is documented. Merge `sprint/2` before accepting any pack pull request that records "Tested in app".
- **O-2, PR check cost.** `check-pack-changes` spawns one `git show` per file (about 3.9 s for 100 files on Windows). This is fine now. At 500 packs (US-53), consider one `git archive` or `git cat-file --batch` call.
- **O-3, gate configuration is not ratcheted.** A pull request can weaken `tools/quality-config.json` (for example, lower `minControls`, or extend `macKeymapPlanned`), `packs/source-domains.json` or `packs/tags.json`. No automated check stops this. A pull request can also change the check scripts themselves, which run from the PR's own code. Maintainer review (DoD 1) is the control, as ADR-002 says. A `CODEOWNERS` entry for `tools/**`, `packs/*.json` vocabularies and `.github/**` would make that review mandatory.
- **O-4, `catalog.yml` path filter.** It lists `tools/lib/pack-meta.mjs` and `tools/lib/quality.mjs`, but not `tools/lib/pack-changes.mjs`, whose `validateChangelog` is used by `build-catalog`. A change to that module alone would not trigger a catalogue rebuild on `main`. There is no impact today, because `catalog.json` does not depend on it.
- **O-5, URL facts accept a custom port** (`https://github.com:8443/x`). Pack `sources` reject ports, but URL facts do not. This is harmless (the host is still allowlisted), but it is inconsistent.
- **O-6, Node 22 not run locally.** The suite ran on Node 26. Nothing in the new code needs Node newer than 22 (it uses `--test` globs, `Object.hasOwn` and regex look-behind), but CI is the first Node 22 run.
- **O-7, browser test driver can hang (test tooling, Sprint 1 QA).** In `tests/e2e/cdp.mjs`, `send()` and `goto()` wait for CDP replies, and `send()` has no timeout. During one full-suite run on this machine, with a second, unrelated suite and its headless Edge running at the same time, one browser test file stopped making progress and the run never finished. The same symptom appeared in the other process, in `tests/e2e/content.test.mjs`. The run before it and the run after it passed. QA fixed the test tooling in this sprint:

- `send()` now fails after 30 s.
- The new Sprint 2 e2e file has test and hook timeouts and a bounded cleanup.

A hang now fails a test instead of blocking the run. The `site.yml` job limit (10 minutes) also bounds CI. This affects the test tooling only, not the site.
- **Accepted, not defects (per the sprint brief):** the OI-1, D1 and OI-2 release-blocker warnings; the 217-entry quality baseline, which makes `--release` fail by design; SEC-3 (unpinned actions); and the OI-7 assumption.

## 6. Verdict

**PASS.**

- All 16 Gherkin scenarios of US-27, US-28, US-29, US-30 and US-4 pass. Each is covered at unit level and through the real command-line tools.
- The Sprint 1 carry-overs SEC-1, SEC-2, SEC-5, DEF-1 to DEF-6 and PRE-1 hold. The `.gitattributes` change altered no pack hash compared with `sprint/1`.
- No defect is Critical, High or Medium.
- Line coverage is 97.76% overall, and every new file is at 89.8% or more (DoD: 80%).

The four Low defects (DEF-1 to DEF-4) do not block the sprint. They can go to the backlog, or to sprint-developer as hardening of the US-4 check: DEF-1 and DEF-3 in `tools/lib/site-check.mjs`, DEF-2 and DEF-4 in `tools/lib/facts.mjs`.

The DoD items that remain with the maintainer are unchanged from the development report: PR review (DoD 1), manual checks (DoD 3; the rendered DEF-1 and DEF-5 checks are now automated, which leaves only the GitHub-rendered Mermaid mindmap), and merge plus live smoke check (DoD 9).

## 7. Re-test after fix loop 1 (2026-11-28)

| Field | Value |
|---|---|
| Code under test | `sprint/2` at `25350c0`: fix commits `59cd7a3..25350c0` on `e2a57a8` (DEF-1 to DEF-4, SEC-1 to SEC-6, site repository rename) |
| Inputs | "Fix loop 1" section of `docs/03-development/sprint-2-report.md`, sections 1 to 6 of this report, `docs/05-security/sprint-2-security-report.md` |
| Environment | As before (Windows 11, Node 26.13.0, Git Bash, headless Edge). No dependency installed, nothing downloaded, nothing pushed |
| **Verdict** | **PASS** (see 7.7) |

### 7.1 What QA added

Both files are new, under `tests/integration/`. No production file was changed.

| File | What it covers |
|---|---|
| `validate-workflow.test.mjs` | Runs the **`run:` steps of `.github/workflows/validate.yml` itself**, extracted from the committed file, not a copy of its commands. Each step runs with `bash -eo pipefail` in a throwaway repository. Base branch = `origin/main`; working tree = the pull request. The emulation covers job and step `env:` (with `${{ github.base_ref }}` and the event author substituted), `GITHUB_ENV`, `RUNNER_TEMP`, `GITHUB_WORKSPACE`, `GITHUB_ACTIONS=true`, the `if:` condition, and "a failed step skips the rest". `uses:` steps are replaced by the repository set-up. On Windows it uses Git Bash, never the WSL launcher; if no POSIX bash is found it is skipped with a reason. 5 tests, about 39 s on Windows |
| `fix-loop-1-cli.test.mjs` | SEC-6 through `sync-facts.mjs` and `check-site.mjs`. Also the rename: each page footer, the marketplace lede, the hard-coded marketplace and `generator.js` repository links and the README live address all agree with `siteRepoUrl`; putting an old `NitroDeck.io` address back fails `check-site`. 4 tests |

### 7.2 Defects from the first test: verification

| Defect | Test (now without `todo`) | Assertions unchanged? | Result |
|---|---|---|---|
| DEF-1 | `site-check-cli`::DEF-1 (unquoted `href`, `>` inside `title`, unquoted relative link) | Yes. `git diff e2a57a8 -- tests/integration/site-check-cli.test.mjs` only removes the `todo` option on the four defect tests. The other changes are the `NitroDeck.io` to `NitroHub.io` value in two carry-over tests | **Fixed** |
| DEF-2 | `site-check-cli`::DEF-2 (`DATA-FACT="macPackCount"` with a stale 999) | Yes | **Fixed** |
| DEF-3 | `site-check-cli`::DEF-3 (`git&nbsp;clone`, `git <b>clone</b>`, `npm install` in `data.js`, `git clone` in `i18n.js` FR) | Yes | **Fixed** |
| DEF-4 | `site-check-cli`::DEF-4 ("send one file to 2 computers" is not rewritten) | Yes | **Fixed** |

Developer test changes, reviewed for weakening:
- `facts-hardening`: one SEC-1 message regex changed from "host ... is not allowed" to "not under an allowed host and path" (new wording, same rejection). Three URL values moved under `github.com/Ahmed-M-Hussein/` to fit the new SEC-6 prefixes. The DEF-3 allowlist fixture moved to whole-line form.
- `verification`: the "first introduction" fallback assertion was **replaced by stronger ones**. A base without the list now refuses even the real maintainer.
- `old-name`: one expectation changed from `intentional` to unlisted (`null`), because the allowlist entry was removed on purpose.

None of these weakens a check.

Exploratory probes of the fixes (library level, results as expected unless noted):
- **DEF-1:** `<A HREF=...>`, single-quoted `>`, `<` inside a value, protocol-relative `//e.com/`, unquoted `rel=noopener`, upper-case `REL`, multi-line tags and an unterminated `<a` are all handled. Links inside comments and scripts are ignored.
- **DEF-2:** mixed-case `Data-Fact`, `dAtA-fAcT-hReF`, `HIDDEN`, and an unsafe URL in an upper-case binding all work. An upper-case binding also blanks its count claim.
- **DEF-3:** `&#160;`, `&#xA0;`, a literal U+00A0, `GIT CLONE`, `git<!-- -->clone` and `git <a>clone</a>` are detected. Block-separated words (`<p>git</p><p>clone</p>`, `<br>`, `<td>`) and `digit clone` are not flagged. See O-10 for the remaining gaps.
- **DEF-4:** the committed guide has exactly 4 allowlisted lines (42, 46, 80, 451), none stale and none unbound. An entry does not apply to another file.

### 7.3 Security fixes (independently verified)

| Item | Verification | Result |
|---|---|---|
| SEC-1 (base-branch gate) | `validate-workflow` runs the real `validate.yml` steps. (a) A clean PR passes, both with `origin/main` present and when the step must fetch it. (b) The PR stubs `build-catalog.mjs` and `check-pack-changes.mjs` to exit 0, patches `isMaintainer = true`, adds its author to `tools/maintainers.json` and records Tested in app. The base copy still validates 50 packs and fails with `slack: only a maintainer can record Tested in app ("drive-by-contributor" is not in tools/maintainers.json)`; the same tree opened by the maintainer passes. (c) A new tag in the PR's `tags.json` is refused by the base vocabulary, and `minControls: 1` with an emptied baseline still fails `min-controls`. A separate scratch simulation also ran the same scenarios against a real bare `origin`, a `--no-ff` merge commit checkout (as `refs/pull/N/merge`), and a base built from `git archive` of `main` and `e2a57a8` | **Holds** |
| SEC-1 bootstrap (fail closed) | Base without `check-pack-changes.mjs`, or with a `build-catalog.mjs` that has no `--root`: the warning is printed, the PR's own tools run and pass, then "Refuse an untrusted result" exits 1 with `::error::`. Scratch runs against the real `main` (`ec94e77`, no gate) and `e2a57a8` (gate without `--root`) behave the same way. If the base lacks `build-catalog.mjs` entirely, the job also fails | **Holds** |
| SEC-1 residual | Scratch simulation: a PR that **also edits `validate.yml`** (sets `GATE_TOOLS` to its own `tools/`) and patches `isMaintainer` **passes**. This is the gap the development report leaves to GitHub settings (maintainer action 2: CODEOWNERS with "Require review from Code Owners" and required checks). It is not a code defect, but it is real until those settings are on. See O-8 | As documented |
| SEC-2 | `verification` and `base-tools-cli`::SEC-2 pass. The CLI against `sprint/1` warns "nobody counts as a maintainer". There is no fallback to the working tree any more | **Holds** |
| SEC-3 | All three workflows use `owner/repo@<40 hex> # vX.Y.Z` (`base-tools-cli`::SEC-3). `dependabot.yml` is present. `persist-credentials: false` is set on `site.yml` and `validate.yml` | **Holds** (SHAs not re-verified online; nothing downloaded) |
| SEC-4 | `site-check`::SEC-4 and `facts-hardening`::SEC-4 timing bounds pass | **Holds** |
| SEC-5 | `catalog.yml` reviewed: `timeout-minutes: 10`; `concurrency` group `catalog` without cancellation; `ref: main`; `persist-credentials: false`; `tools/lib/pack-changes.mjs` in the path filter. The token reaches git only as a masked `http.https://github.com/.extraheader` on the push command | **Holds** (first real run is on GitHub) |
| SEC-6 | 25 library probes, plus `fix-loop-1-cli` through the CLI. Another user's repository, `Ahmed-M-Hussein-evil`, `/../`, `%2e%2e`, `%2F..%2F`, `www.github.com`, a trailing-dot host, punycode or Cyrillic look-alikes, `github.io.evil.example`, a fragment or query smuggling, and `:443`, `:8443` and empty `:` ports are all rejected. For those values `sync-facts` exits 1 and writes no page, and `check-site` names `siteRepoUrl`. A lower-case login is accepted and stamped into all 5 footers | **Holds** (see O-9 for harmless forms that are accepted) |

### 7.4 Acceptance criteria re-run (US-27, US-28, US-29, US-30, US-4)

Every test in the section 2 plan was re-run at `25350c0` and passes: all 17 rows and all 16 Gherkin scenarios, at unit level and through the command-line tools. The Sprint 1 carry-over checks in 2.1 (SEC-1, SEC-2, SEC-5, DEF-1 to DEF-6, PRE-1) also still pass, as do the Sprint 1 US-1, US-2, US-3, US-5 and US-6 scenarios, including the browser tests. The security fixes broke no acceptance criterion. The only behavioural change visible to a scenario is the new SEC-6 wording ("not under an allowed host and path").

| US | Scenario | Test file::name | Pass/Fail |
|---|---|---|---|
| US-27 | All 4 scenarios | `pack-meta.test.mjs` and `integration/catalog-cli.test.mjs` (section 2 names) | Pass |
| US-28 | All 4 scenarios plus the ratchet | `quality.test.mjs`, `integration/catalog-cli.test.mjs`, `integration/pr-check-cli.test.mjs` | Pass |
| US-29 | All 3 scenarios | `verification.test.mjs`, `integration/catalog-cli.test.mjs`, `integration/pr-check-cli.test.mjs`; plus `integration/validate-workflow.test.mjs`::tampered gate code ... (through the real workflow steps) | Pass |
| US-30 | All 3 scenarios | `versioning.test.mjs`, `integration/versioning-cli.test.mjs` | Pass |
| US-4 | All 3 scenarios | `site-check.test.mjs`, `integration/site-check-cli.test.mjs` | Pass |
| Fix loop | SEC-1 workflow, bootstrap | `integration/validate-workflow.test.mjs` (5 tests) | Pass |
| Fix loop | SEC-6 CLI, rename | `integration/fix-loop-1-cli.test.mjs` (4 tests) | Pass |

### 7.5 Results

Command: `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/**/*.test.mjs"`, run with an outer `timeout 600`.

| Run | Tests | Passed | Failed | Skipped | Todo | Time |
|---|---|---|---|---|---|---|
| Before the new QA files | 218 | 218 | 0 | 0 | 0 | 85 s |
| **Final (with the 9 new QA tests)** | **227** | **227** | **0** | **0** | **0** | 89 s |

**Coverage (final run):** 98.24% of lines, 91.67% of branches and 98.05% of functions overall. Line coverage per file:

- 100%: `facts.mjs`, `site-check.mjs` (branches 96.58%), `build-catalog.mjs`, `check-pack-changes.mjs` (branches 93.02%), `pack-changes.mjs`, `pack-meta.mjs` and `quality.mjs`.
- Below 100%: `check-site.mjs` 90.48% (CLI entry; it runs as a child process) and `sync-layout.mjs` 82.50%.
- The DoD requires 80% or more: **met**.

**Repository checks** (all on `25350c0`):

| Check | Exit | Result |
|---|---|---|
| `build-catalog.mjs --check`, `--validate`, `--validate --root .` | 0 | |
| `build-catalog.mjs --validate --release` | 1 | Expected: the 217-entry baseline |
| `sync-facts.mjs --check` | 0 | |
| `sync-layout.mjs --check` | 0 | |
| `check-site.mjs` | 0 | 15 release-blocker warnings. The OI-1 message now says the releases URL is not publicly reachable |
| `check-site.mjs --release` | 1 | Expected: the 15 blockers |
| `check-pack-changes.mjs --base e2a57a8` | 0 | Same result with `--author Ahmed-M-Hussein` and with `--author someone-else` |
| `check-pack-changes.mjs --base sprint/1` | 0 | Warns that nobody counts as a maintainer (SEC-2) |

Timings:
- `check-site`: 186 ms.
- `build-catalog --validate`: 161 ms.
- `check-pack-changes`: 4.5 s. The US-4 "within 10 minutes" and NFR-9 checks still pass.

The test runs left no change in the working tree.

**Rename consistency:**
- `siteRepoUrl` is `https://github.com/Ahmed-M-Hussein/NitroHub.io`, stamped into all 5 footers and the marketplace lede.
- The hard-coded links agree with it: `marketplace.html:70-71`, `generator.js:24`, the README live address and the CHANGELOG compare links.
- No page, script, tool or JSON file names `NitroDeck.io`. `releasesUrl` is unchanged and still a release blocker (OI-1).
- Outside the site, `NitroDeck.io` remains in `docs/video-production/MotionFilm.cs:165` and `build-film.ps1:60` (DEF-5) and in the historical `docs/06-release/release-0.1.0.md` (correct as history).

### 7.6 Defects

Fix loop 1 closes DEF-1, DEF-2, DEF-3 and DEF-4. One new Low defect is open. No defect is Critical, High or Medium.

#### DEF-5 (Low) Rename: the video sources still render the old `NitroDeck.io` address on the end card
- **Story:** site repository rename (fix loop 1, `85fdf8f`); US-1 old name.
- **Steps:** `git grep -n "NitroDeck\.io" -- docs/video-production`.
- **Expected:** the end card the scripts draw matches the brief (`docs/video-production/90-second-film.md:18`, now `https://ahmed-m-hussein.github.io/NitroHub.io/`). The development report says "the video end card are updated too".
- **Actual:**
  - `docs/video-production/MotionFilm.cs:165` draws `ahmed-m-hussein.github.io/NitroDeck.io/`.
  - `docs/video-production/build-film.ps1:60` draws `NitroDeck.io/`.
  - The rename commit says the old Pages URL returns 404, so a re-rendered film would advertise a dead address.
  - The old-name check does not scan `docs/video-production/`, so CI does not catch this.
- **Effect:** marketing tooling only; no site page or tool is affected. The directory also tracks a compiled `__pycache__/render-film.cpython-315.pyc`, which should not be in git (hygiene; both files come from `main`, `ec94e77`).

### 7.6.1 Observations (not defects)

- **O-8, the workflow file is still PR-controlled (documented residual of SEC-1).**
  - A pull request that edits `validate.yml` so that `GATE_TOOLS` points to its own `tools/`, and patches the gate, passes (scratch simulation).
  - Only the GitHub settings in maintainer action 2 close this: a ruleset with "Require review from Code Owners" and the required checks.
  - Until they are on, a green "Validate packs" check is only trustworthy when `.github/` is unchanged in the pull request.
  - Maintainer action 1 also applies: merge `sprint/2` by review. Every pack PR against today's `main` ends in the bootstrap failure, by design.
- **O-9, harmless URL forms that SEC-6 accepts.** None of them can leave the project's host and path prefix. Rejecting a raw `@` and leading or trailing whitespace would make the rule stricter and consistent with pack `sources`. The accepted forms are:
  - empty user info (`https://@github.com/Ahmed-M-Hussein/x`, `https://:@...`);
  - backslash separators (`https://github.com\Ahmed-M-Hussein\x`, which browsers normalise the same way);
  - a leading space;
  - `/Ahmed-M-Hussein/..%2fevil` (stays under the prefix on GitHub).
- **O-10, limits of the developer-term scan (DEF-3 fix).** None of these occurs in the three scanned scripts or on the pages today:
  - String concatenation is not joined (`"git " + "clone"`).
  - A regular-expression literal that contains a quote hides the strings after it. The development report already lists this.
  - `&#32;` is not read as a space.
  - `a<b>git</b> clone` is a false positive, because it renders as "agit clone".
- **O-11, hung test runners still alive (not killed, as instructed).** Neither process affected this re-test, which ran in separate temporary copies.
  - PID 29592: `node --test tests/**/*.test.mjs`, started 20:41.
  - PID 28180: `node --test --experimental-test-coverage ...`, started 21:19.
  - Both are still running at the time of this re-test. The development report says they "were not running during these runs".
  - They are earlier suite runs from another session; their working directory was not checked. Stop them by hand if they are no longer wanted.
- **O-12, hard-coded repository links.** `marketplace.html:70-71` (submission guide, pack files) and `generator.js:24` (`REPO`) are not bound to `siteRepoUrl`, so a future rename needs a manual edit. `fix-loop-1-cli`::Rename now pins them to the fact, so a drift fails the tests.
- **Closed observations:** O-1 by SEC-2; O-3 by SEC-1 (except the workflow file; see O-8); O-4 by SEC-5; O-5 by SEC-6.

### 7.7 Verdict after fix loop 1

**PASS.**

- All 16 Gherkin scenarios of US-27, US-28, US-29, US-30 and US-4 pass again at `25350c0`, at unit level and through the command-line tools. US-29 also passes through the real `validate.yml` steps.
- DEF-1 to DEF-4 are fixed. Their reproductions run without `todo` and pass, and their assertions were not changed.
- SEC-1 to SEC-6 hold:
  - The base copy's verdict wins over tampered PR tools, maintainers and rules.
  - A base without the gate fails closed.
  - URL facts are limited to the project prefixes, without ports.
- The rename is consistent on every page.
- 227 of 227 tests pass (0 failed, 0 skipped, 0 todo). Line coverage is 98.24% (DoD: 80%).
- No defect is Critical, High or Medium. DEF-5 (Low, video sources) does not block the sprint and can go to the backlog or to sprint-developer as a small clean-up.
- Before trusting the pack gate, the maintainer must still complete actions 1 and 2 of the development report (O-8).
