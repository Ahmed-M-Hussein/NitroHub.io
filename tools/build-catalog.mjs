import schema from '../pack-schema.js';
// Validates every pack in packs/ against the pack marketplace contract and writes catalog.json.
// Usage: node tools/build-catalog.mjs [--check | --validate] [--release] [--root <dir>]
//   (no flag)   validate and rewrite catalog.json
//   --check     validate and fail if catalog.json is out of date
//   --validate  validate only, never touches catalog.json (used for pull requests)
//   --release   also fail while tools/quality-baseline.json lists any failure (Release 1 needs it empty)
//   --root      the tree to validate (packs/, packs/changelog.json, tools/quality-baseline.json,
//               catalog.json). Defaults to the repository this script lives in. The rules always
//               come from this script's own repository: pack-schema.js, tools/lib,
//               tools/quality-config.json, tools/maintainers.json, packs/tags.json and
//               packs/source-domains.json. CI runs the base branch's copy with --root set to the
//               pull request checkout, so a pull request cannot weaken its own gate (SEC-1).
// Every mode runs the catalogue quality gate (US-28): a failure not listed in the baseline fails,
// and so does a baseline entry that has been fixed but not removed (ratchet).
// Optional metadata (US-27) is validated from packs/<id>.meta.json and copied into catalog.json.
// Pack files and pack-schema.js are unchanged by it (OI-9, NFR-13).
// Everything read from the validated tree (packs/ and tools/quality-baseline.json) must be a
// regular file: symbolic links and folders under packs/ are rejected, never followed (SEC-9).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { ID, validateMeta, catalogFields, oneLine } from './lib/pack-meta.mjs';
import { evaluateQuality, applyBaseline } from './lib/quality.mjs';
import { validateChangelog } from './lib/pack-changes.mjs';
import { pathKind, packsFolderProblems, optionalFileProblems } from './lib/regular-file.mjs';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Vocabularies the meta files are checked against. */
export function loadVocabulary(base = root) {
  const tags = readJson(resolve(base, 'packs', 'tags.json'));
  const sources = readJson(resolve(base, 'packs', 'source-domains.json'));
  const maintainers = readJson(resolve(base, 'tools', 'maintainers.json'));
  return {
    tags: new Set(Object.keys(tags.tags ?? {})),
    sources: sources.allowed ?? [],
    maintainers: new Set(maintainers.maintainers ?? []),
  };
}

/**
 * Reads and validates every pack. Returns { packs, errors, records } where packs are the
 * catalog.json entries and records keep the parsed meta and pack for the quality gate.
 */
export function buildCatalog(base = root, { config = base } = {}) {
  const dir = resolve(base, 'packs');
  // SEC-9: check the tree with lstat before anything reads it, so no symbolic link is followed.
  const errors = packsFolderProblems(base);
  if (pathKind(dir) !== 'directory') return { packs: [], errors, records: [], vocab: null };
  const fail = (id, msg) => errors.push(`${id}: ${msg}`);
  const vocab = loadVocabulary(config);
  const regular = readdirSync(dir).filter((f) => pathKind(resolve(dir, f)) === 'file');
  const files = regular.filter((f) => f.endsWith('.nitrohub-pack.json')).sort();

  // First pass: read everything, so cross-pack references (macEquivalent) can be checked.
  const raw = [];
  for (const file of files) {
    const id = file.replace('.nitrohub-pack.json', '');
    if (!ID.test(id)) { fail(id, 'id must match ^[a-z0-9][a-z0-9-]{0,47}$'); continue; }
    const bytes = readFileSync(resolve(dir, file));
    let pack = null;
    let items = 0;
    try { pack = JSON.parse(bytes.toString('utf8')); items = schema.validate(pack, { bytes: bytes.length, official: true }); }
    catch (error) { fail(id, error.message); }
    const metaPath = resolve(dir, `${id}.meta.json`);
    const metaKind = pathKind(metaPath);
    if (metaKind === 'missing') { fail(id, 'missing packs/<id>.meta.json'); continue; }
    if (metaKind !== 'file') continue; // already reported by packsFolderProblems
    let meta;
    try { meta = readJson(metaPath); } catch (error) { fail(id, `meta file is not valid JSON (${error.message})`); continue; }
    raw.push({ id, file, bytes, pack, items, meta });
  }
  for (const f of regular.filter((f) => f.endsWith('.meta.json'))) {
    const id = f.replace('.meta.json', '');
    if (!files.includes(`${id}.nitrohub-pack.json`)) fail(id, 'meta file has no matching pack file');
  }

  const changelogPath = resolve(dir, 'changelog.json');
  if (pathKind(changelogPath) === 'file') {
    let changelog = null;
    try { changelog = readJson(changelogPath); errors.push(...validateChangelog(changelog)); } catch (error) { errors.push(`packs/changelog.json is not valid JSON (${error.message})`); }
    // BR-21: an app is either published or excluded with a reason, never both.
    for (const x of Array.isArray(changelog?.excluded) ? changelog.excluded : []) {
      if (typeof x?.pack === 'string' && files.includes(`${x.pack}.nitrohub-pack.json`)) errors.push(`${x.pack}: published but also listed in packs/changelog.json "excluded"; remove one of them`);
    }
  }

  const macPacks = new Set(raw.filter((r) => Array.isArray(r.meta.platforms) && r.meta.platforms.includes('mac')).map((r) => r.id));
  const packs = [];
  for (const r of raw) {
    errors.push(...validateMeta(r.id, r.meta, { ...vocab, macPacks }));
    const m = r.meta;
    packs.push({
      id: r.id, name: m.name, category: m.category, description: m.description, color: m.color, icon: m.icon ?? 'app', platforms: m.platforms,
      match: m.match ?? [], author: m.author, official: m.official === true, items: r.items ?? 0,
      formatVersion: r.pack?.version, file: `packs/${r.file}`, sha256: createHash('sha256').update(r.bytes).digest('hex'),
      ...catalogFields(m),
    });
  }
  return { packs, errors, records: raw, vocab };
}

