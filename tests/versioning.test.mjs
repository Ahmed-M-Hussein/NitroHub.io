// US-30: enforce pack version bumps and change notes.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { checkVersioning, checkChangelogAppendOnly, validateChangelog, checkPackChanges, DISPLAY_FIELDS } from '../tools/lib/pack-changes.mjs';
import { runCheck } from '../tools/check-pack-changes.mjs';
import { run } from '../tools/build-catalog.mjs';
import { makeRepo, removeRepos } from './git-repo.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(() => { removeRepos(); removePackSites(); });
const entry = (pack, version, type = 'changed', date = '2026-11-15') => ({ pack, version, date, type, note: `${type} ${pack}` });
const check = (repo) => runCheck({ base: repo.dir, ref: 'HEAD', author: 'contributor' }).errors;

/** A base repository where zoom is already versioned 1.0.0 (after the US-31 backfill). */
function versionedRepo() {
  const repo = makeRepo();
  repo.meta('zoom', (m) => ({ ...m, version: '1.0.0', added: '2026-11-01', updated: '2026-11-01' }));
  repo.write('packs/changelog.json', { entries: [] });
  repo.commit('zoom 1.0.0');
  return repo;
}
const changeZoomPack = (repo) => repo.pack('zoom', (p) => ({ ...p, items: [...p.items, { type: 'shortcut', label: 'Extra action', icon: 'run', keys: { mods: ['primary', 'shift'], key: 'k' } }] }));

test('Scenario: Change with bump and note passes', () => {
  const repo = versionedRepo();
  changeZoomPack(repo);
  repo.meta('zoom', (m) => ({ ...m, version: '1.1.0', updated: '2026-11-15' }));
  repo.write('packs/changelog.json', { entries: [entry('zoom', '1.1.0')] });
  assert.deepEqual(check(repo), []);
});

test('Scenario: Change without bump fails', () => {
  const repo = versionedRepo();
  changeZoomPack(repo);
  assert.deepEqual(check(repo), ['zoom: version must increase (still 1.0.0)', 'zoom: updated date must be newer than 2026-11-01']);
  repo.meta('zoom', (m) => ({ ...m, version: '1.1.0', updated: '2026-11-15' }));
  assert.deepEqual(check(repo), ['zoom: add a changelog entry of type "changed" to packs/changelog.json (pack "zoom", version "1.1.0", date, note)']);
});

test('Scenario: Removed pack is recorded', () => {
  const repo = versionedRepo();
  repo.remove('packs/zoom.nitrohub-pack.json');
  repo.remove('packs/zoom.meta.json');
  assert.deepEqual(check(repo), ['zoom: add a changelog entry of type "removed" to packs/changelog.json (pack "zoom", date, note)']);
  repo.write('packs/changelog.json', { entries: [entry('zoom', '1.0.0', 'removed')] });
  assert.deepEqual(check(repo), []);
});

test('a changed display meta field also needs a bump; bookkeeping and maintainer fields do not', () => {
  const repo = versionedRepo();
  repo.meta('zoom', (m) => ({ ...m, description: 'Mute, video, share and leave a Zoom meeting.' }));
  assert.match(check(repo).join(), /zoom: version must increase/);
  const r2 = versionedRepo();
  r2.meta('zoom', (m) => ({ ...m, added: '2026-10-01' }));
  assert.deepEqual(check(r2), [], 'the added date is bookkeeping');
  assert.ok(DISPLAY_FIELDS.includes('tags') && !DISPLAY_FIELDS.includes('verification') && !DISPLAY_FIELDS.includes('updated'));
});

test('a new pack needs a version, an added date and an "added" note', () => {
  const repo = versionedRepo();
  repo.write('packs/newapp.nitrohub-pack.json', repo.read('packs/zoom.nitrohub-pack.json'));
  repo.write('packs/newapp.meta.json', { ...repo.json('packs/zoom.meta.json'), version: undefined, added: undefined });
  assert.deepEqual(check(repo), ['newapp: a new pack needs a version', 'newapp: a new pack needs an added date']);
  repo.meta('newapp', (m) => ({ ...m, version: '1.0.0', added: '2026-11-15', updated: '2026-11-15' }));
  assert.deepEqual(check(repo), ['newapp: add a changelog entry of type "added" to packs/changelog.json (pack "newapp", version "1.0.0", date, note)']);
  repo.write('packs/changelog.json', { entries: [entry('newapp', '1.0.0', 'added')] });
  assert.deepEqual(check(repo), []);
});

