// Wave 1 creative packs (EP-10, BR-21): US-42 Final Cut Pro and iMovie, US-43 After Effects and
// CapCut, US-44 Lightroom Classic and Affinity Photo, US-45 Pixelmator Pro and GIMP. Common acceptance for every new pack:
// format v2 pack plus a meta file with all US-27 fields, the quality gate with 8 or more meaningful
// controls, every platform the app runs on with official sources, registered icons, the BR-18
// category with 2 or more tags, and version 1.0.0 with an "added" change note.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { run } from '../tools/build-catalog.mjs';
import { run as iconCoverage, packCoverage } from '../tools/icon-coverage.mjs';
import { meaningfulControls } from '../tools/lib/quality.mjs';
import { sourceUrlError, SEMVER } from '../tools/lib/pack-meta.mjs';
import { validateExclusions, validateChangelog } from '../tools/lib/pack-changes.mjs';
import { read, root } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(removePackSites);
const require = createRequire(import.meta.url);
const schema = require('../pack-schema.js');

/** Published wave 1 packs: id -> expected name, category, platforms and story. */
const PUBLISHED = {
  finalcutpro: { name: 'Final Cut Pro', category: 'Video editing', platforms: ['mac'], story: 'US-42' },
  imovie: { name: 'iMovie', category: 'Video editing', platforms: ['mac'], story: 'US-42' },
  aftereffects: { name: 'Adobe After Effects', category: 'Video editing', platforms: ['windows', 'mac'], story: 'US-43' },
  lightroomclassic: { name: 'Adobe Lightroom Classic', category: 'Design and photo', platforms: ['windows', 'mac'], story: 'US-44' },
  affinityphoto: { name: 'Affinity Photo', category: 'Design and photo', platforms: ['windows', 'mac'], story: 'US-44' },
  pixelmatorpro: { name: 'Pixelmator Pro', category: 'Design and photo', platforms: ['mac'], story: 'US-45' },
  gimp: { name: 'GIMP', category: 'Design and photo', platforms: ['windows', 'mac'], story: 'US-45' },
};

const json = (f) => JSON.parse(read(f));
const catalog = () => new Map(json('catalog.json').packs.map((p) => [p.id, p]));
const sources = json('packs/source-domains.json').allowed;
const tags = new Set(Object.keys(json('packs/tags.json').tags));
const changelog = () => json('packs/changelog.json');

