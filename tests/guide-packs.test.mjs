// US-46: the feature guide pack list and Mac count agree with the catalogue (BR-21, BR-13, NFR-10).
// The marked table in docs/feature-guide.md is compared with the packs in packs/ (or catalog.json in a
// copy without packs/, WQ-5) by the site-consistency
// check (tools/check-site.mjs). From US-46 on, every pack pull request updates that table.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { START, END, platformText, parsePackList, comparePackList, renderPackList, checkGuidePackList } from '../tools/lib/guide-packs.mjs';
import { checkSite } from '../tools/check-site.mjs';
import { read } from './helpers.mjs';
import { makeSite } from './integration/site-copy.mjs';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const sites = [];
after(() => { for (const s of sites.splice(0)) s.remove(); });
const json = (f) => JSON.parse(read(f));
const guide = () => read('docs/feature-guide.md');

test('US-46 Scenario: Lists agree (the marked pack list in docs/feature-guide.md and catalog.json contain the same official packs)', () => {
  const catalog = json('catalog.json');
  const { rows, errors } = parsePackList(guide());
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map((r) => r.name).sort(), catalog.packs.map((p) => p.name).sort());
  assert.deepEqual(checkGuidePackList(guide(), catalog), []);
  // The Mac count: rows that list Mac equal the catalogue's Mac packs and the stamped fact.
  const mac = catalog.packs.filter((p) => p.platforms.includes('mac')).length;
  assert.equal(rows.filter((r) => r.platforms.includes('Mac')).length, mac);
  assert.ok(guide().includes(`<span data-fact="macPackCount">${mac}</span>`));
  assert.ok(guide().includes(`<span data-fact="packCount">${catalog.packs.length}</span>`));
});

test('US-46: the guide no longer lists CapCut as a pack and names it as excluded', () => {
  const g = guide();
  assert.equal(parsePackList(g).rows.some((r) => /capcut/i.test(r.name)), false);
  assert.doesNotMatch(g.split('\n').find((l) => l.startsWith('| Video and photo packs |')), /CapCut/);
  assert.match(g, /CapCut is not offered/);
  assert.ok(json('packs/changelog.json').excluded.some((x) => x.pack === 'capcut'));
});

test('US-46 Scenario: Drift detected (a pack added to the catalogue but not to the guide fails, naming the pack)', () => {
  const site = makeSite();
  sites.push(site);
  const catalog = JSON.parse(site.read('catalog.json'));
  catalog.packs.push({ ...catalog.packs[0], id: 'newapp', name: 'New App', platforms: ['mac'] });
  site.write('catalog.json', JSON.stringify(catalog, null, 2) + '\n');
  const { failures } = checkSite({ base: site.dir });
  assert.ok(failures.includes('docs/feature-guide.md: pack list is missing "New App" (newapp) from catalog.json; add the row: | New App | Mac |'), failures.join('\n'));
  // The CLI exits 1 and prints the same message.
  const r = site.run('check-site.mjs');
  assert.equal(r.code, 1);
  assert.match(r.err, /pack list is missing "New App" \(newapp\)/);
});

test('US-46: the real check-site run passes on the repository (no pack list failures)', () => {
  const { failures } = checkSite();
  assert.deepEqual(failures.filter((f) => /pack list/.test(f)), []);
});

const cat = { packs: [{ id: 'a', name: 'Alpha', platforms: ['windows', 'mac'] }, { id: 'b', name: 'Beta', platforms: ['mac'] }, { id: 'c', name: 'Gamma', platforms: ['windows'] }] };
const doc = (rows) => ['# Guide', '', START, '| Pack | Platforms |', '|---|---|', ...rows, END, ''].join('\n');

test('guide-packs: render and parse round-trip; platforms are normalised', () => {
  assert.equal(platformText(['mac', 'windows']), 'Windows, Mac');
  assert.equal(platformText(['mac']), 'Mac');
  const text = renderPackList(cat);
  assert.equal(text, [START, '| Pack | Platforms |', '|---|---|', '| Alpha | Windows, Mac |', '| Beta | Mac |', '| Gamma | Windows |', END].join('\n'));
  assert.deepEqual(checkGuidePackList(text, cat), []);
  // Case and order of platforms do not matter; CRLF line endings are read.
  assert.deepEqual(checkGuidePackList(doc(['| Beta | mac |', '|Alpha|Mac, Windows|', '| Gamma | Windows |']).replace(/\n/g, '\r\n'), cat), []);
  assert.deepEqual(parsePackList(doc(['| Beta | Mac |'])), { found: true, rows: [{ name: 'Beta', platforms: 'Mac', line: 6 }], errors: [] });
  assert.deepEqual(renderPackList({}), [START, '| Pack | Platforms |', '|---|---|', END].join('\n'));
});

