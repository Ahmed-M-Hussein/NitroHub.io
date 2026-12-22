// Pull request check: compares packs/ with the base branch (US-29, US-30, US-28 ratchet).
// Usage: node tools/check-pack-changes.mjs --base <git ref> [--author <github login>]
//   --base    the branch the pull request merges into, for example origin/main
//   --author  the pull request author, for local runs; defaults to the PR_AUTHOR environment
//             variable. In GitHub Actions (GITHUB_ACTIONS=true) --author is ignored and only
//             PR_AUTHOR (set by the workflow from the pull request event) is used (SEC-1).
// Run it from the repository root (it reads git and packs/ in the current directory). In CI the
// workflow runs the base branch's copy of this script against the pull request tree (SEC-1).
// The maintainers list is read from the base ref, so a pull request cannot add its own author.
// When the base ref has no tools/maintainers.json, there are no maintainers (fail closed, SEC-2).
// Everything read from the working tree (packs/, tools/quality-baseline.json) must be a regular
// file: symbolic links and folders are rejected, never followed (SEC-9).
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { checkPackChanges } from './lib/pack-changes.mjs';
import { oneLine } from './lib/pack-meta.mjs';
import { pathKind, notRegularMessage, packsFolderProblems, optionalFileProblems } from './lib/regular-file.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lf = (s) => (s === null ? null : s.replace(/\r\n/g, '\n'));
const PACK = /^packs\/([a-z0-9][a-z0-9-]{0,47})\.(nitrohub-pack|meta)\.json$/;

/**
 * SEC-13: a git ref given on the command line must not look like an option. Refs never start with
 * '-', so refuse one instead of letting git parse it; --end-of-options is passed as well.
 */
export function refError(ref) {
  if (typeof ref !== 'string' || !ref) return 'the git ref is missing';
  if (ref.startsWith('-')) return `the git ref ${JSON.stringify(ref)} must not start with "-"`;
  return null;
}
const checkRef = (ref) => { const e = refError(ref); if (e) throw new Error(e); };

function git(base, args) {
  const r = spawnSync('git', args, { cwd: base, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  return r;
}

/** File text at a git ref, or null when the file does not exist there. */
export function showAt(base, ref, path) {
  checkRef(ref);
  const r = git(base, ['show', '--end-of-options', `${ref}:${path}`]);
  return r.status === 0 ? lf(r.stdout) : null;
}

const parse = (text, where) => {
  if (text === null) return null;
  try { return JSON.parse(text); } catch (error) { throw new Error(`${where} is not valid JSON (${error.message})`); }
};

function collect(paths, read, where) {
  const out = new Map();
  for (const p of paths) {
    const m = p.match(PACK);
    if (!m) continue;
    const entry = out.get(m[1]) ?? { pack: null, meta: null };
    if (m[2] === 'nitrohub-pack') entry.pack = read(p);
    else entry.meta = parse(read(p), `${where} ${p}`);
    out.set(m[1], entry);
  }
  return out;
}

/** Packs at a git ref. */
export function packsAt(base, ref) {
  checkRef(ref);
  const r = git(base, ['ls-tree', '-r', '--name-only', '--end-of-options', ref, '--', 'packs']);
  if (r.status !== 0) throw new Error(`cannot read ${ref}: ${r.stderr.trim()}`);
  return collect(r.stdout.split('\n').filter(Boolean), (p) => showAt(base, ref, p), ref);
}

/** Text of a working-tree file that must be a regular file (SEC-9); null when it is missing. */
function readRegular(base, path) {
  const kind = pathKind(resolve(base, path));
  if (kind === 'missing') return null;
  if (kind !== 'file') throw new Error(notRegularMessage(path, kind));
  return lf(readFileSync(resolve(base, path), 'utf8'));
}

/** Non-regular files the check would read from the working tree (SEC-9). */
export function treeProblems(base) {
  return [...packsFolderProblems(base), ...optionalFileProblems(base, 'tools/quality-baseline.json')];
}

/** Packs in the working tree. Throws on a symbolic link or folder under packs/ (SEC-9). */
export function packsInTree(base) {
  const [problem] = packsFolderProblems(base);
  if (problem) throw new Error(problem);
  const read = (p) => readRegular(base, p);
  return collect(readdirSync(resolve(base, 'packs')).map((f) => `packs/${f}`), read, 'working tree');
}

const readTree = readRegular;

/** Gathers both sides and runs the rules. Returns { errors, warnings }. */
export function runCheck({ base = root, ref, author }) {
  const warnings = [];
  // SEC-9: refuse the tree before reading any of it.
  const problems = treeProblems(base);
  if (problems.length) return { errors: problems, warnings };
  // Never fall back to the working tree copy: the pull request controls it (SEC-2).
  const maintainersText = showAt(base, ref, 'tools/maintainers.json');
  if (maintainersText === null) warnings.push(`tools/maintainers.json is not on ${ref}, so nobody counts as a maintainer for this check`);
  const input = {
    base: packsAt(base, ref),
    head: packsInTree(base),
    author,
    maintainers: new Set(parse(maintainersText, `${ref} tools/maintainers.json`)?.maintainers ?? []),
    baseBaseline: parse(showAt(base, ref, 'tools/quality-baseline.json'), `${ref} tools/quality-baseline.json`),
    headBaseline: parse(readTree(base, 'tools/quality-baseline.json'), 'tools/quality-baseline.json'),
    baseChangelog: parse(showAt(base, ref, 'packs/changelog.json'), `${ref} packs/changelog.json`),
    headChangelog: parse(readTree(base, 'packs/changelog.json'), 'packs/changelog.json'),
  };
  return { errors: checkPackChanges(input), warnings };
}

/** Command-line options. In GitHub Actions the author comes from PR_AUTHOR only (SEC-1). */
export function parseArgs(argv, env = process.env) {
  const value = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  if (env.GITHUB_ACTIONS === 'true') return { ref: value('--base'), author: env.PR_AUTHOR || '' };
  return { ref: value('--base'), author: value('--author') || env.PR_AUTHOR || '' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ref, author } = parseArgs(process.argv.slice(2));
  if (!ref) { console.error('Usage: node tools/check-pack-changes.mjs --base <git ref> [--author <login>]'); process.exit(2); }
  if (refError(ref)) { console.error(`check-pack-changes: ${oneLine(refError(ref))}`); process.exit(2); }
  let result;
  try { result = runCheck({ base: process.cwd(), ref, author }); } catch (error) { console.error(`check-pack-changes: ${oneLine(error.message)}`); process.exit(1); }
  if (process.env.GITHUB_ACTIONS === 'true' && process.argv.includes('--author')) result.warnings.unshift('--author is ignored in GitHub Actions; the author comes from PR_AUTHOR');
  for (const w of result.warnings) console.warn(`Warning: ${oneLine(w)}`);
  if (result.errors.length) { console.error(`Pack changes need attention:\n- ${result.errors.map(oneLine).join('\n- ')}`); process.exit(1); }
  console.log(`Pack changes against ${oneLine(ref)} are complete.`);
}