for (const [id, want] of Object.entries(PUBLISHED)) {
  test(`${want.story} ${want.name}: published with the common wave 1 acceptance`, () => {
    const pack = json(`packs/${id}.nitrohub-pack.json`);
    const meta = json(`packs/${id}.meta.json`);
    const entry = catalog().get(id);
    assert.ok(entry, `${id} is in catalog.json`);
    // Format v2 pack, valid as an official pack (every control has a registered icon).
    assert.equal(pack.format, 'nitrohub-pack');
    assert.equal(pack.version, 2);
    assert.ok(schema.validate(pack, { official: true }) > 0);
    assert.deepEqual(packCoverage(id, pack).filter((e) => e.result !== 'registered'), []);
    // Meta file with all US-27 fields the gate needs.
    assert.equal(meta.name, want.name);
    assert.equal(meta.category, want.category);
    assert.deepEqual(meta.platforms, want.platforms);
    assert.equal(meta.official, true);
    assert.equal(meta.author, 'NitroHub');
    assert.ok(meta.tags.length >= 2 && meta.tags.every((t) => tags.has(t)), 'two or more tags from tags.json');
    assert.equal(meta.version, '1.0.0');
    assert.match(meta.added, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(meta.updated, meta.added);
    assert.ok(meta.sources.length >= 1);
    for (const s of meta.sources) assert.equal(sourceUrlError(s, sources), null, s);
    assert.ok(meta.assumptions.length > 40, 'assumptions state version, keymap and focus');
    assert.match(meta.assumptions, /focused/);
    assert.equal(meta.verification, undefined, 'no "Tested in app" record: maintainer-only');
    assert.deepEqual(entry.verification, { level: 'schema-validated' });
    // Quality gate: 8 or more meaningful top-level controls, no justification needed.
    assert.ok(meaningfulControls(pack) >= 8, `${id} has ${meaningfulControls(pack)} meaningful controls`);
    assert.equal(meta.minControlsJustification, undefined);
    // Version 1.0.0 with an "added" change note.
    const notes = changelog().entries.filter((e) => e.pack === id);
    assert.deepEqual(notes.map((e) => [e.version, e.type]), [['1.0.0', 'added']]);
    assert.equal(notes[0].date, meta.added);
  });
}

test('US-42 Scenario: Published Mac-only packs (Video editing, platforms [mac], no "Windows only" note)', () => {
  const c = catalog();
  for (const id of ['finalcutpro', 'imovie']) {
    const p = c.get(id);
    assert.equal(p.category, 'Video editing');
    assert.deepEqual(p.platforms, ['mac']);
    assert.equal(p.platformNote, undefined, `${id} shows no Windows-only note`);
  }
});

test('US-42 Scenario: Pack below the minimum (an iMovie draft with 7 meaningful controls fails until enriched or justified)', () => {
  const site = makePackSite();
  site.pack('imovie', (p) => ({ ...p, items: p.items.slice(0, 7) }));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /imovie: below 8 meaningful controls \(7 of 8; enrich, merge or add an approved minControlsJustification\) \[min-controls\]/);
  // A duplicate tile does not count either.
  site.pack('imovie', (p) => ({ ...p, items: [...p.items, { ...p.items[1], label: 'Play / Pause' }] }));
  assert.match(run(['--validate'], site.dir).err.join('\n'), /imovie: below 8 meaningful controls \(7 of 8/);
  // An approved justification lets it through.
  site.meta('imovie', (m) => ({ ...m, minControlsJustification: { reason: 'iMovie documents few shortcuts.', approvedBy: 'Ahmed-M-Hussein', date: '2026-11-28' } }));
  assert.equal(run(['--validate'], site.dir).code, 0);
});

test('Mac-only packs use only shortcuts the format can send on Mac (no Control key: mods are primary, alt and shift)', () => {
  for (const [id, want] of Object.entries(PUBLISHED)) {
    if (want.platforms.join() !== 'mac') continue;
    const walk = (items) => items.flatMap((i) => [i, ...(i.items ? walk(i.items) : []), ...Object.values(i.controlSettings?.bindings ?? {})]);
    for (const item of walk(json(`packs/${id}.nitrohub-pack.json`).items)) {
      for (const keys of [item.keys, item.macKeys].filter(Boolean)) assert.ok(keys.mods.every((m) => ['primary', 'alt', 'shift'].includes(m)), `${id} ${item.label}`);
    }
  }
});

test('docs/control-icon-coverage.json lists every control of every pack with a registered icon (node tools/icon-coverage.mjs --check)', () => {
  const r = iconCoverage(['--check'], root);
  assert.equal(r.code, 0, r.err.join('\n'));
  const coverage = json('docs/control-icon-coverage.json');
  for (const id of Object.keys(PUBLISHED)) assert.ok(coverage.some((e) => e.pack === id), `${id} is in the coverage record`);
});

test('icon-coverage: reports unregistered icons and an out-of-date record; rewrites the record', () => {
  const site = makePackSite();
  const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
  const { join } = require('node:path');
  mkdirSync(join(site.dir, 'docs'));
  assert.match(iconCoverage(['--check'], site.dir).err.join(), /control-icon-coverage\.json is out of date/);
  const w = iconCoverage([], site.dir);
  assert.equal(w.code, 0);
  assert.match(w.out.join(), /Wrote docs\/control-icon-coverage\.json/);
  assert.equal(readFileSync(join(site.dir, 'docs', 'control-icon-coverage.json'), 'utf8'), read('docs/control-icon-coverage.json'));
  assert.equal(iconCoverage(['--check'], site.dir).code, 0);
  site.pack('imovie', (p) => ({ ...p, items: [{ ...p.items[0], icon: 'not-an-icon' }, { type: 'group', label: 'G', items: [], icon: undefined }, ...p.items.slice(1)] }));
  const bad = iconCoverage(['--check'], site.dir);
  assert.equal(bad.code, 1);
  assert.match(bad.err.join('\n'), /imovie items\[0\] "iMovie" \(not-an-icon\)/);
  assert.match(bad.err.join('\n'), /imovie items\[1\] "G" \(no icon\)/);
  writeFileSync(join(site.dir, 'docs', 'control-icon-coverage.json'), '[]\n');
  assert.deepEqual(packCoverage('x', null), []);
});

test('changelog entries for the wave 1 packs are valid semantic versions and dated', () => {
  for (const e of changelog().entries.filter((x) => PUBLISHED[x.pack])) {
    assert.match(e.version, SEMVER);
    assert.equal(e.type, 'added');
    assert.ok(e.note.length > 10);
  }
});

test('icon-coverage CLI entry point (child process)', () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath, ['tools/icon-coverage.mjs', '--check'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /is up to date \(\d+ controls and bindings in \d+ packs, all registered\)/);
});

// ---------------------------------------------------------------- US-43

test('US-43 Scenario: Both platforms covered (After Effects is mac and windows; macKeys only where bindings differ)', () => {
  const p = catalog().get('aftereffects');
  assert.deepEqual([...p.platforms].sort(), ['mac', 'windows']);
  const walk = (items) => items.flatMap((i) => [i, ...(i.items ? walk(i.items) : []), ...Object.values(i.controlSettings?.bindings ?? {})]);
  const all = walk(json('packs/aftereffects.nitrohub-pack.json').items).filter((i) => i.keys);
  // Every After Effects binding maps Ctrl to Command and Alt to Option, so none differs and no
  // macKeys override is needed; the assumptions say so.
  assert.ok(all.length >= 30);
  assert.ok(all.every((i) => i.macKeys === undefined));
  assert.match(json('packs/aftereffects.meta.json').assumptions, /no Mac overrides are needed/);
});

