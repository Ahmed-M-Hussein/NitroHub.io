// Site-consistency check (US-4). One command for everything that keeps the site consistent:
//   - old name ("NitroDeck") only where tools/old-name-allowlist.json allows it (US-1), in the
//     published files and in the text sources of docs/video-production (DEF-5; binaries skipped)
//   - shared facts are current, URL facts are safe, and count claims are bound (sync-facts --check)
//   - shared navigation and footer are current (sync-layout --check)
//   - relative links and #anchors resolve; no script links
//   - external links carry rel="noopener" (NFR-4)
//   - the feature guide's marked pack list names the same official packs, with the same platforms,
//     as the pack sources in packs/ (US-46, WQ-5), so its pack list and Mac count match the marketplace
//   - no developer instructions (git clone, dotnet, npm install) on visitor pages, including the
//     visitor text built by scripts (data.js and the i18n dictionaries) (D-15, BR-6, DEF-3)
//   - release blockers: missing release facts and a non-empty quality baseline. Warnings normally;
//     failures with --release.
// Usage: node tools/check-site.mjs [--release]
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, relative } from 'node:path';
import { findOldNameRefs, visibleOldName } from './lib/old-name.mjs';
import { linksWithoutNoopener, relativeLinks, splitTarget, anchorsIn, developerTerms, developerTermsInScript } from './lib/site-check.mjs';
import { baselineKeys } from './lib/quality.mjs';
import { checkGuidePackList } from './lib/guide-packs.mjs';
import { oneLine } from './lib/pack-meta.mjs';
import { syncFacts } from './sync-facts.mjs';
import { sourceCatalog } from './build-catalog.mjs';
import { syncLayout } from './sync-layout.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUIDE = 'docs/feature-guide.md';
/** Scripts whose strings are visitor-facing copy (feature cards, FAQ, every FR and AR string). */
export const SCRIPT_COPY = ['data.js', 'i18n.js', 'i18n-features.js'];

/** Published files: root pages, scripts, data and styles, plus the feature guide. */
export function siteFiles(base = root) {
  const files = readdirSync(base).filter((f) => /\.(html|js|json|css)$/.test(f) && statSync(resolve(base, f)).isFile()).sort();
  return existsSync(resolve(base, GUIDE)) ? [...files, GUIDE] : files;
}

export const VIDEO_DIR = 'docs/video-production';
/** Text source types in VIDEO_DIR. Anything else there (compiled .pyc, media) is not scanned. */
export const VIDEO_TEXT = /.(md|txt|cs|ps1|psm1|py|sh|js|mjs|json|csv|srt|vtt|ya?ml|html|css)$/i;

/** Text sources of the video production folder, recursively, as repository paths (DEF-5). */
export function videoSources(base = root) {
  const out = [];
  const walk = (rel) => {
    const abs = resolve(base, rel);
    if (!existsSync(abs)) return;
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      const child = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(child);
      else if (e.isFile() && VIDEO_TEXT.test(e.name)) out.push(child);
    }
  };
  walk(VIDEO_DIR);
  return out.sort();
}

