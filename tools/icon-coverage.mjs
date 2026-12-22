// Control icon coverage record (docs/control-icon-coverage.json). Every control, nested control
// and independently actionable binding in every pack must use an icon registered in
// NitroHubPack.icons (pack-schema.js). build-catalog already rejects an official pack with a
// missing or unknown icon; this tool keeps the published coverage record in step with packs/.
// It reads packs/ and writes the record only as regular files: a symbolic link, folder or special
// file under packs/ or at the record path is refused, never followed (SEC-9, SEC-10).
// Usage: node tools/icon-coverage.mjs [--check]
//   (no flag)  rewrite docs/control-icon-coverage.json from packs/
//   --check    fail if the record is out of date or any icon is not registered (never writes)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import schema from '../pack-schema.js';
import { pathKind, notRegularMessage, packsFolderProblems } from './lib/regular-file.mjs';
import { quote, plain, oneLine } from './lib/pack-meta.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RECORD = 'docs/control-icon-coverage.json';

/** Coverage entries for one pack: { pack, path, label, icon, result } in document order. */
export function packCoverage(id, pack, icons = schema.icons) {
  const out = [];
  const result = (icon) => (icon !== undefined && icons[icon] ? 'registered' : 'missing');
  const walk = (items, prefix) => items.forEach((item, i) => {
    const path = `${prefix}items[${i}]`;
    out.push({ pack: id, path, label: item.label, icon: item.icon, result: result(item.icon) });
    if (Array.isArray(item.items)) walk(item.items, `${path}.`);
    for (const [name, b] of Object.entries(item.controlSettings?.bindings ?? {})) out.push({ pack: id, path: `${path}.bindings.${name}`, label: name, icon: b.icon, result: result(b.icon) });
  });
  walk(Array.isArray(pack?.items) ? pack.items : [], '');
  return out;
}

/** Coverage for every pack in <base>/packs, sorted by pack id. Throws on a non-regular entry (SEC-9). */
export function coverage(base = root) {
  const [problem] = packsFolderProblems(base);
  if (problem) throw new Error(problem);
  const dir = resolve(base, 'packs');
  return readdirSync(dir).filter((f) => f.endsWith('.nitrohub-pack.json')).sort()
    .flatMap((f) => packCoverage(f.replace('.nitrohub-pack.json', ''), JSON.parse(readFileSync(resolve(dir, f), 'utf8'))));
}

export const coverageText = (entries) => JSON.stringify(entries, null, 2) + '\n';

/** Runs the command. Returns { code, out, err }. */
export function run(args, base = root) {
  // SEC-10: refuse packs/ and the record path before reading or writing anything.
  const problems = packsFolderProblems(base);
  const target = resolve(base, RECORD);
  const kind = pathKind(target);
  if (kind !== 'file' && kind !== 'missing') problems.push(notRegularMessage(RECORD, kind));
  if (problems.length) return { code: 1, out: [], err: [`Icon coverage refused:\n- ${problems.map(oneLine).join('\n- ')}`] };
  const entries = coverage(base);
  const missing = entries.filter((e) => e.result !== 'registered');
  if (missing.length) return { code: 1, out: [], err: [`Unregistered control icons:\n- ${missing.map((e) => `${oneLine(e.pack)} ${oneLine(e.path)} ${quote(e.label)} (${e.icon === undefined ? 'no icon' : plain(e.icon)})`).join('\n- ')}`] };
  const next = coverageText(entries);
  const packs = new Set(entries.map((e) => e.pack)).size;
  if (args.includes('--check')) {
    const current = kind === 'file' ? readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== next) return { code: 1, out: [], err: [`${RECORD} is out of date. Run: node tools/icon-coverage.mjs`] };
    return { code: 0, out: [`${RECORD} is up to date (${entries.length} controls and bindings in ${packs} packs, all registered).`], err: [] };
  }
  writeFileSync(target, next);
  return { code: 0, out: [`Wrote ${RECORD} (${entries.length} controls and bindings in ${packs} packs, all registered).`], err: [] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = run(process.argv.slice(2));
  for (const line of r.out) console.log(line);
  for (const line of r.err) console.error(line);
  process.exit(r.code);
}
