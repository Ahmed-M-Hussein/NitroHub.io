// Wave 2 Mac packs (EP-16, BR-31, D-17): US-68 Safari and Keynote, US-70 Xcode and Logic Pro.
// Common acceptance for every new pack: format v2 pack plus a meta file with all US-27 fields, the
// quality gate with 8 or more meaningful controls, official sources on the allowlist, registered
// icons, the BR-18 category with 2 or more tags, version 1.0.0 with an "added" change note, no
// Control-key shortcut (C3), and a row in the feature guide pack list (US-46).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { run } from '../tools/build-catalog.mjs';
import { packCoverage } from '../tools/icon-coverage.mjs';
import { meaningfulControls } from '../tools/lib/quality.mjs';
import { sourceUrlError } from '../tools/lib/pack-meta.mjs';
import { validateChangelog } from '../tools/lib/pack-changes.mjs';
import { parsePackList } from '../tools/lib/guide-packs.mjs';
import { read } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(removePackSites);
const require = createRequire(import.meta.url);
const schema = require('../pack-schema.js');

/** Published wave 2 packs: id -> expected name, category, platforms, story and source host. */
const PUBLISHED = {
  safari: { name: 'Safari', category: 'Browsers', story: 'US-68', host: 'support.apple.com' },
  keynote: { name: 'Keynote', category: 'Office and documents', story: 'US-68', host: 'support.apple.com' },
  xcode: { name: 'Xcode', category: 'Development', story: 'US-70', host: 'developer.apple.com' },
  logicpro: { name: 'Logic Pro', category: 'Audio and music', story: 'US-70', host: 'support.apple.com' },
};

const json = (f) => JSON.parse(read(f));
const catalog = () => new Map(json('catalog.json').packs.map((p) => [p.id, p]));
const sources = json('packs/source-domains.json').allowed;
const tags = new Set(Object.keys(json('packs/tags.json').tags));
const walk = (items) => items.flatMap((i) => [i, ...(i.items ? walk(i.items) : []), ...Object.values(i.controlSettings?.bindings ?? {})]);

for (const [id, want] of Object.entries(PUBLISHED)) {
  test(`${want.story} ${want.name}: published with the common wave 2 acceptance`, () => {
    const pack = json(`packs/${id}.nitrohub-pack.json`);
    const meta = json(`packs/${id}.meta.json`);
    const entry = catalog().get(id);
    assert.ok(entry, `${id} is in catalog.json`);
    assert.equal(pack.format, 'nitrohub-pack');
    assert.equal(pack.version, 2);
    assert.ok(schema.validate(pack, { official: true }) > 0);
    assert.deepEqual(packCoverage(id, pack).filter((e) => e.result !== 'registered'), []);
    assert.equal(meta.name, want.name);
    assert.equal(entry.category, want.category);
    assert.deepEqual(entry.platforms, ['mac'], 'wave 2 apps are Mac-only');
    assert.equal(meta.official, true);
    assert.equal(meta.author, 'NitroHub');
    assert.ok(meta.tags.length >= 2 && meta.tags.every((t) => tags.has(t)), 'two or more tags from tags.json');
    assert.equal(meta.version, '1.0.0');
    assert.equal(meta.updated, meta.added);
    assert.ok(meta.sources.length >= 1);
    for (const s of meta.sources) {
      assert.equal(sourceUrlError(s, sources), null, s);
      assert.equal(new URL(s).hostname, want.host);
    }
    assert.match(meta.assumptions, /focused/);
    assert.match(meta.assumptions, /Control/, 'the Control-key exclusion (C3) is stated');
    assert.equal(meta.verification, undefined, 'no "Tested in app" record: maintainer-only');
    assert.deepEqual(entry.verification, { level: 'schema-validated' });
    assert.ok(meaningfulControls(pack) >= 8, `${id} has ${meaningfulControls(pack)} meaningful controls`);
    assert.equal(meta.minControlsJustification, undefined);
    // No Control key: the format cannot send it on Mac, so only primary, alt and shift appear.
    for (const item of walk(pack.items)) for (const keys of [item.keys, item.macKeys].filter(Boolean)) assert.ok(keys.mods.every((m) => ['primary', 'alt', 'shift'].includes(m)), `${id} ${item.label}`);
    const notes = json('packs/changelog.json').entries.filter((e) => e.pack === id);
    assert.deepEqual(notes.map((e) => [e.version, e.type, e.date]), [['1.0.0', 'added', meta.added]]);
    // US-46: the feature guide lists the pack in the same change.
    assert.ok(parsePackList(read('docs/feature-guide.md')).rows.some((r) => r.name === want.name && r.platforms === 'Mac'), `${want.name} is in the guide pack list`);
    assert.ok(json('docs/control-pack-review.json').some((r) => r.id === id && r.source === meta.sources[0]), 'review row');
  });
}

// ---------------------------------------------------------------- US-68

test('US-68 Scenario: Published (Safari in "Browsers" and Keynote in "Office and documents", both with platforms [mac])', () => {
  const c = catalog();
  assert.equal(c.get('safari').category, 'Browsers');
  assert.equal(c.get('keynote').category, 'Office and documents');
  for (const id of ['safari', 'keynote']) assert.deepEqual(c.get(id).platforms, ['mac']);
});

