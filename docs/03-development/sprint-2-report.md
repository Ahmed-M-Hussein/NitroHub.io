# Sprint 2 development report: "Catalogue quality gate in place"

| Field | Value |
|---|---|
| Sprint | 2 (19 points, 5 stories) |
| Date | 2026-11-28 |
| Branch | `sprint/2`, from the tip of `sprint/1` (`218206d`, the prepared v0.1.0 release). Not pushed, not merged, not tagged |
| Inputs | `docs/02-stories/sprint-plan.md`, `backlog.md`, `definition-of-done.md`, `docs/01-brd/BRD.md` v0.2, `docs/04-testing/sprint-1-test-report.md`, `docs/05-security/sprint-1-security-report.md` |
| Result | 5 of 5 stories implemented. Carry-overs SEC-1, SEC-2, DEF-1 to DEF-6 and PRE-1 fixed; SEC-5 fixed by the new check; SEC-3 deferred (see section 4). 165 of 165 tests pass (unit, integration and browser), 0 `todo` |

## 1. Stories

| Story | Title | Pts | Status | Commit |
|---|---|---|---|---|
| US-27 | Optional pack metadata fields in the meta file and catalogue | 5 | Done (dev) | `3029fdd` |
| US-28 | Catalogue quality gate with a ratcheting baseline | 5 | Done (dev); baseline holds 217 known failures | `d519b2c` |
| US-29 | Verification levels and the "Tested in app" record | 3 | Done (dev); OI-7 assumed as proposed | `d2f7f37` |
| US-30 | Enforce pack version bumps and change notes | 3 | Done (dev) | `cfd2a40` |
| US-4 | Automated site-consistency check in CI | 3 | Done (dev) | `4142e39` |

Other commits on the branch:

| Commit | Content |
|---|---|
| `d739ae8` | `chore`: `.gitattributes` for LF pack files (PRE-1) |
| `bbde4d8` | `fix`: SEC-1, SEC-2, DEF-1 to DEF-5 |
| `e1caaf2` | `test`: DEF-6 |

"Done (dev)" means every developer-side DoD item is met. These DoD items remain with the maintainer:

- DoD 1: pull request review
- DoD 3: the manual checks in section 6
- DoD 9: merge and live smoke check

`docs/workflow-status.md` was not edited.

**Assumption (OI-7).** As the sprint plan says, this sprint assumes the BRD proposal:

- "Tested in app" is recorded per platform (`mac` or `windows`).
- "Untested" is never used for marketplace packs. It only describes packs outside the marketplace, such as generator exports.

If the stakeholder decides otherwise, the change is small: `verificationLevel()` and the `level` check in `tools/lib/pack-meta.mjs`.

## 2. Acceptance criteria and how each is met

### US-27: Optional pack metadata fields

**Design.** New optional fields are allowed in `packs/<id>.meta.json`:

- `tags`
- `version`
- `added`, `updated`
- `verification`
- `sources`
- `assumptions`
- `platformNote`
- `macEquivalent`
- `minControlsJustification`

`tools/lib/pack-meta.mjs` validates them and `tools/build-catalog.mjs` copies them into `catalog.json`. Unknown meta fields are rejected.

The vocabularies are data files:

- `packs/tags.json`: 33 tags.
- `packs/source-domains.json`: 37 vendor documentation hosts taken from `docs/control-pack-review.json`. Every source URL in that review passes.
- `tools/maintainers.json`.

| Scenario | How it is met | Automated by |
|---|---|---|
| Pack without new fields stays valid | All 50 meta files keep only the original fields; `--validate` passes | `tests/pack-meta.test.mjs` "Pack without new fields stays valid" |
| Pack with new fields is published | Tags, `1.2.0`, `2026-12-01` and verification appear in `catalog.json`. The pack file bytes and SHA-256 are unchanged. All 50 committed hashes are identical to Sprint 1 | "Pack with new fields is published to the catalogue" |
| Unsafe values are rejected | `zoom: meta.tags "javascript:alert(1)" is not a tag slug`; `zoom: meta.sources "http://unknown.example/x" must use https`. An https URL to a host not on the allowlist is also rejected, as are credentials and custom ports | "Unsafe values are rejected, naming the field and pack id" |
| Pack file is untouched | `pack-schema.js` is byte-identical to Sprint 1 (SHA-256 pinned in the test). Pack files still reject `tags`, `verification` and similar fields | "Pack file is untouched by the feature" |

Further rules, each with a unit test:

- Free text cannot contain markup, URLs, file paths or control characters.
- `macEquivalent` must name another published Mac pack.
- `minControlsJustification` needs `reason`, `approvedBy` (a maintainer) and `date`.
- `updated` cannot be earlier than `added`.

### US-28: Catalogue quality gate with a ratcheting baseline

**Design.** `tools/lib/quality.mjs` runs inside `build-catalog`, in every mode. The rules are:

- `description-missing`, `description-generic`, `description-duplicate`, `description-length` (1 to 3 sentences)
- `tags-min` (2 or more)
- `version-missing`, `updated-missing`
- `min-controls`: 8 or more meaningful top-level controls. A group counts once; a repeated label or binding does not count.
- `windows-only-note`: needed unless the pack is on the BR-20 list in `tools/quality-config.json`
- `category-size`: 2 or more packs per category

`tools/quality-baseline.json` lists today's 217 failures:

