// Stamps the shared site facts (site-facts.json plus counts derived from catalog.json) into every
// page that binds them with data-fact, data-fact-href or data-fact-require (US-2).
// Usage: node tools/sync-facts.mjs [--check]
//   (no flag)  rewrite the pages in place
//   --check    fail if any page is out of date; never writes (used in CI)
// Unset release facts (store URLs, versions, requirements) are listed as release blockers.
// They are warnings here; the site-consistency check (US-4) turns them into failures in --release mode.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, relative } from 'node:path';
import { applyFacts, resolveFacts, releaseBlockers, findUnboundCounts } from './lib/facts.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Files that may carry fact bindings: every root page plus the published feature guide. */
export function factFiles(base = root) {
  const pages = readdirSync(base).filter((f) => f.endsWith('.html')).sort().map((f) => resolve(base, f));
  const guide = resolve(base, 'docs', 'feature-guide.md');
  return existsSync(guide) ? [...pages, guide] : pages;
}

export function loadFacts(base = root) {
  const siteFacts = JSON.parse(readFileSync(resolve(base, 'site-facts.json'), 'utf8'));
  const catalog = JSON.parse(readFileSync(resolve(base, 'catalog.json'), 'utf8'));
  return resolveFacts(siteFacts, catalog);
}

/** Runs the sync. Returns { ok, messages, blockers }. Writes files unless check is true. */
export function syncFacts({ base = root, check = false } = {}) {
  const facts = loadFacts(base);
  const messages = [];
  let ok = true;
  for (const file of factFiles(base)) {
    const name = relative(base, file).replace(/\\/g, '/');
    const before = readFileSync(file, 'utf8');
    const { text, unknown, changes } = applyFacts(before, facts);
    for (const u of unknown) { ok = false; messages.push(`${name}:${u.line}: unknown fact "${u.fact}" (add it to site-facts.json)`); }
    if (name.endsWith('.html')) {
      for (const c of findUnboundCounts(before)) { ok = false; messages.push(`${name}:${c.line}: count claim not bound to a site fact: "${c.text}"`); }
    }
    if (text === before) continue;
    if (check) {
      ok = false;
      if (!changes.length) messages.push(`${name}: fact bindings are not normalised. Run: node tools/sync-facts.mjs`);
      for (const c of changes) messages.push(`${name}:${c.line}: data-fact "${c.fact}" (${c.kind}) shows "${c.found}", expected "${c.expected}"`);
    } else {
      writeFileSync(file, text);
      messages.push(`Updated ${name} (${changes.length} binding${changes.length === 1 ? '' : 's'})`);
    }
  }
  return { ok, messages, blockers: releaseBlockers(facts) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let result;
  try { result = syncFacts({ check }); } catch (error) { console.error(`sync-facts: ${error.message}`); process.exit(1); }
  for (const m of result.messages) (result.ok ? console.log : console.error)(m);
  for (const b of result.blockers) console.warn(`Release blocker: ${b}`);
  if (!result.ok) { console.error(check ? 'Site facts are out of date. Run: node tools/sync-facts.mjs' : 'Site facts have errors.'); process.exit(1); }
  console.log(check ? 'Site facts are up to date.' : 'Site facts synced.');
}
