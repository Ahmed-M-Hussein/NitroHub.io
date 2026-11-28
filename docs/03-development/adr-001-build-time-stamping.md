# ADR-001: Shared facts and shared layout are stamped into static HTML by Node scripts

| Field | Value |
|---|---|
| Status | Accepted (Sprint 1) |
| Date | 2026-11-28 |
| Stories | US-2 (site facts), US-5 (navigation and footer), US-6 (download page) |
| Constraints | C1 / NFR-12 (static GitHub Pages, no build step), NFR-3 (works without JavaScript-loaded scripts), NFR-10 (one source for facts), DoD "no runtime dependency" |

## Context

The site is plain HTML, CSS and JS served from the repository by GitHub Pages. Every page had its own header and footer, and numbers such as pack counts, AI provider counts and the releases URL were typed by hand in several pages and in three languages. The backlog asks for one source of facts (US-2) and one navigation and footer (US-5), with a `--check` mode for CI, and without a build step or runtime dependency.

Options considered:

1. **Client-side includes** (`fetch` a header partial, or fill facts from JSON at runtime). Rejected: pages would show no navigation or wrong numbers without JavaScript, and it adds a request and layout shift (NFR-1, NFR-3).
2. **A static site generator** (Eleventy, Jekyll). Rejected: introduces a build step and a dependency, against C1 and the DoD.
3. **Commit-time stamping by small Node scripts** into the committed HTML, with a `--check` mode in CI. Chosen.

## Decision

- `site-facts.json` (repository root) holds every typed fact. Counts (`packCount`, `macPackCount`, `windowsPackCount`) are derived from `catalog.json` and are rejected if typed.
- `tools/sync-facts.mjs` writes fact values into elements marked `data-fact`, `data-fact-href` and `data-fact-require`, in every root `*.html` page and in `docs/feature-guide.md`. An empty fact hides the bound element with the `hidden` attribute and removes its `href`; it never shows placeholder text. Unset release facts are printed as release blockers.
- `tools/layout.json` defines the global navigation and footer; `tools/sync-layout.mjs` stamps them between `<!-- layout:header -->` and `<!-- layout:footer -->` markers in every page. Entries have an `enabled` flag so no link is published before its page exists.
- Translated strings use `{fact.<name>}` placeholders. `i18n.js` reads the stamped values from the page before it translates, so translations stay in step with the source without a second copy of the facts.
- Both scripts run with `--check` in `.github/workflows/site.yml` on pull requests; the files on `main` are always directly deployable.
- Tests use Node's built-in `node:test` (Node 22 in CI). Coverage is measured with `node --test --experimental-test-coverage`. No `package.json` and no dev dependency are added. The layout menu script (`layout.js`) exports its logic for unit tests through a `module.exports` guard; browser behaviour that needs a real browser is checked manually until stage 3 decides on a browser test tool.

## Consequences

- A contributor who edits a fact or the navigation must run the sync script (or CI fails and names the file and line).
- Generated regions are marked in the HTML so nobody hand-edits them by mistake.
- The regex-based HTML handling is intentionally simple: bindings must be on elements whose content is plain text (no nested tags). The tests cover this contract.
- US-4 (Sprint 2) can reuse `tools/lib/facts.mjs` (`findUnboundCounts`, `releaseBlockers`) for the site-consistency check and its `--release` mode.