| Rule | Packs | Fixed by |
|---|---|---|
| `description-generic` | 50 | US-34, US-35 |
| `tags-min` | 50 | US-33 |
| `version-missing` | 50 | US-31 |
| `updated-missing` | 50 | US-31 |
| `min-controls` | 9 (exactly the BR-19 thin list) | US-36, US-37 |
| `windows-only-note` | 8 (the BR-20 Windows-only apps) | US-41 |

| Scenario | How it is met | Automated by |
|---|---|---|
| Complete pack passes | A new pack with a unique description, 3 tags, version, date, derived level and 12 controls passes | `tests/quality.test.mjs` "Complete pack passes" |
| New thin pack is rejected | `thinapp: below 8 meaningful controls (5 of 8; ...) [min-controls]` | "New thin pack is rejected" |
| Existing failure tolerated only through the baseline | `docker` passes while listed. At 8 controls and still listed, the build fails with `docker: min-controls now passes; remove fixed entry from baseline` | "Existing failure is tolerated only through the baseline" |
| Generic description rejected | `genericapp: generic description ...` | "Generic description rejected" |

Two more rules:

- Pull requests may only remove baseline entries. `tools/check-pack-changes.mjs` enforces this against the base branch.
- `build-catalog --release` fails while the baseline is not empty. `check-site` reports a non-empty baseline as a release blocker.

### US-29: Verification levels and "Tested in app"

| Scenario | How it is met | Automated by |
|---|---|---|
| Schema-validated is automatic | Every catalogue pack without a record has `"verification": { "level": "schema-validated" }` | `tests/verification.test.mjs` "Schema-validated is automatic" |
| Tested in app needs a maintainer | A non-maintainer adds `{ platform: "mac", date: "2026-12-10", appVersion: "1.8.0" }`. The check fails with `slack: only a maintainer can record Tested in app ("drive-by-contributor" is not in tools/maintainers.json)`. Verified through the library and the CLI, using `PR_AUTHOR` the way CI sets it | "Tested in app needs a maintainer" (both tests) |
| Level is never raised automatically | The level is derived. A hand-written `tested-in-app` without a record fails validation, and `untested` is refused. A record is valid only for a platform the pack supports | "Level is never raised automatically" |

**Security.** The maintainers list is read from the base branch, so a pull request that adds its own author to `tools/maintainers.json` still fails (tested).

The PR author is passed through `env:`, never interpolated into `run:`. This avoids script injection.

### US-30: Version bumps and change notes

`tools/lib/pack-changes.mjs` compares each pack with the base branch. A pack counts as changed when its pack file changes or one of its visitor-facing meta fields changes. A changed pack needs all three of these:

- a higher `version`
- a newer `updated` date
- an entry in `packs/changelog.json` with `pack`, `version`, `date`, `type` and `note`

Further rules:

- The changelog is append-only, and `build-catalog` validates its structure.
- **Enrolment rule:** recording the first version of an existing pack (the US-31 backfill) needs no change note, unless the pack file also changes in that pull request. Without this rule, US-31 would need 50 placeholder notes.

| Scenario | How it is met | Automated by |
|---|---|---|
| Change with bump and note passes | `zoom` goes from 1.0.0 to 1.1.0, with a new date and a `changed` entry: the check passes | `tests/versioning.test.mjs` "Change with bump and note passes" |
| Change without bump fails | `zoom: version must increase (still 1.0.0)`, plus the date and note requirements | "Change without bump fails" |
| Removed pack is recorded | `zoom: add a changelog entry of type "removed" to packs/changelog.json ...` until the entry is added | "Removed pack is recorded" |

Also tested:

- New packs need a version, an `added` date and an `added` entry.
- Versions never decrease or disappear.
- A change to a display field counts; bookkeeping-only edits do not.

### US-4: Automated site-consistency check in CI

`tools/check-site.mjs` runs in `.github/workflows/site.yml` on every pull request that touches HTML, JS, JSON, CSS, Markdown, `docs/` or `tools/`. The job has a 10-minute timeout. Every problem is reported as `file:line: message`.

Rules:

- **Old name:** not allowed unless it is on the allowlist.
- **Facts:** `sync-facts --check`, which now also covers URL safety, binding syntax, and count claims in `docs/feature-guide.md`.
- **Layout:** `sync-layout --check`.
- **Links:** relative links (`href`/`src`, and Markdown links outside code fences) and `#anchors` must resolve. `javascript:` and other schemes are rejected.
- **External links:** `<a>` elements to external hosts, and those bound with `data-fact-href`, need `rel="noopener"`.
- **Developer terms:** `git clone`, `dotnet` and `npm install` are not allowed in visible text on visitor pages.
- **Release blockers:** missing release facts and a non-empty quality baseline. These are warnings, and failures with `--release`.

| Scenario | How it is met | Automated by |
|---|---|---|
| Clean pull request passes | A `features.html` change with a valid link, an anchor and a bound fact passes in under 1 s locally. The committed site passes | `tests/site-check.test.mjs` "Clean pull request passes"; a workflow test checks the CI step and the timeout |
| External link without noopener | `features.html:<line>: external link https://example.com needs rel="noopener"` | "External link without noopener ..." |
| Release blockers only fail in release mode | With an empty App Store URL, the normal run exits 0 with `Warning: release blocker: App Store URL missing (OI-1)`; `--release` exits 1 | "Release blockers only fail in release mode" |

**Found and fixed by the new check:**

