// US-28: catalogue quality gate with a ratcheting baseline.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { evaluateQuality, applyBaseline, baselineFrom, baselineKeys, meaningfulControls, sentenceCount, RULES } from '../tools/lib/quality.mjs';
import { run, buildCatalog, qualityGate } from '../tools/build-catalog.mjs';
import { read } from './helpers.mjs';
import { makePackSite, removePackSites, packWith } from './pack-site.mjs';

after(removePackSites);
const config = JSON.parse(read('tools/quality-config.json'));
const completeMeta = (over = {}) => ({
  name: 'Test App', category: 'Development', description: 'Run, debug and test projects from the deck. Needs the editor focused.',
  color: '#123456', icon: 'code', platforms: ['windows', 'mac'], match: ['Test App'], author: 'NitroHub', official: true,
  tags: ['coding', 'keyboard-heavy', 'productivity'], version: '1.0.0', added: '2026-11-15', updated: '2026-11-15',
  sources: ['https://code.visualstudio.com/docs/getstarted/keybindings'], assumptions: 'Default keymap; the editor must be focused.', ...over,
});
const rec = (id, meta, pack = packWith(12)) => ({ id, meta, pack });
const others = [rec('other1', completeMeta({ description: 'Other one.' })), rec('other2', completeMeta({ description: 'Other two.' }))];
const rulesFor = (id, records) => evaluateQuality(records, config).filter((f) => f.id === id).map((f) => f.rule);

/** Adds a new pack (pack file + meta) to a pack site. */
function addPack(site, id, meta, pack) {
  site.write(`packs/${id}.nitrohub-pack.json`, pack);
  site.write(`packs/${id}.meta.json`, meta);
}

test('Scenario: Complete pack passes', () => {
  assert.deepEqual(rulesFor('complete', [rec('complete', completeMeta()), ...others]), []);
  const site = makePackSite();
  addPack(site, 'testapp', completeMeta(), packWith(12));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 0, r.err.join('\n'));
  assert.match(r.out.join('\n'), /Quality gate passed/);
});

test('Scenario: New thin pack is rejected', () => {
  const site = makePackSite();
  addPack(site, 'thinapp', completeMeta(), packWith(5));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /thinapp: below 8 meaningful controls \(5 of 8;.*\[min-controls\]/);
});

test('Scenario: Existing failure is tolerated only through the baseline', () => {
  const site = makePackSite();
  assert.ok(site.json('tools/quality-baseline.json').failures['min-controls'].includes('docker'), 'docker is in the baseline for min-controls');
  const ok = run(['--validate'], site.dir);
  assert.equal(ok.code, 0, 'docker does not fail the build');
  site.pack('docker', (p) => ({ ...p, items: [...p.items, ...packWith(6).items] }));
  assert.equal(meaningfulControls(site.json('packs/docker.nitrohub-pack.json')), 8);
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /docker: min-controls now passes; remove fixed entry from baseline/);
  site.unbaseline('docker', 'min-controls');
  assert.equal(run(['--validate'], site.dir).code, 0, 'passes once the entry is removed');
});

test('Scenario: Generic description rejected', () => {
  const meta = completeMeta({ description: 'Controls and shortcuts for X. Requires NitroHub pack v2.' });
  assert.deepEqual(rulesFor('x', [rec('x', meta), ...others]), ['description-generic']);
  const site = makePackSite();
  addPack(site, 'genericapp', meta, packWith(12));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /genericapp: generic description/);
});

test('the committed catalogue passes the gate, and only through its baseline', () => {
  const { records, errors } = buildCatalog();
  assert.deepEqual(errors, []);
  const gate = qualityGate(records);
  assert.deepEqual(gate.errors, []);
  assert.equal(gate.tolerated.length, gate.baselineSize, 'every baseline entry is a current failure');
  const thin = JSON.parse(read('tools/quality-baseline.json')).failures['min-controls'];
  assert.deepEqual(thin, ['claude', 'docker', 'gamebar', 'obs', 'powertoys', 'steam', 'taskmanager', 'todoist', 'windowssettings'], 'BR-19 thin packs');
});

test('meaningful controls: a group counts once; repeated labels or bindings do not count', () => {
  const s = (label, key, mods = ['primary']) => ({ type: 'shortcut', label, keys: { mods, key } });
  const pack = { items: [
    s('Save', 's'), s('save', 'q'), s('Save as', 's'), s('Open', 'o'),
    { type: 'group', label: 'Edit', items: [s('Cut', 'x'), s('Copy', 'c')] },
    { type: 'group', label: 'Edit', items: [] },
    { type: 'app', label: 'Launch', appName: 'X' }, { type: 'app', label: 'Launch again', appName: 'X' },
    { type: 'system', label: 'Mute', systemAction: 'mute' }, { type: 'slider', label: 'Volume', systemAction: 'volume' },
    { type: 'metric', label: 'CPU', metricKind: 'cpu' }, { type: 'obs', label: 'Scenes', obsPanel: 'scenes' }, { type: 'gaming', label: 'Fav', gamingPanel: 'favorites' },
    { type: 'control', label: 'Meter', controlKind: 'meter', controlSettings: { meterSource: 'cpu' } },
    { type: 'control', label: 'Scrub', controlKind: 'scrub', controlSettings: { bindings: { forward: {}, backward: {} } } },
    { type: 'media', label: 'Media' }, { type: 'notes', label: '' },
  ] };
  // Save, Open, Edit, Launch, Mute, Volume, CPU, Scenes, Fav, Meter, Scrub, Media, (unlabelled notes) = 13
  assert.equal(meaningfulControls(pack), 13);
  assert.equal(meaningfulControls(undefined), 0);
});