/** Runs every rule. Returns { failures, warnings } as "file:line: message" strings. */
export function checkSite({ base = root, release = false } = {}) {
  const failures = [];
  const warnings = [];
  const read = (f) => readFileSync(resolve(base, f), 'utf8');
  const files = siteFiles(base);
  const pages = files.filter((f) => f.endsWith('.html'));

  // Old name (US-1).
  const allowlist = JSON.parse(read('tools/old-name-allowlist.json'));
  for (const f of [...files, ...videoSources(base)]) {
    for (const r of findOldNameRefs(read(f), f, allowlist)) if (!r.entry) failures.push(`${f}:${r.line}: old name "${r.token}" is not on tools/old-name-allowlist.json`);
  }
  for (const p of pages) for (const v of visibleOldName(read(p))) failures.push(`${p}: a <${v.tag}> shows the old name: "${v.text}"`);

  // Facts (US-2, SEC-1, DEF-2, DEF-3) and layout (US-5), in check mode.
  let facts;
  try { facts = syncFacts({ base, check: true, requireGuide: false }); } catch (error) { facts = { ok: false, messages: [`sync-facts: ${error.message}`], blockers: [] }; }
  if (!facts.ok) failures.push(...facts.messages);
  try {
    const layout = syncLayout({ base, check: true });
    if (!layout.ok) failures.push(...layout.messages);
  } catch (error) { failures.push(`sync-layout: ${error.message}`); }

  // Feature guide pack list against the official packs (US-46). A missing or renamed guide fails:
  // the pack list check must never be skipped silently (Sprint 4 fix loop 1, DEF-3).
  // The packs come from the pack sources in packs/, built in memory, not from catalog.json: the
  // catalogue is only rebuilt after a pack pull request is merged, so the PR that adds a pack and
  // its guide row passes, and a PR that forgets the row fails on the PR itself (WQ-5). A tree with
  // no packs/ folder (a site-only copy) is checked against catalog.json.
  if (!files.includes(GUIDE)) failures.push(`${GUIDE}: missing; the feature guide must exist so its pack list can be checked against the packs (US-46)`);
  else {
    let catalog = null;
    let source = 'packs/';
    try { catalog = sourceCatalog(base); } catch (error) { catalog = undefined; failures.push(`packs/: cannot read the pack sources to check the feature guide pack list (${error.message})`); }
    if (catalog === null) {
      source = 'catalog.json';
      try { catalog = JSON.parse(read('catalog.json')); } catch (error) { failures.push(`catalog.json: cannot read it to check the feature guide pack list (${error.message})`); }
    }
    if (catalog) for (const e of checkGuidePackList(read(GUIDE), catalog, { source })) failures.push(/^\d/.test(e) ? `${GUIDE}:${e}` : `${GUIDE}: ${e}`);
  }

  // Links, anchors, noopener and developer terms.
  const anchorCache = new Map();
  const anchors = (file) => {
    if (!anchorCache.has(file)) anchorCache.set(file, anchorsIn(read(file)));
    return anchorCache.get(file);
  };
  for (const f of [...pages, ...(files.includes(GUIDE) ? [GUIDE] : [])]) {
    const text = read(f);
    const markdown = f.endsWith('.md');
    for (const link of relativeLinks(text, { markdown })) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(link.target)) { failures.push(`${f}:${link.line}: link uses an unsafe or unknown scheme: "${link.target}"`); continue; }
      const { path, fragment } = splitTarget(link.target);
      const targetFile = path ? relative(base, resolve(base, dirname(f), path)).replace(/\\/g, '/') : f;
      const full = resolve(base, targetFile);
      const exists = existsSync(full) && (statSync(full).isFile() || existsSync(resolve(full, 'index.html')));
      if (!exists) { failures.push(`${f}:${link.line}: broken link "${link.target}" (${targetFile} does not exist)`); continue; }
      const page = statSync(full).isFile() ? targetFile : `${targetFile}/index.html`.replace(/^\.?\//, '');
      if (fragment && page.endsWith('.html') && !anchors(page).has(fragment)) failures.push(`${f}:${link.line}: broken anchor "${link.target}" (no id="${fragment}" in ${page})`);
    }
    if (markdown) continue;
    for (const l of linksWithoutNoopener(text)) failures.push(`${f}:${l.line}: external link ${l.href} needs rel="noopener"`);
    for (const d of developerTerms(text)) failures.push(`${f}:${d.line}: developer instruction "${d.term}" on a visitor page (D-15)`);
  }

  for (const f of SCRIPT_COPY.filter((s) => files.includes(s))) {
    for (const d of developerTermsInScript(read(f))) failures.push(`${f}:${d.line}: developer instruction "${d.term}" in visitor text built by a script (D-15)`);
  }

  // Release blockers (warnings unless --release).
  const blockers = [...(facts.blockers ?? [])];
  const baselinePath = resolve(base, 'tools', 'quality-baseline.json');
  if (existsSync(baselinePath)) {
    const size = baselineKeys(JSON.parse(readFileSync(baselinePath, 'utf8'))).size;
    if (size) blockers.push(`tools/quality-baseline.json lists ${size} known pack quality failure${size === 1 ? '' : 's'} (BR-29: must be empty)`);
  }
  for (const b of blockers) (release ? failures : warnings).push(`release blocker: ${b}`);
  return { failures, warnings };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const release = process.argv.includes('--release');
  const { failures, warnings } = checkSite({ release });
  for (const w of warnings) console.warn(`Warning: ${oneLine(w)}`);
  for (const f of failures) console.error(oneLine(f));
  if (failures.length) {
    console.error(`Site consistency check failed: ${failures.length} problem${failures.length === 1 ? '' : 's'}${release ? ' (release mode)' : ''}.`);
    process.exit(1);
  }
  console.log(`Site consistency check passed${warnings.length ? ` with ${warnings.length} release-blocker warning${warnings.length === 1 ? '' : 's'}` : ''}.`);
}
