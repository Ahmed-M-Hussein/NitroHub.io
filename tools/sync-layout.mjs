// Stamps the shared navigation and footer (tools/layout.json) into every root page (US-5).
// Usage: node tools/sync-layout.mjs [--check]
//   (no flag)  rewrite the header and footer blocks in place
//   --check    fail and name each page whose header or footer differs; never writes (used in CI)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { applyLayout, validateLayout } from './lib/layout.mjs';
import { applyFacts } from './lib/facts.mjs';
import { loadFacts } from './sync-facts.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Runs the layout sync. Returns { ok, messages }. Writes files unless check is true. */
export function syncLayout({ base = root, check = false } = {}) {
  const config = JSON.parse(readFileSync(resolve(base, 'tools', 'layout.json'), 'utf8'));
  const messages = validateLayout(config, (file) => existsSync(resolve(base, file)));
  if (messages.length) return { ok: false, messages };
  const facts = loadFacts(base);
  const stamp = (block) => applyFacts(block, facts).text;
  let ok = true;
  for (const page of readdirSync(base).filter((f) => f.endsWith('.html')).sort()) {
    const before = readFileSync(resolve(base, page), 'utf8');
    const { html, errors } = applyLayout(before, page, config, stamp);
    if (errors.length) { ok = false; messages.push(...errors); continue; }
    if (html === before) continue;
    if (check) { ok = false; messages.push(`${page}: navigation or footer differs from tools/layout.json. Run: node tools/sync-layout.mjs`); }
    else { writeFileSync(resolve(base, page), html); messages.push(`Updated ${page}`); }
  }
  return { ok, messages };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let result;
  try { result = syncLayout({ check }); } catch (error) { console.error(`sync-layout: ${error.message}`); process.exit(1); }
  for (const m of result.messages) (result.ok ? console.log : console.error)(m);
  if (!result.ok) process.exit(1);
  console.log(check ? 'Layout is up to date on every page.' : 'Layout synced.');
}
