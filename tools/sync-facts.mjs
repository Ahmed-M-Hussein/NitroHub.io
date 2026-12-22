// Stamps the shared site facts (site-facts.json plus counts derived from the packs in packs/, or
// catalog.json in a tree without packs/) into every page that binds them with data-fact,
// data-fact-href or data-fact-require (US-2).
// Usage: node tools/sync-facts.mjs [--check]
//   (no flag)  rewrite the pages in place
//   --check    fail if any page is out of date; never writes (used in CI)
// Unset release facts (store URLs, versions, requirements) are listed as release blockers.
// They are warnings here; the site-consistency check (US-4) turns them into failures in --release mode.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, relative } from 'node:path';
import { applyFacts, resolveFacts, releaseBlockers, findUnboundCounts, validateFacts, classifyCounts } from './lib/facts.mjs';
import { oneLine } from './lib/pack-meta.mjs';
import { sourceCatalog } from './build-catalog.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const GUIDE = 'docs/feature-guide.md';

/** Files that may carry fact bindings: every root page plus the published feature guide. */
export function factFiles(base = root) {
  const pages = readdirSync(base).filter((f) => f.endsWith('.html')).sort().map((f) => resolve(base, f));
  const guide = resolve(base, GUIDE);
  return existsSync(guide) ? [...pages, guide] : pages;
}

/**
 * The catalogue the counts are derived from: the pack sources in packs/ (built in memory, so a
 * pack pull request stamps the counts its packs produce, before catalog.yml rebuilds catalog.json
 * after the merge, WQ-5), or catalog.json in a tree without packs/ (a site-only copy).
 */
export function factCatalog(base = root) {
  return sourceCatalog(base) ?? JSON.parse(readFileSync(resolve(base, 'catalog.json'), 'utf8'));
}

export function loadFacts(base = root) {
  const siteFacts = JSON.parse(readFileSync(resolve(base, 'site-facts.json'), 'utf8'));
  return resolveFacts(siteFacts, factCatalog(base));
}

/** The count-claim allowlist (claims that cannot hold markup), or an empty list. */
export function loadCountAllowlist(base = root) {
  const path = resolve(base, 'tools', 'count-claim-allowlist.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { entries: [] };
}

/**
 * Runs the sync. Returns { ok, messages, blockers }. Writes files unless check is true.
 * Nothing is written when any error is found (unsafe URL fact, unknown fact, a binding that holds
 * markup or is unquoted, or a count claim that is not bound to a fact).
 * With requireGuide (the command line), a missing docs/feature-guide.md is an error, so its bound
 * facts are never skipped silently (Sprint 4 fix loop 1, DEF-3). Library callers with a minimal
 * site (tests, check-site, which reports the missing guide itself) leave it off.
 */
export function syncFacts({ base = root, check = false, requireGuide = false } = {}) {
  const facts = loadFacts(base);
  const urlErrors = validateFacts(facts);
  if (urlErrors.length) return { ok: false, messages: urlErrors, blockers: releaseBlockers(facts) };
  const allowlist = loadCountAllowlist(base);
  const messages = [];
  const writes = [];
  let ok = true;
  if (requireGuide && !existsSync(resolve(base, GUIDE))) {
    ok = false;
    messages.push(`${GUIDE}: missing; the feature guide carries bound facts and must exist`);
  }
  for (const file of factFiles(base)) {
    const name = relative(base, file).replace(/\\/g, '/');
    const before = readFileSync(file, 'utf8');
    const stamped = applyFacts(before, facts);
    const { unknown, errors } = stamped;
    const changes = [...stamped.changes];
    for (const u of unknown) { ok = false; messages.push(`${name}:${u.line}: unknown fact "${u.fact}" (add it to site-facts.json)`); }
    for (const e of errors) { ok = false; messages.push(`${name}:${e.line}: ${e.message}`); }
    // Counts are read from the stamped text, so offsets of allowlisted claims match what is written.
    const counts = classifyCounts(findUnboundCounts(stamped.text), name, allowlist, facts);
    for (const c of counts.unbound) { ok = false; messages.push(`${name}:${c.line}: count claim not bound to a site fact: "${c.text}"`); }
    // An allowlisted claim that names a fact is rewritten like a binding (right to left keeps offsets).
    let text = stamped.text;
    for (const c of [...counts.stale].sort((a, b) => b.index - a.index)) {
      text = text.slice(0, c.index) + String(c.expected) + text.slice(c.index + c.digits);
      changes.push({ fact: c.entry.fact, line: c.line, kind: 'count claim', found: c.text, expected: String(c.expected) });
    }
    if (text === before) continue;
    if (check) {
      ok = false;
      if (!changes.length) messages.push(`${name}: fact bindings are not normalised. Run: node tools/sync-facts.mjs`);
      for (const c of changes) messages.push(`${name}:${c.line}: data-fact "${c.fact}" (${c.kind}) shows "${c.found}", expected "${c.expected}"`);
    } else {
      writes.push({ file, text, name, changes });
    }
  }
  if (!check && ok) {
    for (const w of writes) {
      writeFileSync(w.file, w.text);
      messages.push(`Updated ${w.name} (${w.changes.length} binding${w.changes.length === 1 ? '' : 's'})`);
    }
  } else if (!check && writes.length) messages.push('Nothing was written because of the errors above.');
  return { ok, messages, blockers: releaseBlockers(facts) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let result;
  try { result = syncFacts({ check, requireGuide: true }); } catch (error) { console.error(`sync-facts: ${oneLine(error.message)}`); process.exit(1); }
  for (const m of result.messages) (result.ok ? console.log : console.error)(oneLine(m));
  for (const b of result.blockers) console.warn(`Release blocker: ${oneLine(b)}`);
  if (!result.ok) { console.error(check ? 'Site facts are out of date. Run: node tools/sync-facts.mjs' : 'Site facts have errors.'); process.exit(1); }
  console.log(check ? 'Site facts are up to date.' : 'Site facts synced.');
}
