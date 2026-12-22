// Release check: has every changed pack been imported in the released NitroHub apps (US-32, NFR-13)?
// Usage: node tools/check-pack-compat.mjs --base <git ref> --record <file> [--markdown]
//   --base      the last released catalogue (for example the tag of the previous site release)
//   --record    the compatibility record, docs/06-release/pack-compat-<release>.json
//   --markdown  also print the results table for the catalogue release note
// Exit codes: 0 the release may go; 1 the release is held (a failed import, a result not yet
// recorded, or an invalid record); 2 usage error.
// Run it from the repository root before merging a catalogue release. The checklist is
// docs/pack-release-checklist.md. It reads packs/ like check-pack-changes.mjs (regular files only).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { packsAt, packsInTree, refError } from './check-pack-changes.mjs';
import { releaseChanges, checkCompatRecord, compatMarkdown } from './lib/pack-compat.mjs';
import { pathKind, notRegularMessage } from './lib/regular-file.mjs';
import { oneLine } from './lib/pack-meta.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'Usage: node tools/check-pack-compat.mjs --base <git ref> --record <file> [--markdown]';

/** Runs the check. Returns { code, out, err } so tests can call it without a child process. */
export function run(argv, cwd = process.cwd()) {
  const out = [];
  const err = [];
  const value = (name) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : undefined; };
  const ref = value('--base');
  const file = value('--record');
  if (!ref || !file) return { code: 2, out, err: [USAGE] };
  // SEC-13: a ref that starts with '-' would be read by git as an option.
  if (refError(ref)) return { code: 2, out, err: [`${oneLine(refError(ref))}. ${USAGE}`] };
  const path = resolve(cwd, file);
  const kind = pathKind(path);
  if (kind === 'missing') return { code: 1, out, err: [`Release held: ${file} does not exist. Copy the template in docs/pack-release-checklist.md.`] };
  if (kind !== 'file') return { code: 1, out, err: [`Release held: ${notRegularMessage(file, kind)}`] };
  let record;
  let changes;
  try {
    record = JSON.parse(readFileSync(path, 'utf8'));
    changes = releaseChanges(packsAt(cwd, ref), packsInTree(cwd));
  } catch (error) { return { code: 1, out, err: [`Release held: ${oneLine(error.message)}`] }; }
  const result = checkCompatRecord(record, changes);
  const needed = changes.filter((c) => c.needsImport);
  out.push(`Packs to import since ${oneLine(ref)}: ${needed.length ? needed.map((c) => `${c.id} (${c.change})`).join(', ') : 'none'}.`);
  const meta = changes.filter((c) => c.change === 'metadata').length;
  if (meta) out.push(`${meta} pack${meta === 1 ? '' : 's'} changed metadata only (no import needed; list one as a sample if you like).`);
  if (argv.includes('--markdown')) out.push('', compatMarkdown(record, changes));
  const problems = [...result.errors, ...result.held, ...result.pending];
  if (problems.length) {
    const why = result.held.length ? 'a pack failed to import; revert or fix it before release' : 'the compatibility record is not complete';
    return { code: 1, out, err: [`Release held (${why}):\n- ${problems.map(oneLine).join('\n- ')}`] };
  }
  out.push(`Compatibility check passed for ${oneLine(record.release)}: ${result.passed.length} pack${result.passed.length === 1 ? '' : 's'} imported in all four apps.`);
  return { code: 0, out, err };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = run(process.argv.slice(2));
  for (const line of r.out) console.log(line);
  for (const line of r.err) console.error(line);
  process.exit(r.code);
}
