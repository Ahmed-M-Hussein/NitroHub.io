// QA, Sprint 2: US-30 (version bumps and change notes), run end to end the way .github/workflows/validate.yml runs them:
//   node tools/build-catalog.mjs --validate
//   PR_AUTHOR=<login> node tools/check-pack-changes.mjs --base "origin/$BASE_REF"
// on a full copy of the site in a throwaway git repository with an origin/main base.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePrRepo, removePrRepos, qaShortcuts } from './pr-repo.mjs';

after(removePrRepos);
const MAINTAINER = 'Ahmed-M-Hussein';
/** The two CI steps of validate.yml, in order. */
function ci(r, author) {
  const validate = r.run('build-catalog.mjs', ['--validate']);
  const changes = r.run('check-pack-changes.mjs', ['--base', 'origin/main'], { PR_AUTHOR: author });
  return { validate, changes, ok: validate.code === 0 && changes.code === 0 };
}
const note = (pack, version, type = 'changed', date = '2026-11-15') => ({ pack, version, date, type, note: `QA ${type} note for ${pack}` });
const addNotes = (r, ...entries) => r.write('packs/changelog.json', { ...r.json('packs/changelog.json'), entries: [...r.json('packs/changelog.json').entries, ...entries] });

/** main has zoom enrolled at 1.0.0 (as after the US-31 backfill). */
function enrolledRepo() {
  const r = makePrRepo();
  r.meta('zoom', (m) => ({ ...m, version: '1.0.0', added: '2026-11-01', updated: '2026-11-01' }));
  r.unbaseline('zoom', 'version-missing', 'updated-missing');
  assert.equal(r.run('build-catalog.mjs', ['--validate']).code, 0);
  r.merge('enrol zoom');
  return r;
}
const changeZoom = (r) => r.pack('zoom', (p) => ({ ...p, items: [...p.items, ...qaShortcuts(1, 'Zoom QA')] }));

// ---------------------------------------------------------------- US-30

test('US-30 Scenario: Change with bump and note passes (zoom 1.0.0 to 1.1.0, new date, changelog entry)', () => {
  const r = enrolledRepo();
  changeZoom(r);
  r.meta('zoom', (m) => ({ ...m, version: '1.1.0', updated: '2026-11-15' }));
  addNotes(r, note('zoom', '1.1.0'));
  const out = ci(r, 'drive-by-contributor');
  assert.ok(out.ok, out.validate.all + out.changes.all);
});

test('US-30 Scenario: Change without bump fails with "version must increase" (pack file, and a display meta field)', () => {
  const r = enrolledRepo();
  changeZoom(r);
  let out = ci(r, MAINTAINER);
  assert.equal(out.changes.code, 1);
  assert.match(out.changes.err, /zoom: version must increase \(still 1\.0\.0\)/);
  r.git('checkout', '--', 'packs/zoom.nitrohub-pack.json');
  assert.equal(ci(r, MAINTAINER).changes.code, 0, 'reverting the change clears the error');
  r.meta('zoom', (m) => ({ ...m, match: [...m.match, 'Zoom QA'] }));
  out = ci(r, MAINTAINER);
  assert.match(out.changes.err, /zoom: version must increase/);
  // A bump without a newer date, and with a note for the wrong version, still fails.
  r.meta('zoom', (m) => ({ ...m, version: '1.1.0' }));
  addNotes(r, note('zoom', '1.0.1'));
  out = ci(r, MAINTAINER);
  assert.match(out.changes.err, /zoom: updated date must be newer than 2026-11-01/);
  assert.match(out.changes.err, /zoom: add a changelog entry of type "changed" .*version "1\.1\.0"/);
});

test('US-30 Scenario: Removed pack is recorded (a changelog entry of type "removed" is required)', () => {
  const r = enrolledRepo();
  r.remove('packs/zoom.nitrohub-pack.json');
  r.remove('packs/zoom.meta.json');
  r.unbaseline('zoom');
  let out = ci(r, MAINTAINER);
  assert.equal(out.validate.code, 0, out.validate.all);
  assert.equal(out.changes.code, 1);
  assert.match(out.changes.err, /zoom: add a changelog entry of type "removed" to packs\/changelog\.json/);
  addNotes(r, note('zoom', '1.0.0', 'changed'));
  assert.match(ci(r, MAINTAINER).changes.err, /type "removed"/, 'a note of another type does not count');
  r.git('checkout', '--', 'packs/changelog.json');
  addNotes(r, note('zoom', '1.0.0', 'removed'));
  out = ci(r, MAINTAINER);
  assert.ok(out.ok, out.changes.all);
});

test('US-30: history cannot be rewritten, versions cannot go down, and a new pack needs an "added" note', () => {
  const r = enrolledRepo();
  changeZoom(r);
  r.meta('zoom', (m) => ({ ...m, version: '1.1.0', updated: '2026-11-15' }));
  addNotes(r, note('zoom', '1.1.0'));
  r.merge('zoom 1.1.0');

  r.write('packs/changelog.json', { ...r.json('packs/changelog.json'), entries: [] });
  assert.match(ci(r, MAINTAINER).changes.err, /entry for zoom 1\.1\.0 was changed or removed; the changelog is append-only/);
  r.git('checkout', '--', 'packs/changelog.json');

  r.meta('zoom', (m) => ({ ...m, version: '1.0.9' }));
  assert.match(ci(r, MAINTAINER).changes.err, /zoom: version must not decrease \(1\.1\.0 to 1\.0\.9\)/);
  r.meta('zoom', (m) => { const { version, ...rest } = m; return rest; });
  assert.match(ci(r, MAINTAINER).changes.err, /zoom: version must not be removed/);
  r.git('checkout', '--', 'packs/zoom.meta.json');

  r.write('packs/qanew.nitrohub-pack.json', { format: 'nitrohub-pack', version: 2, title: 'QA New', items: qaShortcuts(10) });
  r.write('packs/qanew.meta.json', { name: 'QA New', category: 'Development', description: 'Run ten QA tasks from the deck.', color: '#123456', icon: 'code', platforms: ['mac'], match: ['QA New'], author: 'NitroHub', official: true, tags: ['ai', 'coding'], version: '1.0.0', added: '2026-11-15', updated: '2026-11-15', sources: ['https://code.visualstudio.com/docs/getstarted/keybindings'], assumptions: 'Default keymap; QA New must be focused.' });
  let out = ci(r, 'drive-by-contributor');
  assert.equal(out.validate.code, 0, out.validate.all);
  assert.match(out.changes.err, /qanew: add a changelog entry of type "added"/);
  addNotes(r, note('qanew', '1.0.0', 'added'));
  out = ci(r, 'drive-by-contributor');
  assert.ok(out.ok, out.changes.all);
});

