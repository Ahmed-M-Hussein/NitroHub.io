# ADR-002: Site-side pack metadata, a ratcheting quality gate and base-branch pull request checks

| Field | Value |
|---|---|
| Status | Accepted (Sprint 2) |
| Date | 2026-11-28 |
| Stories | US-27, US-28, US-29, US-30, US-4 |
| Constraints | C1/NFR-12 (static site, no build step), C2/NFR-4 (pack safety rules), NFR-13 and OI-9 (released agents must keep importing packs), DoD "no runtime dependency" |

## Context

Sprint 2 adds metadata (tags, version, dates, verification, sources, assumptions), a quality gate over all 50 packs, a maintainer-only "Tested in app" record and version enforcement. Three forces shape the design:

1. `pack-schema.js` rejects unknown fields, and released agents use the same rules (risk R-9). OI-9 is open.
2. Today almost every pack fails some rule (generic descriptions, no tags, no version), and the content fixes are spread over Sprints 3 to 8. A gate that fails on all of them could not be switched on now.
3. "Only a maintainer can record Tested in app" and "every change raises the version" are statements about a change, not about a file. They need the base branch and the pull request author.

## Decision

- **Metadata lives only in `packs/<id>.meta.json` and `catalog.json`.** Pack files and `pack-schema.js` do not change (a test pins the `pack-schema.js` hash). Vocabularies are data files: `packs/tags.json`, `packs/source-domains.json` (vendor hosts, or host and path prefix), `tools/maintainers.json`. Unknown meta fields are rejected. Free text cannot contain markup, URLs, paths or control characters.
- **The verification level is derived, never stored.** `tested-in-app` only when a `verification.tested` record exists; otherwise `schema-validated`. A hand-written `level` must agree with the records. `untested` is never published (OI-7, BRD proposal assumed).
- **The quality gate runs inside `tools/build-catalog.mjs`** (every mode, so CI validation and the main-branch rebuild both enforce it). Current failures are listed by rule in `tools/quality-baseline.json`. A failure that is not listed fails the build; a listed failure that now passes also fails the build until its entry is removed. `--release` fails while the baseline is not empty.
- **Change rules run in a separate pull request check, `tools/check-pack-changes.mjs`**, which reads the base branch with `git show` and compares it with the working tree. It enforces version bumps, newer dates and change notes (`packs/changelog.json`, append-only), maintainer-only `tested` records and justifications, and that the baseline only shrinks. The maintainers list is read from the base branch, so a pull request cannot add its own author. The author comes from the pull request event via an environment variable, never interpolated into the script.
- **Fix loop 1 (SEC-1, SEC-2): the gates run the base branch's code.** `validate.yml` (still `pull_request`, read-only token, never `pull_request_target`) adds a detached worktree of `origin/<base>` and runs that copy of `build-catalog.mjs --validate --root <PR checkout>` and `check-pack-changes.mjs`. The schema, libraries, quality config, maintainers list and vocabularies therefore come from the base branch; the pull request is only data. `--author` is ignored in Actions. A base without `tools/maintainers.json` means no maintainers (fail closed). If the base branch predates these tools, the workflow runs the pull request's tools for information and then fails. `.github/CODEOWNERS` makes the maintainer's review mandatory for the gate files once "Require review from Code Owners" is turned on for `main`.
- **Site consistency is one command, `tools/check-site.mjs`**, which reuses the existing facts, layout and old-name modules and adds link, anchor, `noopener` and developer-term rules. Release blockers are warnings except with `--release`.
- **Count claims that cannot hold markup** (Mermaid diagrams in the feature guide) are listed in `tools/count-claim-allowlist.json` with the fact they must equal. The facts sync rewrites their number like any other binding, so they cannot drift.

## Consequences

- No released agent sees a new field, whatever OI-9 decides. If OI-9 later moves fields into pack files, `pack-schema.js` changes and US-32's compatibility check must be repeated.
- The ratchet makes progress visible: every content story that fixes a pack must also delete its baseline entries. Release 1 needs an empty baseline.
- A new tag or vendor host must be merged in its own pull request before a pack can use it, because the check reads the base branch's vocabularies.
- A pull request can still edit `validate.yml` itself; only code-owner review and required checks on `main` (GitHub settings) close that.
- The pull request check needs the full git history in CI (`fetch-depth: 0`). Locally it runs as `node tools/check-pack-changes.mjs --base <ref> --author <login>`.
- The "maintainer" rule trusts the pull request author reported by GitHub. Anyone with write access who pushes to a maintainer's pull request is not distinguished; branch protection with required maintainer review (DoD 1) covers that.
- The binding contract in ADR-001 (quoted attributes, plain text inside `data-fact`) is now enforced, not just documented.