test('US-43 Scenario: App excluded with reason (CapCut is recorded in the pack changelog data, not published)', () => {
  const cl = changelog();
  const capcut = cl.excluded.find((x) => x.pack === 'capcut');
  assert.equal(capcut.app, 'CapCut');
  assert.equal(capcut.story, 'US-43');
  assert.match(capcut.reason, /official/);
  assert.equal(catalog().has('capcut'), false);
  assert.deepEqual(validateChangelog(cl), []);
});

test('BR-21 count: each Sprint 3 wave 1 app is published or excluded with a documented reason', () => {
  const sprint3 = { finalcutpro: 'Final Cut Pro', imovie: 'iMovie', aftereffects: 'Adobe After Effects', capcut: 'CapCut', lightroomclassic: 'Adobe Lightroom Classic', affinityphoto: 'Affinity Photo' };
  const excluded = new Map((changelog().excluded ?? []).map((x) => [x.pack, x]));
  const c = catalog();
  const decided = Object.keys(sprint3).filter((id) => c.has(id) || (excluded.get(id)?.reason ?? '').length > 20);
  const expectDecided = Object.keys(sprint3).filter((id) => PUBLISHED[id] || id === 'capcut');
  assert.deepEqual(decided, expectDecided);
});

test('exclusion records are validated, and an app cannot be both published and excluded', () => {
  assert.deepEqual(validateExclusions(undefined), []);
  assert.deepEqual(validateExclusions({}), ['packs/changelog.json "excluded" must be a list']);
  const e = validateExclusions([
    null, { app: '<b>X</b>', pack: 'Bad', story: 'story', date: '2026-02-30', reason: '', extra: 1 },
    { app: 'Y', pack: 'yy', story: 'US-1', date: '2026-11-29', reason: 'No vendor source.' }, { app: 'Y', pack: 'yy', story: 'US-1', date: '2026-11-29', reason: 'Again.' },
  ]).join('\n');
  for (const re of [/excluded\[0\] must be an object/, /excluded\[1\]\.extra is not a known field/, /excluded\[1\]\.app must not contain markup/, /excluded\[1\]\.pack must be the pack id/,
    /excluded\[1\]\.story must be a story id/, /excluded\[1\]\.date must be a date/, /excluded\[1\]\.reason must be non-empty text/, /excluded\[3\] repeats yy/]) assert.match(e, re);
  const site = makePackSite();
  site.write('packs/changelog.json', { ...site.json('packs/changelog.json'), excluded: [{ app: 'iMovie', pack: 'imovie', story: 'US-42', date: '2026-11-29', reason: 'Testing the cross-check.' }] });
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /imovie: published but also listed in packs\/changelog\.json "excluded"/);
});

// ---------------------------------------------------------------- US-44

test('US-44 Scenario: Published in Design and photo (Lightroom Classic and Affinity Photo, mac and windows)', () => {
  const c = catalog();
  for (const id of ['lightroomclassic', 'affinityphoto']) {
    assert.equal(c.get(id).category, 'Design and photo');
    assert.deepEqual([...c.get(id).platforms].sort(), ['mac', 'windows']);
  }
});

test('US-44 Scenario: Version-specific shortcut (the supported Affinity Photo version is stated in assumptions)', () => {
  const a = json('packs/affinityphoto.meta.json').assumptions;
  assert.match(a, /Affinity Photo 2 \(version 2\)/);
  assert.match(a, /Not checked against Affinity Photo 1/);
  assert.match(json('packs/lightroomclassic.meta.json').assumptions, /Lightroom Classic 13 or later/);
});

// ---------------------------------------------------------------- US-45

test('US-45 Scenario: Platforms match app availability (Pixelmator Pro lists [mac] and GIMP lists [mac, windows])', () => {
  const c = catalog();
  assert.deepEqual(c.get('pixelmatorpro').platforms, ['mac']);
  assert.deepEqual([...c.get('gimp').platforms].sort(), ['mac', 'windows']);
  // GIMP maps Ctrl to Command on Mac, so no binding needs a macKeys override; the assumptions say so.
  const walk = (items) => items.flatMap((i) => [i, ...(i.items ? walk(i.items) : []), ...Object.values(i.controlSettings?.bindings ?? {})]);
  assert.ok(walk(json('packs/gimp.nitrohub-pack.json').items).every((i) => i.macKeys === undefined));
  assert.match(json('packs/gimp.meta.json').assumptions, /maps Ctrl to Command/);
  assert.match(json('packs/pixelmatorpro.meta.json').assumptions, /Control key/);
});

test('US-45 Scenario: Wave 1 complete (8 of 8 wave 1 apps are published or excluded with a documented reason)', () => {
  const wave1 = ['finalcutpro', 'imovie', 'aftereffects', 'capcut', 'lightroomclassic', 'affinityphoto', 'pixelmatorpro', 'gimp'];
  const excluded = new Map((changelog().excluded ?? []).map((x) => [x.pack, x]));
  const c = catalog();
  const decided = wave1.filter((id) => c.has(id) !== excluded.has(id) && (c.has(id) || excluded.get(id).reason.length > 20));
  assert.equal(decided.length, 8, `decided: ${decided.join(', ')}`);
});
