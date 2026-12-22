// US-33: the 13 categories and tags (BR-18, D-10, D-11; OI-4 accepted).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, validateMeta } from '../tools/lib/pack-meta.mjs';
import { evaluateQuality } from '../tools/lib/quality.mjs';
import { run, loadVocabulary, buildCatalog } from '../tools/build-catalog.mjs';
import { read } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(removePackSites);

/** BR-18 as approved: category -> packs. Bracketed BRD entries are added when their packs ship. */
const BR18 = {
  'AI assistants': ['chatgpt', 'claude'],
  'Audio and music': ['ableton', 'flstudio', 'audacity', 'logicpro'],
  Browsers: ['chrome', 'edge', 'firefox', 'safari'],
  Communication: ['discord', 'slack', 'teams', 'whatsapp', 'zoom'],
  'Design and photo': ['photoshop', 'illustrator', 'figma', 'canva', 'lightroomclassic', 'affinityphoto', 'pixelmatorpro', 'gimp'],
  Development: ['androidstudio', 'cursor', 'docker', 'githubdesktop', 'jetbrains', 'notepadpp', 'postman', 'sublime', 'visualstudio', 'vscode', 'terminal', 'xcode'],
  'Game development and 3D': ['unity', 'unreal', 'blender'],
  Gaming: ['steam', 'gamebar'],
  'Notes and tasks': ['notion', 'obsidian', 'todoist'],
  'Office and documents': ['word', 'excel', 'powerpoint', 'outlook', 'acrobat', 'keynote'],
  'Streaming and media': ['obs', 'spotify', 'vlc'],
  'System tools': ['explorer', 'powertoys', 'taskmanager', 'windowssettings'],
  'Video editing': ['premiere', 'resolve', 'finalcutpro', 'imovie', 'aftereffects'],
};
const expected = new Map(Object.entries(BR18).flatMap(([c, ids]) => ids.map((id) => [id, c])));
const catalog = () => JSON.parse(read('catalog.json')).packs;
const vocab = loadVocabulary();

test('the category list is exactly the 13 BR-18 categories, without "Community" (D-11)', () => {
  assert.equal(CATEGORIES.length, 13);
  assert.deepEqual([...CATEGORIES].sort(), Object.keys(BR18).sort());
  assert.ok(!CATEGORIES.includes('Community'));
  assert.ok(Object.isFrozen(CATEGORIES));
});

test('Scenario: Every pack is mapped as approved (category equals BR-18, 2 or more tags from tags.json)', () => {
  const packs = catalog();
  for (const p of packs) {
    assert.ok(expected.has(p.id), `${p.id} is in the BR-18 mapping`);
    assert.equal(p.category, expected.get(p.id), `${p.id} category`);
    assert.ok(Array.isArray(p.tags) && p.tags.length >= 2, `${p.id} has at least 2 tags`);
    for (const t of p.tags) assert.ok(vocab.tags.has(t), `${p.id} tag "${t}" is in packs/tags.json`);
  }
  // The published BR-18 packs: every mapped pack id that exists is in the catalogue.
  const ids = new Set(packs.map((p) => p.id));
  const published = [...expected.keys()].filter((id) => ids.has(id));
  assert.equal(published.length, packs.length);
});

test('notable BR-18 moves: Teams in Communication, Cursor in Development tagged "ai", Blender in Game development and 3D', () => {
  const byId = new Map(catalog().map((p) => [p.id, p]));
  assert.equal(byId.get('teams').category, 'Communication');
  assert.equal(byId.get('cursor').category, 'Development');
  assert.ok(byId.get('cursor').tags.includes('ai'));
  assert.equal(byId.get('blender').category, 'Game development and 3D');
  assert.equal(byId.get('explorer').category, 'System tools');
});

test('Scenario: Category size rule (no category has fewer than 2 packs)', () => {
  const counts = new Map();
  for (const p of catalog()) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  assert.deepEqual([...counts.keys()].sort(), [...CATEGORIES].sort(), 'every category is used');
  for (const [c, n] of counts) assert.ok(n >= 2, `${c} has ${n} packs`);
  const { records } = buildCatalog();
  assert.deepEqual(evaluateQuality(records, { minControls: 8 }).filter((f) => f.rule === 'category-size' || f.rule === 'tags-min'), []);
});

test('Scenario: Unknown tag rejected ("misc-stuff" fails naming the tag)', () => {
  const meta = JSON.parse(read('packs/zoom.meta.json'));
  const errors = validateMeta('zoom', { ...meta, tags: ['meetings', 'misc-stuff'] }, { ...vocab, macPacks: new Set() });
  assert.deepEqual(errors, ['zoom: meta.tags "misc-stuff" is not in packs/tags.json']);
  const site = makePackSite();
  site.meta('zoom', (m) => ({ ...m, tags: ['meetings', 'misc-stuff'] }));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /zoom: meta\.tags "misc-stuff" is not in packs\/tags\.json/);
});

test('an old category is rejected by validation (unknown category is a hard error)', () => {
  for (const old of ['Creative', 'Gaming and chat', 'Windows tools', 'Community']) {
    const site = makePackSite();
    site.meta('zoom', (m) => ({ ...m, category: old }));
    const r = run(['--validate'], site.dir);
    assert.equal(r.code, 1, old);
    assert.match(r.err.join('\n'), /zoom: meta\.category must be one of: AI assistants, /);
  }
});

test('every tag in packs/tags.json is a slug with an English label, and every pack tag is used from it', () => {
  const tags = JSON.parse(read('packs/tags.json')).tags;
  for (const [slug, label] of Object.entries(tags)) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(typeof label === 'string' && label.trim(), slug);
  }
  assert.deepEqual(Object.keys(tags), Object.keys(tags).slice().sort(), 'tags.json is kept in alphabetical order');
});

test('the generator offers the same 13 categories (mirrors tools/lib/pack-meta.mjs) and no "Community"', () => {
  const src = read('generator.js');
  const list = JSON.parse(src.match(/const CATEGORIES = (\[[^\]]*\]);/)[1]);
  assert.deepEqual(list, [...CATEGORIES]);
  const icons = src.match(/const ICONS = \{([^}]*)\};/)[1];
  for (const c of CATEGORIES) assert.ok(icons.includes(/\s/.test(c) ? `"${c}":` : `${c}:`), `generator icon for ${c}`);
  assert.doesNotMatch(src, /"Community"/);
});

test('the marketplace builds its category chips from the catalogue, not from a hard-coded list', () => {
  const src = read('marketplace.js');
  assert.match(src, /new Set\(state\.packs\.map\(\(p\) => p\.category\)\)/);
  for (const c of CATEGORIES) assert.ok(!src.includes(`"${c}"`), `marketplace.js does not hard-code "${c}"`);
});