test('guide-packs: missing markers, bad rows, unknown, repeated, missing packs and platform drift are named', () => {
  assert.deepEqual(checkGuidePackList('# Guide\n', cat), [`has no marked pack list (${START} ... ${END})`]);
  assert.deepEqual(checkGuidePackList(`${START}\n`, cat), [`has no marked pack list (${START} ... ${END})`]);
  const errors = checkGuidePackList(doc(['| Alpha | Windows |', '| Alpha | Windows, Mac |', '| Delta | Mac |', '| Beta | Linux |', '| Gamma |', 'stray text', '']), cat);
  assert.deepEqual(errors, [
    '9: platforms for "Beta" must be Windows, Mac or both',
    '10: pack list row must have two cells (Pack | Platforms)',
    '11: pack list line is not a table row',
    '6: pack list shows "Alpha" on Windows, catalog.json has Windows, Mac',
    '7: pack list repeats "Alpha" (also line 6)',
    '8: pack list names "Delta", which is not an official pack in catalog.json',
    'pack list is missing "Beta" (b) from catalog.json; add the row: | Beta | Mac |',
    'pack list is missing "Gamma" (c) from catalog.json; add the row: | Gamma | Windows |',
  ]);
  assert.deepEqual(comparePackList([], {}), []);
  assert.deepEqual(comparePackList([], { packs: [{ id: 'x', name: 'X' }] }), ['pack list is missing "X" (x) from catalog.json; add the row: | X |  |']);
  // A bad row is reported and its pack still counts as missing.
  const bad = checkGuidePackList(doc(['| Beta | Linux |', '| Alpha | Windows, Mac |', '| Gamma | Windows |']), cat);
  assert.deepEqual(bad, ['6: platforms for "Beta" must be Windows, Mac or both', 'pack list is missing "Beta" (b) from catalog.json; add the row: | Beta | Mac |']);
});

test('check-site: an unreadable catalog.json is reported for the pack list check', () => {
  const site = makeSite();
  sites.push(site);
  site.write('catalog.json', '{ not json');
  const { failures } = checkSite({ base: site.dir });
  assert.ok(failures.some((f) => /^catalog\.json: cannot read it to check the feature guide pack list/.test(f)), failures.join('\n'));
});

test('WQ-7: community packs (official: false) are neither required nor accepted in the guide table', () => {
  const mixed = { packs: [...cat.packs, { id: 'd', name: 'Delta', platforms: ['mac'], official: false }] };
  assert.deepEqual(checkGuidePackList(renderPackList(cat), mixed), []);
  assert.equal(renderPackList(mixed), renderPackList(cat));
  assert.deepEqual(comparePackList([{ name: 'Delta', platforms: 'Mac', line: 3 }], mixed), ['3: pack list names "Delta", which is not an official pack in catalog.json',
    'pack list is missing "Alpha" (a) from catalog.json; add the row: | Alpha | Windows, Mac |',
    'pack list is missing "Beta" (b) from catalog.json; add the row: | Beta | Mac |',
    'pack list is missing "Gamma" (c) from catalog.json; add the row: | Gamma | Windows |']);
  // The source label names where the catalogue came from.
  assert.deepEqual(comparePackList([], { packs: [{ id: 'x', name: 'X', platforms: ['mac'] }] }, { source: 'packs/' }), ['pack list is missing "X" (x) from packs/; add the row: | X | Mac |']);
});

test('WQ-5: sourceCatalog builds catalog.json from packs/ in memory, and is null without packs/', async () => {
  const { sourceCatalog, catalogText } = await import('../tools/build-catalog.mjs');
  assert.equal(catalogText(sourceCatalog().packs), read('catalog.json'), 'the committed catalogue is what packs/ produces');
  const site = makeSite();
  sites.push(site);
  assert.equal(sourceCatalog(site.dir), null);
});

test('WQ-5: with packs/ present, check-site checks the guide against the pack sources, not catalog.json', () => {
  const site = makeSite({ packs: true });
  sites.push(site);
  // A stale catalog.json (the bot has not rebuilt it yet) does not affect the pack list check.
  site.edit('catalog.json', (t) => { const c = JSON.parse(t); c.packs = c.packs.filter((p) => p.id !== 'keynote'); return JSON.stringify(c, null, 2) + '\n'; });
  assert.deepEqual(checkSite({ base: site.dir }).failures.filter((f) => /pack list/.test(f)), []);
  // Removing the pack from packs/ makes its guide row stale, named against packs/.
  rmSync(join(site.dir, 'packs', 'keynote.nitrohub-pack.json'));
  rmSync(join(site.dir, 'packs', 'keynote.meta.json'));
  const failures = checkSite({ base: site.dir }).failures.filter((f) => /pack list/.test(f));
  assert.equal(failures.length, 1, failures.join('\n'));
  assert.match(failures[0], /^docs\/feature-guide\.md:\d+: pack list names "Keynote", which is not an official pack in packs\/$/);
});

test('WQ-5: unreadable pack sources are reported for the pack list check (no fallback to catalog.json)', () => {
  const site = makeSite({ packs: true });
  sites.push(site);
  site.write('packs/tags.json', '{ not json');
  const { failures } = checkSite({ base: site.dir });
  assert.ok(failures.some((f) => /^packs\/: cannot read the pack sources to check the feature guide pack list/.test(f)), failures.join('\n'));
  assert.equal(failures.some((f) => /pack list (is missing|names)/.test(f)), false);
});