test('enrolment: the first version can be backfilled without a note, unless the pack file changed', () => {
  const repo = makeRepo();
  // The committed packs are backfilled since US-31 (Sprint 4); rebuild the pre-backfill base.
  for (const id of ['slack', 'zoom']) repo.meta(id, ({ version, added, updated, sources, assumptions, ...m }) => m);
  repo.commit('before the US-31 backfill');
  repo.meta('slack', (m) => ({ ...m, version: '1.0.0', added: '2026-01-01', updated: '2026-11-01', assumptions: 'Slack desktop app with the default keymap.' }));
  assert.deepEqual(check(repo), [], 'US-31 backfill passes');
  changeZoomPack(repo);
  assert.deepEqual(check(repo), ['zoom: the pack file changed; add a version', 'zoom: the pack file changed; add an updated date']);
  repo.meta('zoom', (m) => ({ ...m, version: '1.0.0', updated: '2026-11-15' }));
  assert.deepEqual(check(repo), ['zoom: add a changelog entry of type "changed" to packs/changelog.json (pack "zoom", version "1.0.0", date, note)']);
});

test('versions cannot decrease or disappear; a bump without a change still needs a note', () => {
  const repo = versionedRepo();
  repo.meta('zoom', (m) => ({ ...m, version: '0.9.0' }));
  assert.deepEqual(check(repo), ['zoom: version must not decrease (1.0.0 to 0.9.0)']);
  repo.meta('zoom', (m) => { const { version, ...rest } = m; return rest; });
  assert.deepEqual(check(repo), ['zoom: version must not be removed']);
  repo.meta('zoom', (m) => ({ ...m, version: '1.0.1', updated: '2026-11-16' }));
  assert.match(check(repo).join(), /add a changelog entry of type "changed" .* version "1\.0\.1"/);
});

test('the changelog is append-only and validated', () => {
  const repo = versionedRepo();
  repo.write('packs/changelog.json', { entries: [entry('zoom', '1.0.0', 'added')] });
  repo.commit('history');
  repo.write('packs/changelog.json', { entries: [] });
  assert.deepEqual(check(repo), ['packs/changelog.json: entry for zoom 1.0.0 was changed or removed; the changelog is append-only']);
  assert.deepEqual(checkChangelogAppendOnly(null, null), []);
  assert.deepEqual(validateChangelog({ entries: [entry('zoom', '1.1.0')] }), []);
  assert.deepEqual(validateChangelog([]), ['packs/changelog.json must be an object with an "entries" list']);
  const errs = validateChangelog({ entries: [7, { pack: 'Bad Id', version: '1', date: 'x', type: 'renamed', note: '<b>', extra: 1 }, entry('a', '1.0.0'), entry('a', '1.0.0')] }).join('\n');
  for (const re of [/entries\[0\] must be an object/, /entries\[1\]\.extra is not a known field/, /entries\[1\]\.pack must be a pack id/, /entries\[1\]\.version must be/, /entries\[1\]\.date must be/, /entries\[1\]\.type must be added, changed or removed/, /entries\[1\]\.note must not contain markup/, /entries\[3\] repeats a 1\.0\.0 changed/]) assert.match(errs, re);
});

test('build-catalog validates packs/changelog.json', () => {
  const site = makePackSite();
  site.write('packs/changelog.json', { entries: [{ pack: 'zoom' }] });
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join(), /packs\/changelog\.json entries\[0\]\.version/);
  site.write('packs/changelog.json', '{ nope');
  assert.match(run(['--validate'], site.dir).err.join(), /packs\/changelog\.json is not valid JSON/);
});

test('unit: a pack missing on both sides, and an unchanged pack, need nothing', () => {
  const same = new Map([['a', { pack: '{}', meta: { version: '1.0.0', updated: '2026-01-01' } }], ['ghost', { pack: null, meta: {} }]]);
  assert.deepEqual(checkVersioning({ base: same, head: same, baseChangelog: null, headChangelog: null }), []);
  assert.deepEqual(checkPackChanges({ base: same, head: same, author: '', maintainers: new Set(), baseChangelog: null, headChangelog: null }), []);
  const bumped = new Map([['a', { pack: '{"x":1}', meta: { version: '1.1.0' } }]]);
  assert.deepEqual(checkVersioning({ base: same, head: bumped, baseChangelog: null, headChangelog: { entries: [entry('a', '1.1.0')] } }), ['a: updated date must be newer than 2026-01-01']);
  const noDates = new Map([['a', { pack: '{}', meta: { version: '1.0.0' } }]]);
  assert.deepEqual(checkVersioning({ base: noDates, head: new Map([['a', { pack: '{"y":1}', meta: { version: '1.0.1', updated: '2026-02-01' } }]]), headChangelog: { entries: [entry('a', '1.0.1')] } }), []);
});