/**
 * Runs the quality gate on validated records. Returns { errors, tolerated, baselineSize }.
 * The rules (quality-config.json) come from config; the baseline comes from the tree (base).
 */
export function qualityGate(records, base = root, { release = false, config: configBase = base } = {}) {
  const config = readJson(resolve(configBase, 'tools', 'quality-config.json'));
  const baselinePath = resolve(base, 'tools', 'quality-baseline.json');
  const [problem] = optionalFileProblems(base, 'tools/quality-baseline.json');
  if (problem) throw new Error(problem);
  const baseline = existsSync(baselinePath) ? readJson(baselinePath) : { failures: {} };
  return applyBaseline(evaluateQuality(records, config), baseline, { release });
}

export const catalogText = (packs) => JSON.stringify({ version: 1, packs }, null, 2) + '\n';

/**
 * The catalogue that the pack sources in <base>/packs produce, built in memory: nothing is written
 * and validation errors are left to the pack gate (validate.yml). The site checks (check-site,
 * sync-facts) use it instead of catalog.json, because catalog.json is only rebuilt after a pack
 * pull request is merged (catalog.yml): a pack PR that updates the feature guide and the stamped
 * counts passes on the PR itself, and one that forgets them fails on the PR itself (WQ-5).
 * Returns null when base has no packs/ folder (a site-only copy); callers then read catalog.json.
 */
export function sourceCatalog(base = root) {
  if (pathKind(resolve(base, 'packs')) !== 'directory') return null;
  return { version: 1, packs: buildCatalog(base).packs };
}

/**
 * Runs the command line. Returns { code, out, err } so tests can call it without a child process.
 * base holds the rules; --root <dir> (when given) is the tree that is validated.
 */
export function run(args, base = root) {
  const out = [];
  const err = [];
  const at = args.indexOf('--root');
  if (at >= 0 && (!args[at + 1] || args[at + 1].startsWith('--'))) return { code: 2, out, err: ['Usage: node tools/build-catalog.mjs [--check | --validate] [--release] [--root <dir>]'] };
  const config = base;
  if (at >= 0) base = resolve(args[at + 1]);
  if (at >= 0 && !existsSync(resolve(base, 'packs'))) return { code: 1, out, err: [`Catalog invalid: ${base} has no packs/ folder`] };
  const check = args.includes('--check');
  const validateOnly = args.includes('--validate');
  const release = args.includes('--release');
  let result, gate;
  try {
    result = buildCatalog(base, { config });
    if (result.errors.length) return { code: 1, out, err: [`Catalog invalid:\n- ${result.errors.map(oneLine).join('\n- ')}`] };
    gate = qualityGate(result.records, base, { release, config });
  } catch (error) { return { code: 1, out, err: [`Catalog invalid: ${oneLine(error.message)}`] }; }
  const { packs } = result;
  if (gate.errors.length) return { code: 1, out, err: [`Quality gate failed:\n- ${gate.errors.map(oneLine).join('\n- ')}`] };
  if (gate.tolerated.length) out.push(`Quality gate passed with ${gate.tolerated.length} known failure${gate.tolerated.length === 1 ? '' : 's'} in tools/quality-baseline.json (must be empty before Release 1).`);
  else out.push('Quality gate passed with an empty baseline.');
  if (validateOnly) { out.push(`Validated ${packs.length} packs.`); return { code: 0, out, err }; }
  const next = catalogText(packs);
  const target = resolve(base, 'catalog.json');
  if (check) {
    if (!existsSync(target) || readFileSync(target, 'utf8') !== next) { err.push('catalog.json is out of date. Run: node tools/build-catalog.mjs'); return { code: 1, out, err }; }
    out.push(`catalog.json is up to date (${packs.length} packs).`);
  } else {
    writeFileSync(target, next);
    out.push(`Wrote catalog.json with ${packs.length} packs.`);
  }
  return { code: 0, out, err };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = run(process.argv.slice(2));
  for (const line of r.out) console.log(line);
  for (const line of r.err) console.error(line);
  process.exit(r.code);
}
