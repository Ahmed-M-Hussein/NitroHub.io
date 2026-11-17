import schema from '../pack-schema.js';
// Validates every pack in packs/ against the pack marketplace contract and writes catalog.json.
// Usage: node tools/build-catalog.mjs [--check | --validate]
//   (no flag)   validate and rewrite catalog.json
//   --check     validate and fail if catalog.json is out of date
//   --validate  validate only, never touches catalog.json (used for pull requests)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = resolve(root, 'packs');
const check = process.argv.includes('--check');
const validateOnly = process.argv.includes('--validate');

const CATEGORIES = ['Development', 'Creative', 'Gaming and chat', 'Microsoft Office', 'Notes and documents', 'Windows tools', 'Browsers', 'AI', 'Streaming and media', 'Game development', 'Community'];
const TYPES = new Set(['app', 'obs', 'gaming', 'system', 'stats', 'metric', 'media', 'notes', 'group', 'shortcut']);
const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const MODS = new Set(['primary', 'alt', 'shift']);
const KEYS = new Set([...'abcdefghijklmnopqrstuvwxyz0123456789', ...Array.from({ length: 20 }, (_, i) => `f${i + 1}`),
  'enter', 'escape', 'tab', 'space', 'backspace', 'delete', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown',
  'minus', 'equal', 'comma', 'period', 'slash', 'backslash', 'semicolon', 'quote', 'bracketleft', 'bracketright', 'grave']);
const SYSTEM = new Set(['play-pause', 'next-track', 'previous-track', 'desktop-previous', 'desktop-next', 'volume-up', 'volume-down', 'mute']);
const METRIC = new Set(['cpu', 'memory', 'disk', 'battery', 'network', 'thermal', 'gpu']);
const OBS = new Set(['outputs', 'scenes', 'audio', 'sources', 'status']);
const GAMING = new Set(['favorites', 'session', 'audio', 'discord', 'twitch', 'soundboard', 'lighting', 'feedback']);
const ITEM_FIELDS = new Set(['type', 'label', 'span', 'obsPanel', 'gamingPanel', 'appName', 'systemAction', 'metricKind', 'items', 'keys']);
const errors = [];
const fail = (id, msg) => errors.push(`${id}: ${msg}`);

function validatePack(id, bytes) {
  try { return schema.validate(JSON.parse(bytes.toString('utf8')), {bytes: bytes.length, official: true}); }
  catch(error) { fail(id, error.message); return 0; }
}

const files = readdirSync(dir).filter((f) => f.endsWith('.nitrodeck-pack.json')).sort();
const packs = [];
for (const file of files) {
  const id = file.replace('.nitrodeck-pack.json', '');
  if (!ID.test(id)) { fail(id, 'id must match ^[a-z0-9][a-z0-9-]{0,47}$'); continue; }
  const bytes = readFileSync(resolve(dir, file));
  const items = validatePack(id, bytes);
  const metaPath = resolve(dir, `${id}.meta.json`);
  if (!existsSync(metaPath)) { fail(id, 'missing packs/<id>.meta.json'); continue; }
  const m = JSON.parse(readFileSync(metaPath, 'utf8'));
  if (!CATEGORIES.includes(m.category)) fail(id, `category must be one of: ${CATEGORIES.join(', ')}`);
  if (typeof m.name !== 'string' || !m.name || m.name.length > 60) fail(id, 'meta.name required (max 60)');
  if (typeof m.description !== 'string' || m.description.length > 200) fail(id, 'meta.description required (max 200)');
  if (!/^#[0-9A-Fa-f]{6}$/.test(m.color ?? '')) fail(id, 'meta.color must be #RRGGBB');
  if (!Array.isArray(m.platforms) || !m.platforms.length || !m.platforms.every((p) => ['windows', 'mac'].includes(p))) fail(id, 'meta.platforms must be a non-empty list of windows/mac');
  if (typeof m.author !== 'string' || !m.author) fail(id, 'meta.author required');
  packs.push({
    id, name: m.name, category: m.category, description: m.description, color: m.color, icon: m.icon ?? 'app', platforms: m.platforms,
    match: m.match ?? [], author: m.author, official: m.official === true, items: items ?? 0,
    formatVersion: JSON.parse(bytes.toString('utf8')).version, file: `packs/${file}`, sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}
if (errors.length) { console.error(`Catalog invalid:\n- ${errors.join('\n- ')}`); process.exit(1); }

if (validateOnly) { console.log(`Validated ${packs.length} packs.`); process.exit(0); }
const next = JSON.stringify({ version: 1, packs }, null, 2) + '\n';
const target = resolve(root, 'catalog.json');
if (check) {
  if (!existsSync(target) || readFileSync(target, 'utf8') !== next) { console.error('catalog.json is out of date. Run: node tools/build-catalog.mjs'); process.exit(1); }
  console.log(`catalog.json is up to date (${packs.length} packs).`);
} else {
  writeFileSync(target, next);
  console.log(`Wrote catalog.json with ${packs.length} packs.`);
}