test('US-68 Scenario: Dropped app (an app dropped from wave 2 has its reason recorded in the pack changelog data)', () => {
  // Nothing was dropped in Sprint 4; this shows the record a drop needs and that the gate enforces it.
  const site = makePackSite();
  site.remove('packs/keynote.nitrohub-pack.json');
  site.remove('packs/keynote.meta.json');
  const cl = site.json('packs/changelog.json');
  const drop = { app: 'Keynote', pack: 'keynote', story: 'US-68', date: '2026-11-29', reason: 'Example: no official shortcut source could be cited for 8 meaningful controls.' };
  site.write('packs/changelog.json', { ...cl, entries: cl.entries.filter((e) => e.pack !== 'keynote'), excluded: [...cl.excluded, drop] });
  assert.deepEqual(validateChangelog(site.json('packs/changelog.json')), []);
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 0, r.err.join('\n'));
  // A drop without a reason is rejected.
  site.write('packs/changelog.json', { ...cl, excluded: [...cl.excluded, { ...drop, reason: '' }] });
  assert.match(run(['--validate'], site.dir).err.join('\n'), /excluded\[1\]\.reason must be non-empty text/);
  // The real changelog lists no wave 2 drop.
  assert.deepEqual(json('packs/changelog.json').excluded.filter((x) => ['US-68', 'US-69', 'US-70'].includes(x.story)), []);
});

test('US-68: Safari tab navigation avoids Control-Tab (Shift-Command brackets) and page history uses Command brackets', () => {
  const items = json('packs/safari.nitrohub-pack.json').items;
  const tabs = items.find((i) => i.label === 'Tab navigation').controlSettings.bindings;
  assert.deepEqual([tabs.backward.keys, tabs.forward.keys], [{ mods: ['primary', 'shift'], key: 'bracketleft' }, { mods: ['primary', 'shift'], key: 'bracketright' }]);
  const history = items.find((i) => i.label === 'Page history').controlSettings.bindings;
  assert.deepEqual([history.backward.keys, history.forward.keys], [{ mods: ['primary'], key: 'bracketleft' }, { mods: ['primary'], key: 'bracketright' }]);
});

test('US-68: Keynote states that slideshow keys only work while the slideshow plays', () => {
  assert.match(json('packs/keynote.meta.json').assumptions, /only while the slideshow is playing/);
  const show = json('packs/keynote.nitrohub-pack.json').items.find((i) => i.label === 'Play slideshow');
  assert.deepEqual(show.keys, { mods: ['primary', 'alt'], key: 'p' });
});

// ---------------------------------------------------------------- US-70

test('US-70 Scenario: Published (Xcode in "Development" and Logic Pro in "Audio and music", both meeting the gate)', () => {
  const c = catalog();
  assert.equal(c.get('xcode').category, 'Development');
  assert.equal(c.get('logicpro').category, 'Audio and music');
  for (const id of ['xcode', 'logicpro']) {
    assert.ok(meaningfulControls(json(`packs/${id}.nitrohub-pack.json`)) >= 8, id);
    assert.equal(json(`packs/${id}.meta.json`).minControlsJustification, undefined, `${id} needs no justification`);
  }
  // The gate passes on the committed catalogue with no baseline entry for either pack.
  const baseline = Object.values(json('tools/quality-baseline.json').failures).flat();
  assert.equal(baseline.includes('xcode') || baseline.includes('logicpro'), false);
});

test('US-70 Scenario: Thin result (Logic Pro leaves out Control-key actions and still reaches 8 meaningful controls)', () => {
  const pack = json('packs/logicpro.nitrohub-pack.json');
  // The format's only modifiers are primary (Command), alt (Option) and shift, so no binding sends Control.
  for (const item of walk(pack.items)) for (const keys of [item.keys, item.macKeys].filter(Boolean)) assert.ok(keys.mods.every((m) => ['primary', 'alt', 'shift'].includes(m)), item.label);
  assert.match(json('packs/logicpro.meta.json').assumptions, /need the Control key are left out/);
  assert.ok(meaningfulControls(pack) >= 8);
  // Were the pack thin, a draft with 7 meaningful controls fails until it carries an approved justification.
  const site = makePackSite();
  site.pack('logicpro', (p) => ({ ...p, items: p.items.slice(0, 7) }));
  assert.match(run(['--validate'], site.dir).err.join('\n'), /logicpro: below 8 meaningful controls \(7 of 8/);
  site.meta('logicpro', (m) => ({ ...m, minControlsJustification: { reason: 'Logic Pro needs Control for many key commands (C3).', approvedBy: 'Ahmed-M-Hussein', date: '2026-11-29' } }));
  assert.equal(run(['--validate'], site.dir).code, 0);
});

test('US-70: Xcode uses the long-stable bindings and states the age of its archived source', () => {
  const items = walk(json('packs/xcode.nitrohub-pack.json').items);
  const keys = (label) => items.find((i) => i.label === label).keys;
  assert.deepEqual(keys('Build'), { mods: ['primary'], key: 'b' });
  assert.deepEqual(keys('Run'), { mods: ['primary'], key: 'r' });
  assert.deepEqual(keys('Test'), { mods: ['primary'], key: 'u' });
  assert.deepEqual(keys('Clean build folder'), { mods: ['primary', 'shift'], key: 'k' });
  assert.deepEqual(keys('Stop'), { mods: ['primary'], key: 'period' });
  const a = json('packs/xcode.meta.json').assumptions;
  assert.match(a, /archived Xcode shortcut reference/);
  assert.match(a, /Fn key/);
  assert.ok(json('packs/source-domains.json').allowed.includes('developer.apple.com'));
});

test('BR-31: wave 2 so far (Sprint 4) is 4 of 4 published, none dropped', () => {
  const c = catalog();
  assert.deepEqual(['safari', 'keynote', 'xcode', 'logicpro'].filter((id) => c.has(id)), ['safari', 'keynote', 'xcode', 'logicpro']);
});
