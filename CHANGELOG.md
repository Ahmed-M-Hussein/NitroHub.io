# Changelog

All notable changes to the NitroHub site are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Versions below 1.0.0 are incremental sprint releases; 1.0.0 is planned for Release 1 (after Sprint 11).

## [Unreleased]

## [0.2.0] - 2026-11-28

Sprint 2 increment: "Catalogue quality gate in place".
Release notes: [docs/06-release/release-0.2.0.md](docs/06-release/release-0.2.0.md).

### Added
- Optional pack metadata in `packs/<id>.meta.json`: tags, version, added and updated dates, verification, sources, assumptions, platform note, Mac equivalent and a minimum-controls justification. Valid fields are copied into `catalog.json`; unsafe values and unknown fields are rejected, naming the field and pack. Pack files themselves are unchanged. (US-27)
- Catalogue quality gate in `tools/build-catalog.mjs`: a unique description, category, tags, version, date and at least 8 meaningful controls per pack. Existing failures are tolerated only through `tools/quality-baseline.json` (217 entries), which a pull request can shrink but never grow. (US-28)
- Verification levels: "Schema-validated" is automatic; "Tested in app" (per platform) can be recorded only by a maintainer listed in `tools/maintainers.json`. A level is never raised automatically. (US-29)
- Pack change rules in `tools/check-pack-changes.mjs`: a changed pack needs a higher version, a new date and a `packs/changelog.json` entry; a removed pack needs a "removed" entry. The change log is append-only. (US-30)
- Site-consistency check `tools/check-site.mjs`, run by `site.yml` on pull requests: old name (including the video sources), shared facts, layout, relative links and anchors, `rel="noopener"` on external links, developer instructions in visitor text, and release-blocker warnings (`--release` turns them into failures). (US-4)
- `.github/CODEOWNERS` for workflows, gate tools, the pack schema, vocabularies, the change log and meta files; `.github/dependabot.yml` for GitHub Actions updates.
- ADR-002: pack metadata, quality gate and pull-request trust model.

### Changed
- `validate.yml` runs the **base branch's** copy of the gate tools against the pull request's packs, so a pull request cannot change the rules it is judged by. When the base branch has no gate yet (bootstrap), the job fails without running any pull-request code.
- `catalog.yml` hardened: time limit, one rebuild at a time, no stored token while the build runs, wider path filter.
- All workflow actions are pinned to full commit SHAs.
- URL facts are limited to known host and path prefixes (project GitHub, App Store, Google Play, the Pages site); explicit ports are rejected.
- Site repository renamed to `NitroHub.io`: footers, marketplace links, generator link, README, video end card and changelog links updated. Any remaining reference to the old site repository name now fails the check.
- Pack files and `catalog.json` are checked out with LF line endings on every platform (`.gitattributes`).

### Fixed
- Sprint 1 carry-overs: "up to four computers" is bound to the `maxComputers` fact in prose and in French and Arabic (DEF-1); stale values in nested or single-quoted bindings are detected (DEF-2); the unbound-count check covers more variants and the feature guide (DEF-3); the features page mobile card now names phones as well as tablets (DEF-5); `i18n.js` fact placeholders have unit tests (DEF-6).
- Sprint 1 security findings: URL facts are scheme- and host-validated (SEC-1) and `$` patterns in a fact value can no longer inject attributes when pages are stamped (SEC-2); actions are pinned (SEC-3).
- Sprint 2 QA defects: unquoted attributes and `>` inside attribute values no longer bypass the link rules (DEF-1); upper-case fact bindings are stamped and checked (DEF-2); developer terms are found in script-built text and simple markup variants (DEF-3); count-claim allowlist entries match whole lines only, so the sync no longer rewrites unrelated sentences (DEF-4); the video sources draw the new site address (DEF-5).
- Sprint 2 security findings: pull-request gates use base-branch tools and rules (SEC-1); the maintainers list is read from the base branch and fails closed (SEC-2); linear-time HTML and Markdown scanners (SEC-4); `catalog.yml` hardening (SEC-5); URL fact prefixes (SEC-6); bootstrap mode never runs pull-request code (SEC-8); the gate accepts only regular files under `packs/` and as the baseline, not symbolic links (SEC-9).

### Removed
- A stale compiled Python cache file under `docs/video-production/__pycache__/` (now ignored).

### Known issues
- Mac and Windows download links point to the app repository's releases page, which is private, so visitors get a 404 (OI-1). App Store and Google Play options stay hidden until store URLs are confirmed.
- 217 known quality failures are tolerated through the baseline; they are release blockers for Release 1.
- Branch protection for `main` (Code Owner review, required checks) is a GitHub setting the maintainer must enable after this merge (SEC-7).

## [0.1.0] - 2026-11-28

Sprint 1 increment: "One name, one set of facts, one way to download".
Release notes: [docs/06-release/release-0.1.0.md](docs/06-release/release-0.1.0.md).

### Added
- Download page (`download.html`) with one path per platform, reachable within two clicks of the homepage. Desktop version and release date are shown when configured. (US-6)
- Shared global navigation and footer, identical on every page, with a keyboard-accessible menu on narrow screens and French and Arabic labels. (US-5)
- Single source of truth for shared site facts (`site-facts.json`), stamped into every page by `tools/sync-facts.mjs`; pack counts are derived from `catalog.json`. Facts that are not set hide the element they control rather than showing a placeholder or a broken link. (US-2)
- CI workflow `.github/workflows/site.yml`: on pull requests, checks layout and facts and runs the test suite. (US-2, US-5)
- ADR-001: build-time stamping of facts and layout.

### Changed
- Homepage and features page calls to action now lead to the download page. (US-6)
- Platform claims now list iPhone, iPad, Android phone, Android tablet, Mac and Windows PC everywhere on the homepage, in English, French and Arabic. (US-3)
- Count claims (packs, Mac-compatible apps, AI providers, tile types, computers) are bound to site facts; an unbound count fails the check. (US-3)
- README describes the pages that actually exist and the fact and layout tools. (US-3)

### Removed
- Visitor-facing "NitroDeck" references in page text, headings, link text and French and Arabic strings. The remaining references are URLs listed in `tools/old-name-allowlist.json`. (US-1)
- The claim that the Windows companion sets up AI assistants, and its screenshot tab. (US-3)

### Fixed
- Contradictory platform and count claims between pages (for example "43 Mac-compatible apps" against 26 Mac packs in the catalogue). (US-3)

### Known issues
- Open QA defects DEF-1 to DEF-6 (3 Medium, 3 Low) and security findings SEC-1 to SEC-3 (Low), planned for Sprint 2. See the release notes.

[Unreleased]: https://github.com/Ahmed-M-Hussein/NitroHub.io/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/Ahmed-M-Hussein/NitroHub.io/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Ahmed-M-Hussein/NitroHub.io/releases/tag/v0.1.0
