# Sprint 2 test report: "Catalogue quality gate in place"

| Field | Value |
|---|---|
| Sprint | 2 (US-27, US-28, US-29, US-30, US-4; 19 points) |
| Date | 2026-11-28 |
| Branch / code under test | `sprint/2` at `6859d23` (commits `d739ae8..6859d23` on `218206d`, the `sprint/1` tip) |
| Inputs | `docs/02-stories/backlog.md`, `definition-of-done.md`, `docs/03-development/sprint-2-report.md`, `adr-002-pack-metadata-and-gates.md`, `docs/04-testing/sprint-1-test-report.md`, `docs/05-security/sprint-1-security-report.md` |
| Environment | Windows 11, Node 26.13.0 (CI uses Node 22), git with `core.autocrlf=true`, Microsoft Edge (headless) for the browser tests. No dependency installed, nothing downloaded |
| **Verdict** | **PASS**. All 18 acceptance scenarios pass. The Sprint 1 carry-over fixes hold. There are no Critical or High defects. Line coverage is 97.8%, above the DoD threshold of 80%. Four Low defects are open; see section 4 |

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
