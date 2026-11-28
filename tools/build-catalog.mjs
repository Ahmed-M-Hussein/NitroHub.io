import schema from '../pack-schema.js';
// Validates every pack in packs/ against the pack marketplace contract and writes catalog.json.
// Usage: node tools/build-catalog.mjs [--check | --validate]
//   (no flag)   validate and rewrite catalog.json
//   --check     validate and fail if catalog.json is out of date
//   --validate  validate only, never touches catalog.json (used for pull requests)
// Optional metadata (US-27) is validated from packs/<id>.meta.json and copied into catalog.json.
// Pack files and pack-schema.js are unchanged by it (OI-9, NFR-13).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { ID, validateMeta, catalogFields } from './lib/pack-meta.mjs';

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
export function buildCatalog(base = root) {
  const dir = resolve(base, 'packs');
  const errors = [];
  const fail = (id, msg) => errors.push(`${id}: ${msg}`);
  const vocab = loadVocabulary(base);
  const files = readdirSync(dir).filter((f) => f.endsWith('.nitrohub-pack.json')).sort();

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
    if (!existsSync(metaPath)) { fail(id, 'missing packs/<id>.meta.json'); continue; }
    let meta;
    try { meta = readJson(metaPath); } catch (error) { fail(id, `meta file is not valid JSON (${error.message})`); continue; }
    raw.push({ id, file, bytes, pack, items, meta });
  }
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.meta.json'))) {
    const id = f.replace('.meta.json', '');
    if (!files.includes(`${id}.nitrohub-pack.json`)) fail(id, 'meta file has no matching pack file');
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

export const catalogText = (packs) => JSON.stringify({ version: 1, packs }, null, 2) + '\n';

/** Runs the command line. Returns { code, out, err } so tests can call it without a child process. */
export function run(args, base = root) {
  const out = [];
  const err = [];
  const check = args.includes('--check');
  const validateOnly = args.includes('--validate');
  let result;
  try { result = buildCatalog(base); } catch (error) { return { code: 1, out, err: [`Catalog invalid: ${error.message}`] }; }
  const { packs, errors } = result;
  if (errors.length) return { code: 1, out, err: [`Catalog invalid:\n- ${errors.join('\n- ')}`] };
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