- The two marketplace links without `rel="noopener"` (SEC-5).
- Nine links in `docs/feature-guide.md` that point to documents that exist only in the app repository: `../site/`, `ai/README.md`, `security.md` and others. They are now plain text that names the app repository. The "interactive version" link now goes to `features.html`.

## 3. Carry-over fixes from Sprint 1

| Item | Fix | Test |
|---|---|---|
| SEC-1 / DEF-4 | `validateFacts` and `urlFactError` in `tools/lib/facts.mjs`. Every non-empty `*Url` fact, and every `data-fact-href` value, must parse with `new URL()`, use `https:`, have no credentials, and use an allowed host (`github.com`, `apps.apple.com`, `play.google.com`, `ahmed-m-hussein.github.io`). `sync-facts` (both modes) fails and writes nothing | `tests/facts-hardening.test.mjs` (SEC-1 tests: `javascript:`, `data:`, `http:`, `htps:`, unknown host, credentials); `defects.test.mjs` DEF-4 |
| SEC-2 | The href is inserted with a replacer function. `escapeAttr` also escapes `'` | "SEC-2: $-patterns ... never expanded" (covers `$'`, `` $` ``, `$&`, `$1`, `$$`, and is stable on a second run) |
| DEF-2 | Bindings may use single or double quotes; both are stamped and checked. A `data-fact` element with nested markup, or an unquoted binding attribute, is an error. Both are reported with file and line | `defects.test.mjs` DEF-2 (both); `facts-hardening.test.mjs` DEF-2 tests |
| DEF-1 | Every "up to four computers" claim is bound to `maxComputers` or uses `{fact.maxComputers}`. This covers `index.html` (`f4.t`, `b5.p`), `features.html` (`x.a.lede`), `data.js` (feature card and FAQ), the feature guide ("Up to 4 agents" and the Mermaid "Up to 4 computers") and the FR/AR strings in `i18n.js` and `i18n-features.js`. The detector now also finds number words ("four computers") | `defects.test.mjs` DEF-1 |
| DEF-3 | Variants are now detected: `&nbsp;`/`&#160;`/U+00A0, "50+ packs", "Mac compatible" without a hyphen, up to two words before the keyword ("19 AI assistant providers"), number words, and the keywords "agents" and "Macs". `docs/feature-guide.md` is scanned. The Mermaid nodes "16 tile types", "19 providers" and "Up to 4 computers" cannot hold markup. They are listed in `tools/count-claim-allowlist.json`, pinned to `tileTypeCount`, `aiProviderCount` and `maxComputers`; the sync rewrites their numbers and `--check` reports them when stale. "two agents" (a tour step) is allowlisted as "not a count claim", with that reason | `defects.test.mjs` DEF-3; `facts-hardening.test.mjs` DEF-3 tests |
| DEF-5 (trivial, done) | The mobile app card now reads "iPhone, iPad & Android" / "Use your phone or tablet ...". The FAQ answer "What do I need" now names iPhone and Android phones. All in EN, FR and AR | `defects.test.mjs` DEF-5 |
| DEF-6 | `tests/i18n-runtime.test.mjs` runs `i18n.js` in a `vm` context with a small fake DOM. It covers fact reading, `{fact.x}` substitution, unknown placeholders, `{var}`, language and direction, persistence and `extend`. `i18n.js` line coverage: 98.9% | `tests/i18n-runtime.test.mjs` |
| PRE-1 | See "CRLF and `.gitattributes`" below | `build-catalog --check` now passes on this Windows checkout |
| SEC-5 | `rel="noopener"` added on `marketplace.html` lines 70 and 71; the US-4 check enforces it from now on | `site-check.test.mjs` |
| SEC-3 | **Not done.** See section 4 | n/a |

All six QA defect tests in `tests/integration/defects.test.mjs` now run as normal tests: the `todo` flags are removed and all pass.

One Sprint 1 unit test was updated on purpose. `facts.test.mjs` "findUnboundCounts flags ..." expected "Four computers" to be ignored. The DEF-1 and DEF-3 fixes now report it, by design, and the test asserts that.

**CRLF and `.gitattributes` (PRE-1).** The new `.gitattributes` has two rules:

```
packs/*.json text eol=lf
catalog.json text eol=lf
```

Why this does not change pack hashes on Linux CI:

- `git ls-files --eol` shows that every one of these files is already stored with LF in the repository (`i/lf`).
- The attribute only controls how the files are written to the working tree. Linux checkouts already get LF, so their bytes, and the SHA-256 values in `catalog.json`, do not change.
- On Windows with `core.autocrlf=true`, the attribute overrides autocrlf for these paths. They are now checked out with LF, so local hashes match CI.

I checked this. After the change, `build-catalog --check` passes locally, and all 50 `sha256` values in `catalog.json` are identical to `sprint/1`.

Existing Windows clones need a one-time refresh of those files, because git does not rewrite unchanged files when attributes change. For example:

```sh
rm packs/*.json catalog.json && git checkout -- packs catalog.json
```

## 4. Not done, or done differently

- **SEC-3 (pin actions to commit SHAs).** I could not confirm the SHAs for `actions/checkout@v4` and `actions/setup-node@v4` without a network lookup. Pinning to a SHA from memory risks breaking CI or pinning the wrong code. So the tags are unchanged, and `site.yml` has a comment that records the open item. To fix it, look up the SHAs, for example with `git ls-remote https://github.com/actions/checkout refs/tags/v4.*`. Then pin all three workflows with `# vX.Y.Z` comments and add Dependabot for `github-actions`.
- **DEF-5** was done (it was trivial). The FAQ answer with the same tablet-only wording was also fixed.
- **Count claims in translated dictionaries.** These strings are not scanned for counts. The keywords are English, and translations that bind facts are already checked by `tests/i18n-facts.test.mjs`.

## 5. Files changed per story

| Story or fix | Files |
|---|---|
| PRE-1 | New: `.gitattributes` |
| US-27 | New: `tools/lib/pack-meta.mjs`, `packs/tags.json`, `packs/source-domains.json`, `tools/maintainers.json`, `tests/pack-meta.test.mjs`, `tests/pack-site.mjs`. Changed: `tools/build-catalog.mjs` (module with `run()`, meta validation, optional fields), `catalog.json` (regenerated: `verification.level` on every pack, hashes unchanged), `CONTRIBUTING.md`, `README.md` |
| US-28 | New: `tools/lib/quality.mjs`, `tools/quality-config.json`, `tools/quality-baseline.json`, `tests/quality.test.mjs`. Changed: `tools/build-catalog.mjs` (gate, `--release`), `.github/workflows/catalog.yml` (paths), `.github/workflows/validate.yml` (step name), `CONTRIBUTING.md`, `tests/pack-meta.test.mjs` |
| US-29 | New: `tools/lib/pack-changes.mjs`, `tools/check-pack-changes.mjs`, `tests/git-repo.mjs`, `tests/verification.test.mjs`. Changed: `.github/workflows/validate.yml` (`fetch-depth: 0`, PR check, timeout), `CONTRIBUTING.md` |
| US-30 | New: `packs/changelog.json`, `tests/versioning.test.mjs`. Changed: `tools/lib/pack-changes.mjs`, `tools/build-catalog.mjs` (changelog validation), `validate.yml`, `CONTRIBUTING.md` |
| Fixes (SEC-1, SEC-2, DEF-1 to DEF-5) | New: `tools/count-claim-allowlist.json`, `tests/facts-hardening.test.mjs`. Changed: `tools/lib/facts.mjs`, `tools/sync-facts.mjs`, `index.html`, `features.html`, `data.js`, `i18n.js`, `i18n-features.js`, `docs/feature-guide.md`, `tests/facts.test.mjs`, `tests/integration/defects.test.mjs` |
| DEF-6 | New: `tests/i18n-runtime.test.mjs` |
| US-4 | New: `tools/check-site.mjs`, `tools/lib/site-check.mjs`, `tests/site-check.test.mjs`. Changed: `.github/workflows/site.yml`, `marketplace.html` (noopener), `docs/feature-guide.md` (links), `README.md` |
| Docs | New: `docs/03-development/adr-002-pack-metadata-and-gates.md`, this report |

Pack files (`packs/*.nitrohub-pack.json`), meta files (`packs/*.meta.json`) and `pack-schema.js` are unchanged.

## 6. Tests and coverage

Command: `node --test --experimental-test-coverage "tests/**/*.test.mjs"`. It ran on Node 26 locally; CI uses Node 22. The browser tests ran in headless Edge.

- **165 tests: 165 passed, 0 failed, 0 todo, 0 skipped.** Sprint 1 ended with 90 passing and 6 todo.
- Line coverage of new and changed code:

| File | Lines | Branches | Note |
|---|---|---|---|
| `tools/lib/pack-meta.mjs` | 100% | 99.4% | |
| `tools/lib/quality.mjs` | 100% | 95.5% | |
| `tools/lib/pack-changes.mjs` | 100% | 99.1% | |
| `tools/lib/site-check.mjs` | 100% | 100% | |
| `tools/lib/facts.mjs` | 100% | 100% | |
| `tools/check-pack-changes.mjs` | 100% | 85.0% | The CLI is exercised in child processes |
| `tools/build-catalog.mjs` | 96.2% | 86.2% | The uncovered lines are the command-line entry block |
| `tools/sync-facts.mjs` | 91.1% | 94.4% | The uncovered lines are the command-line entry block |
| `tools/check-site.mjs` | 89.8% | 87.5% | The uncovered lines are the command-line entry block (also run as a child process in tests) |
| `i18n.js` (DEF-6) | 98.9% | 78.6% | |
| **All files** | **98.0%** | **89.5%** | Every new file is above the 80% DoD threshold |

Repository checks on the final commit:

| Command | Result |
|---|---|
| `node tools/check-site.mjs` | Passes with 15 release-blocker warnings: 14 facts (OI-1, D1, OI-2) and the quality baseline |
| `node tools/check-site.mjs --release` | Fails, as expected until the release blockers are resolved |
| `node tools/build-catalog.mjs --check` | Passes on Windows too (PRE-1 fixed); 217 baseline failures tolerated |
| `node tools/build-catalog.mjs --validate --release` | Fails, as expected until the baseline is empty |
| `node tools/sync-layout.mjs --check` | Passes |
| `node tools/check-pack-changes.mjs --base sprint/1 --author Ahmed-M-Hussein` | Passes. It warns that `tools/maintainers.json` is introduced by this branch, which is expected the first time |

Manual checks to record in the pull request (DoD 3):

- Open `features.html` in EN, FR and AR. The mobile app card reads "iPhone, iPad & Android". The "up to 4 computers" lines show 4 and are translated.
- Open `index.html` in FR and AR. The `f4.t` and `b5.p` lines show the number 4.
- Confirm that the GitHub-rendered `docs/feature-guide.md` mindmap still renders.

## 7. How to run locally

```sh
python -m http.server 8765                              # then open http://localhost:8765/
node tools/check-site.mjs                               # what CI runs on every pull request (--release for release mode)
node tools/build-catalog.mjs --validate                 # pack validation and quality gate (--release: baseline must be empty)
node tools/build-catalog.mjs                            # rebuild catalog.json
node tools/check-pack-changes.mjs --base origin/main --author <login>   # versions, change notes, Tested in app
node tools/sync-facts.mjs                               # re-stamp facts (also rewrites allowlisted count claims)
node tools/sync-layout.mjs                              # re-stamp header and footer
node --test "tests/**/*.test.mjs"                       # all tests (add --experimental-test-coverage)
```

There is no install step and no new dependency. There are no secrets or environment variables. The `PR_AUTHOR` variable is set by CI from the pull request event, so `.env.example` is not needed.

## 8. ADRs

- `docs/03-development/adr-002-pack-metadata-and-gates.md`, new. It covers:
  - site-side metadata
  - the derived verification level
  - the gate in `build-catalog` with a ratcheting baseline
  - base-branch pull request checks, with the maintainers list read from the base
  - the count-claim allowlist pinned to facts
- ADR-001 still applies. Its binding contract (quoted attributes, plain text inside `data-fact`) is now enforced.

## 9. Known limitations and tech debt

**Quality gate heuristics**

- "Meaningful controls" counts unique top-level labels and bindings, and a group counts once. Placeholder tiles with unique labels still count, so maintainer review remains the backstop.
- The sentence count splits on `.`, `!` or `?` followed by a space. Abbreviations such as "e.g." count as sentence ends.
- The gate still uses the 11 current categories. US-33 switches to the 13 BR-18 categories. Every category has 2 or more packs today.

**Pull request check**

- The maintainer rule trusts the pull request author that GitHub reports. Commits pushed by someone else to a maintainer's PR are not distinguished. This relies on branch protection with required maintainer review (DoD 1).
- The first time `tools/maintainers.json` is introduced, the working-tree copy is used, with a warning.
- Make "Validate packs" and "Site checks" required status checks in branch protection. Otherwise a failing check does not block a merge.

**Site check**

- Links built at runtime by JavaScript (`generator.js`, `marketplace.js`) are not scanned for `noopener`. Their targets are fixed in code today.
- Anchors created only by JavaScript would be reported as broken. None exist today.

**Allowlists and vocabularies**

- `URL_FACT_HOSTS` is a constant in `tools/lib/facts.mjs`. A new store or download host needs a reviewed code change.
- `macEquivalent` must name an existing published Mac pack. The wave 2 Mac equivalents (Finder and others) can only be linked once they exist (US-41, US-69).
- The tag vocabulary is a first draft. US-33 will refine it while it applies the tags.

## 10. Blockers and open questions

**Blockers.** There are none for this sprint. These release blockers carry over from Sprint 1: OI-1 store URLs and repository rename, D1 desktop versions and dates, and OI-2 minimums and signing. The quality baseline (217 entries) is a new release blocker by design. It empties as Sprints 3 to 8 land.

**Open questions for the stakeholder or maintainer:**

1. **OI-7:** please confirm per-platform "Tested in app" and no "Untested" in the marketplace. This sprint assumes both.
2. **NFR-4** (sprint plan question 5): vendor source URLs are allowed only in meta files and `catalog.json`, and only on hosts listed in `packs/source-domains.json`. Is that acceptable?
3. **Description length** (sprint plan question 6): the 200-character limit stays. Should it rise to about 300 before US-34 and US-35?
4. **`tools/maintainers.json`** lists `Ahmed-M-Hussein` only. Should anyone else be able to record "Tested in app" or approve justifications?
5. **SEC-3:** may the maintainer, or a networked pipeline step, look up and pin the action SHAs, and enable Dependabot for `github-actions`?
6. **Feature guide links:** links to app-repository documents are now plain text. Should any of them point to public URLs instead, if the app repository's docs are public?

## Fix loop 1 (2026-11-28)

Branch `sprint/2`, on top of `e2a57a8`. Scope: the four QA defects in `docs/04-testing/sprint-2-test-report.md`, the six security findings in `docs/05-security/sprint-2-security-report.md`, and the site repository rename. No new dependencies; nothing was downloaded. Nothing was pushed.

### Fixes

| Id | Fix | Commit | Tests |
|---|---|---|---|
| DEF-4 | `classifyCounts()` matches an allowlist entry against the whole trimmed source line, exactly and case-sensitively, instead of the end of the claim. Fact-bound entries write the number as `{n}` (`"Up to {n} computers"`); entries without a fact are the exact line. `findUnboundCounts()` returns `lineText` and `template` for this. `tools/count-claim-allowlist.json` is rewritten in that form. **History check:** `git diff 218206d..HEAD` (word diff, all text outside `packs/`, `catalog.json`, `tests/`, `tools/` and reports) shows no wrongly rewritten count. The only number changes are the intended Sprint 1 ones ("four" bound to `maxComputers`, the Mermaid node "Up to 4 devices" corrected to "computers"). The "send one file to 2 computers" sentence existed only in QA's temporary copy, so there was nothing to restore in the repository | `59cd7a3` | `facts-hardening`::DEF-4 (Sprint 2); `site-check-cli`::DEF-4 (todo removed) |
| DEF-1 | New single-pass tag tokenizer `parseTags()` in `tools/lib/site-check.mjs` (browser rules: double, single or unquoted values, `>` inside quoted values, lower-cased names, first attribute wins). `linksWithoutNoopener`, `relativeLinks`, `anchorsIn` and `visibleText` use it. On all 5 pages and the feature guide, the old and new scanners give identical results | `8b81dbc` | `site-check`::DEF-1; `site-check-cli`::DEF-1 (todo removed) |
| DEF-2 | Binding attribute names (`data-fact`, `data-fact-href`, `data-fact-require`, and `href`/`hidden` next to them) are matched case-insensitively in `tools/lib/facts.mjs`, so `DATA-FACT` is stamped and checked. A longer name such as `x-data-fact` is no longer taken for a binding | `e44da6c` | `facts-hardening`::DEF-2 (Sprint 2); `site-check-cli`::DEF-2 (todo removed) |
| DEF-3 | `developerTerms()` treats `&nbsp;`, `&#160;` and `&#xa0;` as spaces, and inline tags (`b`, `span`, `code`, `a`, ...) do not split a term. Block tags still do. Terms are `git\s+clone`, `dotnet`, `npm\s+install`. New `developerTermsInScript()` reads the string literals (not comments) of `data.js`, `i18n.js` and `i18n-features.js`; `check-site.mjs` fails with `<file>:<line>: developer instruction ... in visitor text built by a script (D-15)` | `8b81dbc` | `site-check`::DEF-3; `site-check-cli`::DEF-3 (todo removed) |
| SEC-1 | `validate.yml` keeps `pull_request` (read-only token; no `pull_request_target`). It fetches the base if needed and runs `git worktree add --detach "$RUNNER_TEMP/base" "origin/$BASE_REF"`. It then runs the **base copy** of `build-catalog.mjs --validate --root "$GITHUB_WORKSPACE"` and `check-pack-changes.mjs --base "origin/$BASE_REF"`. New `--root <dir>` option in `build-catalog.mjs`: the tree (`packs/`, changelog, baseline) comes from `--root`; the rules (`pack-schema.js`, `tools/lib`, `quality-config.json`, `maintainers.json`, `packs/tags.json`, `packs/source-domains.json`) come from the script's own repository. In GitHub Actions (`GITHUB_ACTIONS=true`), `check-pack-changes.mjs` ignores `--author` and warns; the author is `PR_AUTHOR` only. New `.github/CODEOWNERS` (`/.github/`, `/tools/`, `/pack-schema.js`, `/packs/tags.json`, `/packs/source-domains.json`, `/packs/changelog.json`, `/packs/*.meta.json`). Bootstrap: if the base branch has no base-side gate (no `check-pack-changes.mjs` or no `--root`), the job runs the PR's own tools for information and then **fails**, so an untrusted result never passes | `b2edb50` | `base-tools-cli` (new): tampered `pack-changes.mjs` plus a self-added maintainer plus `--author` still fails; a new tag in the PR's `tags.json` and a lowered `minControls` are refused by the base rules; workflow, CODEOWNERS checks; `verification`::`--author` ignored in Actions |
| SEC-2 | `check-pack-changes.mjs` no longer falls back to the working-tree `tools/maintainers.json`. A base without the file means no maintainers (fail closed), with a warning | `b2edb50` | `verification`::maintainers list from base (fail closed); `base-tools-cli`::SEC-2 |
| SEC-3 | All workflows pin `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0` and `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0` (SHAs supplied by the caller, from `git ls-remote`). New `.github/dependabot.yml` (`github-actions`, weekly). `site.yml` and `validate.yml` set `persist-credentials: false` | `bec0eb9`, `b2edb50` | `base-tools-cli`::SEC-3 (every `uses:` is `owner/repo@<40 hex> # vX.Y.Z`) |
| SEC-4 | `markupOnly()` blanks scripts, styles and comments with an `indexOf` loop (`blankBlocks()`). The Markdown link pattern is `\]\(([^()\s]+)(?:\s+"[^"\n]*")?\)`, and code fences use the same loop. `findUnboundCounts()` in `facts.mjs` reuses `markupOnly()`, and its tag patterns stop at the next `<`. Unterminated blocks are left as they were, so behaviour is unchanged | `8b81dbc` | `site-check`::SEC-4 (50,000 repetitions of each hostile input through every scanner: about 0.6 s total, bound 3 s; the old `markupOnly` took 0.57 s for 20,000 `<script` alone); `facts-hardening`::SEC-4 |
| SEC-5 | `catalog.yml`: `timeout-minutes: 10`; `concurrency: { group: catalog, cancel-in-progress: false }`; checkout of `ref: main`, so a queued run rebuilds the current tip and does not race on push; `tools/lib/pack-changes.mjs` added to the path filter. **Credentials:** the job must push, so it keeps `contents: write`, but `persist-credentials` is now `false`. `build-catalog.mjs` runs with no token on disk. The token is passed to `git push` only in the commit step, as a masked `http.extraheader`, and is not stored in `.git/config` or the remote URL | `bec0eb9` | `base-tools-cli`::SEC-5 |
| SEC-6 | `URL_FACT_HOSTS` is replaced by `URL_FACT_PREFIXES` (`github.com/Ahmed-M-Hussein/`, `apps.apple.com/`, `play.google.com/`, `ahmed-m-hussein.github.io/`). The host must match exactly and the normalised path must start with the prefix (case-insensitive). Explicit ports, including `:443`, are rejected | `a27a1f4` | `facts-hardening`::SEC-6 (another user's repo, `Ahmed-M-Hussein-evil`, `/../`, ports) |
| Rename | `siteRepoUrl` is now `https://github.com/Ahmed-M-Hussein/NitroHub.io`, stamped into all five footers and the marketplace lede. The hard-coded marketplace links, the `generator.js` link, the README live address (`https://ahmed-m-hussein.github.io/NitroHub.io/`), the CHANGELOG compare links and the video end card are updated too. The two `NitroDeck.io` entries were removed from `tools/old-name-allowlist.json`, so any remaining `NitroDeck.io` reference now fails the check. `site-facts.json` has no separate live-site fact; the live URL appears only in the README. **Unchanged:** `releasesUrl` (`github.com/Ahmed-M-Hussein/NitroDeck/releases`) stays and is still a release blocker. Its message now says the URL is not publicly reachable and installer hosting waits on the stakeholder (OI-1) | `85fdf8f` | `old-name`::rename test (no `NitroDeck.io` on any page, `releasesUrl` unchanged and unconfirmed) |

### Maintainer actions (GitHub settings, not in the repository)

1. **Merge `sprint/2` before any pack pull request records "Tested in app" or a `minControlsJustification`** (SEC-2). Until then `main` has no `tools/maintainers.json`, so nobody counts as a maintainer. `main` also has no base-side gate, so `Validate packs` on any PR against `main` (including the `sprint/2` PR itself) ends in the bootstrap failure. Merge `sprint/2` by review; the check works from the next PR on.
2. **Turn on branch protection (or a ruleset) for `main`** (SEC-1, SEC-7): require a pull request, at least one approval, **Require review from Code Owners**, and the required status checks **Validate packs** and **Site checks**, with no admin bypass. `CODEOWNERS` does nothing until "Require review from Code Owners" is on. A PR can still edit `validate.yml` itself; only these settings close that gap. Both workflows use `paths:` filters, so a required check stays pending on PRs that do not touch those paths. Use a ruleset that allows that, or drop the filters before marking them required.
3. Optionally set Actions to "Require approval for all outside collaborators" for fork PRs.

### Tests and checks

| Command | Result |
|---|---|
| `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/**/*.test.mjs"` | **218 tests: 218 pass, 0 fail, 0 todo, 0 skipped** (85 s). Before: 201 (197 pass, 4 todo). The 4 QA todo reproductions now pass and their flags are removed; 17 tests are new: 8 unit tests (`facts-hardening` DEF-4, DEF-2, SEC-4 and SEC-6; `site-check` DEF-1, DEF-3 and SEC-4; `old-name` rename) and 9 in the new `tests/integration/base-tools-cli.test.mjs`. Line coverage 98.24% overall; `facts.mjs` 100%, `site-check.mjs` 100% (branches 96.5%), `build-catalog.mjs` 100%, `check-pack-changes.mjs` 100% |
| `node tools/build-catalog.mjs --check` / `--validate` / `--validate --root .` | exit 0 (217 baseline entries tolerated) |
| `node tools/sync-facts.mjs --check`, `node tools/sync-layout.mjs --check` | exit 0 |
| `node tools/check-site.mjs` | exit 0, 15 release-blocker warnings |
| `node tools/check-pack-changes.mjs --base e2a57a8 --author Ahmed-M-Hussein` | exit 0 |
| `node tools/check-site.mjs --release`, `build-catalog --validate --release` | exit 1 by design (OI-1, D1, OI-2 blockers and the 217-entry baseline) |

The two Node processes said to be hung (PIDs 28180 and 29592) were not running during these runs, and nothing interfered.

### Known limitations after fix loop 1

- A new tag or vendor host must be merged in its own pull request before a pack can use it, because the check reads the base branch's vocabularies. This is intended (SEC-1) and is documented in CONTRIBUTING and ADR-002.
- `developerTermsInScript()` uses a lexical scan (comments and string literals). A regular-expression literal that contains a quote could confuse it. The three scanned files have none.
- `parseTags()` reads attribute values raw (entities not decoded), as the previous rules did.
- The workflow YAML was reviewed and checked by tests, but it has not run on GitHub yet. The first run is on the next pull request.

## Fix loop 2 (2026-11-28)

Input: the re-audit after fix loop 1 in `docs/05-security/sprint-2-security-report.md` (SEC-8, SEC-9) and section 7 of `docs/04-testing/sprint-2-test-report.md` (DEF-5). Branch `sprint/2`, on top of `0fc982a`. No dependency added, nothing downloaded, nothing pushed.

### Fixes

| Item | Commit | Change | Files |
|---|---|---|---|
| SEC-8 (Low) | `18e1376` | Bootstrap mode no longer runs any pull request code. When `origin/<base>` has no base-side gate, the "Check out the base branch's gate tools" step prints a `::warning::` and an `::error::` and exits 1, so the later steps are skipped. `GATE_BOOTSTRAP` and the `if:`-guarded "Refuse an untrusted result" step are removed; no step decision depends on `$GITHUB_ENV` any more. | `.github/workflows/validate.yml`, `tests/integration/validate-workflow.test.mjs`, `tests/integration/base-tools-cli.test.mjs` |
| SEC-9 (Info) | `c5e56b2` | New `tools/lib/regular-file.mjs` (`pathKind` uses `lstatSync`, never follows links). `build-catalog.mjs` and `check-pack-changes.mjs` check `packs/` (the folder itself and every entry) and `tools/quality-baseline.json` before reading anything. A link is rejected with `<path> is a symbolic link; only regular files are accepted (SEC-9)`; a folder with `<path> is a folder; ...`; `packs/` as a link with `packs/ is a symbolic link; only a real folder is accepted (SEC-9)`. The link target is never read, so no excerpt of it can reach the job log. | `tools/lib/regular-file.mjs` (new), `tools/build-catalog.mjs`, `tools/check-pack-changes.mjs`, `tests/regular-files.test.mjs` (new) |
| DEF-5 (Low) | `8adb0a6` | `MotionFilm.cs:165` and `build-film.ps1:60` now draw `ahmed-m-hussein.github.io/NitroHub.io/`. `check-site.mjs` (and so `site.yml`) also scans the text sources of `docs/video-production` for the old name: recursive, by extension (`.md .txt .cs .ps1 .psm1 .py .sh .js .mjs .json .csv .srt .vtt .yml .yaml .html .css`); `.pyc` and media are skipped. The folder is optional, so site copies without it still pass. | `docs/video-production/MotionFilm.cs`, `docs/video-production/build-film.ps1`, `tools/check-site.mjs`, `tests/old-name.test.mjs`, `tests/site-check.test.mjs` |

New tests:

- `validate-workflow.test.mjs`: the bootstrap test now expects the base-tools step to fail with both messages and Validate/Compare to be skipped. New test "PR tools that write GATE_BOOTSTRAP=0 to $GITHUB_ENV cannot make the job pass": the PR's `build-catalog.mjs` and `check-pack-changes.mjs` append `GATE_BOOTSTRAP=0` (and a `GATE_TOOLS` override) to `$GITHUB_ENV`, write a marker file and exit 0. For both bootstrap bases the job fails and the marker is never written; with a gated base the base copies run and the marker is never written either. Checked against the old `validate.yml`: the new test fails there (the job succeeded), so it reproduces the re-audit exploit.
- `regular-files.test.mjs` (10 tests): links in place of a pack, meta, changelog or baseline file, a folder under `packs/` and `packs/` itself as a link, for both tools. Links are made as directory junctions, which need no privilege on Windows and are reported by `lstat` as links. Two tests use real file symlinks with a target containing a marker string that must not appear in the output; they are **skipped on this machine** ("the OS does not allow creating file symbolic links for this user", EPERM without Developer Mode) and run on the Linux CI runner.
- `site-check.test.mjs` (2) and `old-name.test.mjs` (1) for DEF-5: the committed video sources pass; putting the old addresses back into the `.cs` and `.ps1` fails check-site with file and line; a `.pyc` containing the old name is not scanned.

### Tests and checks

| Command | Result |
|---|---|
| `node --test --experimental-test-coverage --test-coverage-exclude="tests/**" "tests/**/*.test.mjs"` | **241 tests: 239 pass, 0 fail, 2 skipped (file symlinks, see above), 0 todo** (90 s). Before: 218. Line coverage 98.28% overall; `build-catalog.mjs` 100%, `check-pack-changes.mjs` 100%, `regular-file.mjs` 97.96% (the rethrow of a non-ENOENT lstat error), `check-site.mjs` 92.06% (lines 117-126, the CLI entry block run as a child process) |
| `node tools/build-catalog.mjs --check` / `--validate --root .` | exit 0 (217 baseline entries tolerated) |
| `node tools/check-pack-changes.mjs --base main --author Ahmed-M-Hussein` | exit 0 (warning: `main` has no `tools/maintainers.json` yet, as expected) |
| `node tools/check-site.mjs` | exit 0, 15 release-blocker warnings (now including the video sources in the old-name scan) |
| `node tools/sync-facts.mjs --check`, `node tools/sync-layout.mjs --check` | exit 0 |

The Node processes PIDs 28180 and 29592 (the hung test runners QA reported as O-11) are **still running** on this machine. They were not touched, as instructed, and did not affect these runs (all runs use their own temporary copies). Please end them when convenient.

### Question for the maintainer (not changed)

`docs/video-production/__pycache__/render-film.cpython-315.pyc` is committed (it came from `main`, `ec94e77`). It is a compiled Python cache file and should normally not be in git. It was **not deleted**. Should it be removed with `git rm --cached` and `__pycache__/` added to `.gitignore`? The old-name check skips it because it is binary. It is also stale: it still holds the strings `NitroDeck.io` and `output/nitrodeck-film`, which `render-film.py` no longer contains.

### Known limitations after fix loop 2

- Bootstrap mode gives no feedback on the pack contents: a PR against a base without the gate just fails. This is the intended trade-off of SEC-8 option (a). Merging `sprint/2` by review ends bootstrap mode.
- The SEC-9 file-symlink tests are skipped on Windows without Developer Mode; the same code paths are covered there by the junction tests.
- The video-source scan picks files by extension. A new text type in that folder needs its extension added to `VIDEO_TEXT` in `tools/check-site.mjs`.
- SEC-7 (branch protection, Code Owner review) is still a GitHub setting for the maintainer; a PR can still edit `validate.yml` itself until it is on.
