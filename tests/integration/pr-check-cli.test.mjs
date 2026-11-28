// QA, Sprint 2: US-29 ("Tested in app" needs a maintainer), the US-28 baseline ratchet
// (US-30 is in versioning-cli.test.mjs), run end to end the way .github/workflows/validate.yml runs them:
//   node tools/build-catalog.mjs --validate
//   PR_AUTHOR=<login> node tools/check-pack-changes.mjs --base "origin/$BASE_REF"
// on a full copy of the site in a throwaway git repository with an origin/main base.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makePrRepo, removePrRepos, qaShortcuts } from './pr-repo.mjs';
import { repo } from './site-copy.mjs';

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

test('the committed site passes both validate.yml steps when nothing changes', () => {
  const r = makePrRepo();
  const out = ci(r, 'drive-by-contributor');
  assert.ok(out.ok, out.validate.all + out.changes.all);
  assert.match(out.changes.out, /Pack changes against origin\/main are complete\./);
});

// ---------------------------------------------------------------- US-29

test('US-29 Scenario: Tested in app needs a maintainer (mac, 2026-11-24, app 1.8.0) via PR_AUTHOR, as CI passes it', () => {
  const r = makePrRepo();
  r.meta('slack', (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] } }));
  const bad = ci(r, 'drive-by-contributor');
  assert.equal(bad.validate.code, 0, 'the record itself is well formed');
  assert.equal(bad.changes.code, 1);
  assert.match(bad.changes.err, /slack: only a maintainer can record Tested in app \("drive-by-contributor" is not in tools\/maintainers\.json\)/);

  const none = ci(r, '');
  assert.equal(none.changes.code, 1, 'an unknown author is not a maintainer');
  assert.match(none.changes.err, /only a maintainer can record Tested in app \(the pull request author is unknown/);

  const good = ci(r, MAINTAINER);
  assert.ok(good.ok, good.changes.all);
  assert.equal(r.run('build-catalog.mjs').code, 0);
  assert.deepEqual(r.json('catalog.json').packs.find((p) => p.id === 'slack').verification, { level: 'tested-in-app', tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] });
});

test('US-29: a pull request cannot make its author a maintainer, nor remove or edit a recorded test', () => {
  const r = makePrRepo();
  r.meta('slack', (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] } }));
  r.write('tools/maintainers.json', { ...r.json('tools/maintainers.json'), maintainers: [MAINTAINER, 'drive-by-contributor'] });
  const out = ci(r, 'drive-by-contributor');
  assert.equal(out.changes.code, 1, 'the maintainers list is read from origin/main');
  assert.match(out.changes.err, /slack: only a maintainer can record Tested in app/);

  // The maintainer's record is merged; a contributor then edits it, then removes it.
  r.write('tools/maintainers.json', JSON.parse(readFileSync(join(repo, 'tools', 'maintainers.json'), 'utf8')));
  r.merge('maintainer records a test');
  r.meta('slack', (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-25', appVersion: '1.9.0' }] } }));
  assert.match(ci(r, 'drive-by-contributor').changes.err, /slack: only a maintainer can record Tested in app/);
  r.meta('slack', (m) => { const { verification, ...rest } = m; return rest; });
  assert.match(ci(r, 'drive-by-contributor').changes.err, /slack: only a maintainer can record Tested in app/);
  assert.equal(ci(r, MAINTAINER).changes.code, 0);
});

test('US-28/BR-19: only a maintainer can add a minControlsJustification in a pull request', () => {
  const r = makePrRepo();
  r.meta('docker', (m) => ({ ...m, minControlsJustification: { reason: 'Docker Desktop exposes few actions.', approvedBy: MAINTAINER, date: '2026-11-15' } }));
  r.unbaseline('docker', 'min-controls');
  const out = ci(r, 'drive-by-contributor');
  assert.equal(out.validate.code, 0, out.validate.all);
  assert.equal(out.changes.code, 1);
  assert.match(out.changes.err, /docker: only a maintainer can approve a minControlsJustification/);
  assert.ok(ci(r, MAINTAINER).ok);
});

test('US-28 ratchet: a pull request that adds a baseline entry to hide a new failure is rejected', () => {
  const r = makePrRepo();
  r.write('packs/qathin.nitrohub-pack.json', { format: 'nitrohub-pack', version: 2, title: 'QA Thin', items: qaShortcuts(3) });
  r.write('packs/qathin.meta.json', { name: 'QA Thin', category: 'Development', description: 'Run three QA tasks.', color: '#123456', icon: 'code', platforms: ['mac'], match: ['QA Thin'], author: 'NitroHub', official: true, tags: ['ai', 'coding'], version: '1.0.0', added: '2026-11-15', updated: '2026-11-15', sources: ['https://code.visualstudio.com/docs/getstarted/keybindings'], assumptions: 'Default keymap; QA Thin must be focused.' });
  addNotes(r, note('qathin', '1.0.0', 'added'));
  assert.match(ci(r, MAINTAINER).validate.err, /qathin: below 8 meaningful controls/);
  const b = r.json('tools/quality-baseline.json');
  b.failures['min-controls'].push('qathin');
  r.write('tools/quality-baseline.json', b);
  const out = ci(r, MAINTAINER);
  assert.equal(out.validate.code, 0, 'the gate alone tolerates a listed failure');
  assert.equal(out.changes.code, 1, 'but the pull request check refuses a new baseline entry, even from a maintainer');
  assert.match(out.changes.err, /new entry "min-controls qathin"; fix the pack instead/);
});

test('check-pack-changes error handling: missing --base, unknown ref, malformed JSON', () => {
  const r = makePrRepo();
  let out = r.run('check-pack-changes.mjs', []);
  assert.equal(out.code, 2);
  assert.match(out.err, /Usage: node tools\/check-pack-changes\.mjs --base/);
  out = r.run('check-pack-changes.mjs', ['--base', 'origin/does-not-exist'], { PR_AUTHOR: MAINTAINER });
  assert.equal(out.code, 1);
  assert.match(out.err, /check-pack-changes: cannot read origin\/does-not-exist/);
  r.write('packs/zoom.meta.json', '{ not json');
  out = r.run('check-pack-changes.mjs', ['--base', 'origin/main'], { PR_AUTHOR: MAINTAINER });
  assert.equal(out.code, 1);
  assert.match(out.err, /working tree packs\/zoom\.meta\.json is not valid JSON/);
});