test('description rules: missing, duplicate, sentence count', () => {
  assert.equal(sentenceCount('One. Two! Three? Four.'), 4);
  assert.equal(sentenceCount('No full stop'), 1);
  assert.equal(sentenceCount('  '), 0);
  assert.deepEqual(rulesFor('a', [rec('a', completeMeta({ description: '' })), ...others]), ['description-missing']);
  assert.deepEqual(rulesFor('a', [rec('a', completeMeta({ description: 'One. Two. Three. Four.' })), ...others]), ['description-length']);
  const dup = evaluateQuality([rec('a', completeMeta({ description: 'Same text.' })), rec('b', completeMeta({ description: 'same text.' }))], config);
  assert.deepEqual(dup.map((f) => `${f.id} ${f.rule}`), ['a description-duplicate', 'b description-duplicate']);
  assert.match(dup[0].message, /same as b/);
});

test('tags, version, updated date, Windows-only note and category size', () => {
  const meta = completeMeta({ tags: ['coding'], version: undefined, updated: undefined, platforms: ['windows'], category: 'AI' });
  assert.deepEqual(rulesFor('w', [rec('w', meta), ...others]).sort(), ['tags-min', 'updated-missing', 'version-missing', 'windows-only-note']);
  // Sprint 4 fix loop 1, DEF-1: an absent (or empty) added date, sources list or assumptions fails too.
  const bare = completeMeta({ added: undefined, sources: undefined, assumptions: undefined });
  assert.deepEqual(rulesFor('b', [rec('b', bare), ...others]).sort(), ['added-missing', 'assumptions-missing', 'sources-missing']);
  assert.deepEqual(rulesFor('b', [rec('b', completeMeta({ sources: [], assumptions: '  ' })), ...others]).sort(), ['assumptions-missing', 'sources-missing']);
  assert.deepEqual(rulesFor('category:AI', [rec('w', meta), ...others]), ['category-size']);
  assert.deepEqual(rulesFor('w', [rec('w', completeMeta({ tags: undefined, platforms: ['windows'], platformNote: 'Windows only: this app is not available on macOS.' })), ...others]), ['tags-min']);
  assert.deepEqual(rulesFor('zoom', [rec('zoom', completeMeta({ platforms: ['windows'] })), ...others]), [], 'zoom is on the BR-20 Mac-keymap list');
});

test('an approved justification lets a thin pack pass', () => {
  const j = { reason: 'The app exposes few actions.', approvedBy: 'Ahmed-M-Hussein', date: '2026-11-15' };
  assert.deepEqual(rulesFor('t', [rec('t', completeMeta({ minControlsJustification: j }), packWith(3)), ...others]), []);
  assert.deepEqual(evaluateQuality([rec('t', completeMeta(), packWith(3))], {}).map((f) => f.rule), ['category-size', 'min-controls'], 'defaults apply without config');
});

test('baseline: tolerate listed failures, ratchet fixed ones, reject unknown rules, release needs it empty', () => {
  const failures = [{ id: 'a', rule: 'tags-min', message: RULES['tags-min'] }, { id: 'category:Gaming and chat', rule: 'category-size', message: 'x' }];
  const baseline = { failures: baselineFrom(failures) };
  assert.deepEqual(baseline.failures, { 'tags-min': ['a'], 'category-size': ['category:Gaming and chat'] });
  assert.deepEqual(applyBaseline(failures, baseline), { errors: [], tolerated: failures, baselineSize: 2 });
  assert.match(applyBaseline(failures, baseline, { release: true }).errors.join(), /still lists 2 failures; the baseline must be empty/);
  assert.match(applyBaseline([failures[0]], baseline).errors.join(), /category:Gaming and chat: category-size now passes/);
  assert.match(applyBaseline([], { failures: { 'not-a-rule': ['a'] } }).errors.join(), /unknown rule "not-a-rule"/);
  assert.match(applyBaseline(failures, { failures: {} }).errors.join('\n'), /a: needs 2 or more tags \[tags-min\]/);
  assert.equal(baselineKeys(undefined).size, 0);
  assert.deepEqual(applyBaseline([], undefined), { errors: [], tolerated: [], baselineSize: 0 });
});

test('build-catalog --release fails while the baseline is not empty; passes when it is', () => {
  const site = makePackSite();
  const r = run(['--validate', '--release'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join(), /baseline must be empty for a release/);
  site.remove('tools/quality-baseline.json');
  const none = run(['--validate'], site.dir);
  assert.equal(none.code, 1, 'with no baseline every known failure fails');
  const clean = makePackSite();
  for (const f of readdirSync(clean.path('packs')).filter((f) => /\.(nitrohub-pack|meta)\.json$/.test(f))) clean.remove(`packs/${f}`);
  clean.write('tools/quality-baseline.json', { failures: {} });
  addPack(clean, 'one', completeMeta({ description: 'One pack.' }), packWith(9));
  addPack(clean, 'two', completeMeta({ description: 'Two pack.' }), packWith(9));
  const ok = run(['--validate', '--release'], clean.dir);
  assert.equal(ok.code, 0, ok.err.join('\n'));
  assert.match(ok.out.join(), /empty baseline/);
});
