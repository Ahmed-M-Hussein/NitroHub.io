// US-29: verification levels and the "Tested in app" record.
// Assumption (OI-7, BRD proposal): "Tested in app" is recorded per platform, and "Untested" is
// never used for marketplace packs (every published pack passes validation).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { testedChanged, checkMaintainerOnly, checkBaselineShrinks } from '../tools/lib/pack-changes.mjs';
import { runCheck, parseArgs } from '../tools/check-pack-changes.mjs';
import { run } from '../tools/build-catalog.mjs';
import { validateMeta, LEVELS } from '../tools/lib/pack-meta.mjs';
import { root, packCount } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';
import { makeRepo, removeRepos } from './git-repo.mjs';

after(() => { removePackSites(); removeRepos(); });
const tested = { platform: 'mac', date: '2026-12-10', appVersion: '1.8.0' };
const addTested = (m) => ({ ...m, verification: { tested: [tested] } });

test('Scenario: Schema-validated is automatic', () => {
  const site = makePackSite();
  const r = run([], site.dir);
  assert.equal(r.code, 0, r.err.join('\n'));
  const catalog = site.json('catalog.json');
  assert.equal(catalog.packs.length, packCount());
  for (const p of catalog.packs) assert.deepEqual(p.verification, { level: LEVELS.schemaValidated }, p.id);
});

test('Scenario: Tested in app needs a maintainer', () => {
  const repo = makeRepo();
  repo.meta('slack', addTested);
  const r = runCheck({ base: repo.dir, ref: 'HEAD', author: 'drive-by-contributor' });
  assert.deepEqual(r.errors, ['slack: only a maintainer can record Tested in app ("drive-by-contributor" is not in tools/maintainers.json)']);
  assert.deepEqual(runCheck({ base: repo.dir, ref: 'HEAD', author: 'Ahmed-M-Hussein' }).errors, [], 'a maintainer may record it');
  assert.match(runCheck({ base: repo.dir, ref: 'HEAD', author: '' }).errors.join(), /author is unknown/);
});

test('Scenario: Tested in app needs a maintainer (command line, author from PR_AUTHOR)', () => {
  const repo = makeRepo();
  repo.meta('slack', addTested);
  const cli = (env, extra = []) => spawnSync(process.execPath, [join(root, 'tools', 'check-pack-changes.mjs'), '--base', 'HEAD', ...extra], { cwd: repo.dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '', ...env } });
  const fail = cli({ PR_AUTHOR: 'drive-by-contributor' });
  assert.equal(fail.status, 1);
  assert.match(fail.stderr, /slack: only a maintainer can record Tested in app/);
  const ok = cli({ PR_AUTHOR: 'Ahmed-M-Hussein' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Pack changes against HEAD are complete/);
  assert.deepEqual(parseArgs(['--base', 'origin/main'], { PR_AUTHOR: 'someone' }), { ref: 'origin/main', author: 'someone' });
  assert.deepEqual(parseArgs(['--base', 'x', '--author', 'a'], {}), { ref: 'x', author: 'a' });
  // SEC-1: in GitHub Actions only PR_AUTHOR counts; --author cannot override it.
  assert.deepEqual(parseArgs(['--base', 'x', '--author', 'Ahmed-M-Hussein'], { GITHUB_ACTIONS: 'true', PR_AUTHOR: 'someone' }), { ref: 'x', author: 'someone' });
  assert.deepEqual(parseArgs(['--base', 'x', '--author', 'Ahmed-M-Hussein'], { GITHUB_ACTIONS: 'true' }), { ref: 'x', author: '' });
  const ignored = cli({ GITHUB_ACTIONS: 'true', PR_AUTHOR: 'drive-by-contributor' }, ['--author', 'Ahmed-M-Hussein']);
  assert.equal(ignored.status, 1);
  assert.match(ignored.stderr, /--author is ignored in GitHub Actions/);
  assert.match(ignored.stderr, /slack: only a maintainer can record Tested in app/);
  const usage = spawnSync(process.execPath, [join(root, 'tools', 'check-pack-changes.mjs')], { encoding: 'utf8' });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /Usage/);
  const bad = spawnSync(process.execPath, [join(root, 'tools', 'check-pack-changes.mjs'), '--base', 'no-such-ref'], { cwd: repo.dir, encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /check-pack-changes: cannot read no-such-ref/);
});

