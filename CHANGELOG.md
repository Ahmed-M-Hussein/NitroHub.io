# Changelog

All notable changes to the NitroHub site are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Versions below 1.0.0 are incremental sprint releases; 1.0.0 is planned for Release 1 (after Sprint 11).

## [Unreleased]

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

[Unreleased]: https://github.com/Ahmed-M-Hussein/NitroDeck.io/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Ahmed-M-Hussein/NitroDeck.io/releases/tag/v0.1.0