test('Scenario: Level is never raised automatically', () => {
  const ctx = { tags: new Set(), sources: [], maintainers: new Set(), macPacks: new Set() };
  const meta = { name: 'X', category: 'AI assistants', description: 'X.', color: '#000000', platforms: ['windows'], author: 'NitroHub' };
  assert.match(validateMeta('x', { ...meta, verification: { level: 'tested-in-app' } }, ctx).join(), /does not match the records; the level is derived \(schema-validated\)/);
  assert.match(validateMeta('x', { ...meta, verification: { level: 'untested' } }, ctx).join(), /"untested" is not used for marketplace packs \(OI-7\)/);
  assert.match(validateMeta('x', { ...meta, verification: { level: 'gold' } }, ctx).join(), /must be schema-validated or tested-in-app/);
  assert.match(validateMeta('x', { ...meta, verification: { tested: [tested] } }, ctx).join(), /"mac" is not one of the pack's platforms/, 'tested only on a platform the pack supports');
  const site = makePackSite();
  site.meta('zoom', (m) => ({ ...m, verification: { level: 'tested-in-app' } }));
  assert.equal(run(['--validate'], site.dir).code, 1, 'a hand-set level without a record fails the build');
});

test('a maintainer-recorded test raises the level to tested-in-app, per platform', () => {
  const site = makePackSite();
  site.meta('slack', addTested);
  assert.equal(run([], site.dir).code, 0);
  const slack = site.json('catalog.json').packs.find((p) => p.id === 'slack');
  assert.deepEqual(slack.verification, { level: LEVELS.testedInApp, tested: [tested] });
});

test('tested records: structure is validated', () => {
  const ctx = { tags: new Set(), sources: [], maintainers: new Set(), macPacks: new Set() };
  const meta = { name: 'X', category: 'AI assistants', description: 'X.', color: '#000000', platforms: ['windows', 'mac'], author: 'NitroHub' };
  const e = (verification) => validateMeta('x', { ...meta, verification }, ctx).join('\n');
  assert.match(e('yes'), /meta\.verification must be an object/);
  assert.match(e({ tested: 'mac' }), /verification\.tested must be a list/);
  assert.match(e({ tested: Array(21).fill(tested) }), /at most 20/);
  assert.match(e({ tested: ['mac'] }), /tested\[0\] must be an object/);
  const bad = e({ tested: [{ platform: 'ios', date: '2026-12-32', appVersion: 'latest', by: 'me' }] });
  for (const re of [/tested\[0\]\.by is not a known field/, /tested\[0\]\.platform must be windows or mac/, /tested\[0\]\.date must be a date/, /tested\[0\]\.appVersion must be an app version/]) assert.match(bad, re);
  assert.equal(e({ tested: [{ platform: 'windows', date: '2026-12-10', appVersion: '1.8' }] }), '');
});

test('maintainer-only rules: unit level', () => {
  const m = (meta) => new Map([['p', { pack: '{}', meta }]]);
  const maintainers = new Set(['boss']);
  assert.equal(testedChanged(undefined, {}), false);
  assert.equal(testedChanged({ verification: { tested: [tested] } }, {}), true, 'removing a record is a change');
  assert.deepEqual(checkMaintainerOnly({ base: m({}), head: m({ verification: { tested: [] } }), author: 'x', maintainers }), []);
  assert.equal(checkMaintainerOnly({ base: m(addTested({})), head: m({}), author: 'x', maintainers }).length, 1);
  assert.deepEqual(checkMaintainerOnly({ base: m(addTested({})), head: new Map(), author: 'x', maintainers }), [], 'a removed pack is handled by the version rules');
  const j = { reason: 'r', approvedBy: 'boss', date: '2026-12-01' };
  assert.match(checkMaintainerOnly({ base: m({}), head: m({ minControlsJustification: j }), author: 'x', maintainers }).join(), /only a maintainer can approve a minControlsJustification/);
  assert.deepEqual(checkMaintainerOnly({ base: m({}), head: m({ minControlsJustification: j }), author: 'boss', maintainers }), []);
});

test('US-28 ratchet: a pull request may only remove baseline entries', () => {
  const base = { failures: { 'tags-min': ['a', 'b'] } };
  assert.deepEqual(checkBaselineShrinks(base, { failures: { 'tags-min': ['a'] } }), []);
  assert.deepEqual(checkBaselineShrinks(base, { failures: { 'tags-min': ['a', 'b', 'c'], 'min-controls': ['a'] } }), [
    'tools/quality-baseline.json: new entry "tags-min c"; fix the pack instead (the baseline may only shrink)',
    'tools/quality-baseline.json: new entry "min-controls a"; fix the pack instead (the baseline may only shrink)',
  ]);
  assert.deepEqual(checkBaselineShrinks(null, base), [], 'first introduction');
  const repo = makeRepo();
  repo.write('tools/quality-baseline.json', { failures: { ...repo.json('tools/quality-baseline.json').failures, 'tags-min': ['newpack'] } });
  assert.match(runCheck({ base: repo.dir, ref: 'HEAD', author: 'x' }).errors.join(), /new entry "tags-min newpack"/);
});

test('the maintainers list comes from the base branch, so a pull request cannot add its author', () => {
  const repo = makeRepo();
  repo.write('tools/maintainers.json', { maintainers: ['Ahmed-M-Hussein', 'attacker'] });
  repo.meta('slack', addTested);
  assert.match(runCheck({ base: repo.dir, ref: 'HEAD', author: 'attacker' }).errors.join(), /only a maintainer can record Tested in app/);
  // SEC-2: a base without tools/maintainers.json has no maintainers (fail closed); the pull
  // request's own copy is never used.
  repo.remove('tools/maintainers.json');
  repo.commit('drop maintainers');
  repo.write('tools/maintainers.json', { maintainers: ['first'] });
  repo.meta('zoom', addTested);
  const r = runCheck({ base: repo.dir, ref: 'HEAD', author: 'first' });
  assert.match(r.warnings.join(), /tools\/maintainers\.json is not on HEAD, so nobody counts as a maintainer/);
  assert.deepEqual(r.errors, ['zoom: only a maintainer can record Tested in app ("first" is not in tools/maintainers.json)']);
  assert.deepEqual(runCheck({ base: repo.dir, ref: 'HEAD', author: 'Ahmed-M-Hussein' }).errors.length, 1, 'not even the real maintainer, until the base has the list');
  assert.throws(() => runCheck({ base: repo.dir, ref: 'no-such-ref', author: 'x' }), /cannot read no-such-ref/);
  repo.write('packs/zoom.meta.json', '{ broken');
  assert.throws(() => runCheck({ base: repo.dir, ref: 'HEAD', author: 'x' }), /working tree packs\/zoom\.meta\.json is not valid JSON/);
});
