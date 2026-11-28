// US-32: pack compatibility check before each catalogue release (BR-32, NFR-13, R-9).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { releaseChanges, checkCompatRecord, compatMarkdown, TARGETS } from '../tools/lib/pack-compat.mjs';
import { run } from '../tools/check-pack-compat.mjs';
import { makeRepo, removeRepos } from './git-repo.mjs';
import { packWith } from './pack-site.mjs';
import { read, root } from './helpers.mjs';

after(removeRepos);

const P = (pack, meta) => ({ pack, meta });
const base = new Map([['a', P('A1', { version: '1.0.0', category: 'Gaming' })], ['b', P('B1', { category: 'Gaming' })], ['c', P('C1', {})], ['gone', P('G', {})]]);
const head = new Map([['a', P('A2', { version: '1.1.0', category: 'Gaming' })], ['b', P('B1', { category: 'Communication' })], ['c', P('C1', {})], ['new', P('N', { version: '1.0.0' })]]);
const allPass = (pack, version) => ({ pack, ...(version ? { version } : {}), mac: 'pass', windows: 'pass', ios: 'pass', android: 'pass' });
const apps = { mac: '1.8.0', windows: '1.8.0', ios: '1.8', android: '1.8.2' };
const record = (results, extra = {}) => ({ release: 'catalogue-test', date: '2026-12-01', checkedBy: 'Ahmed-M-Hussein', apps, results, ...extra });

test('releaseChanges: added and pack-file changes need an import; metadata-only and removed packs do not', () => {
  assert.deepEqual(releaseChanges(base, head), [
    { id: 'a', change: 'changed', version: '1.1.0', needsImport: true },
    { id: 'b', change: 'metadata', version: null, needsImport: false },
    { id: 'gone', change: 'removed', version: null, needsImport: false },
    { id: 'new', change: 'added', version: '1.0.0', needsImport: true },
  ]);
});

test('Scenario: Release is checked (each changed pack has a result for Mac, Windows, iOS and Android)', () => {
  const changes = releaseChanges(base, head);
  const ok = checkCompatRecord(record([allPass('a', '1.1.0'), allPass('new', '1.0.0')]), changes);
  assert.deepEqual(ok, { errors: [], held: [], pending: [], passed: ['a', 'new'] });
  // A missing pack or a missing target is not a complete check.
  const missing = checkCompatRecord(record([allPass('a', '1.1.0')]), changes);
  assert.deepEqual(missing.errors, ['new: added pack has no import result (add it to record.results)']);
  const noIos = { ...allPass('new', '1.0.0') };
  delete noIos.ios;
  assert.match(checkCompatRecord(record([allPass('a', '1.1.0'), noIos]), changes).errors.join(), /new: ios result must be pass, fail or pending/);
  assert.deepEqual(Object.keys(TARGETS), ['mac', 'windows', 'ios', 'android']);
});

test('Scenario: Import failure blocks the release (one pack fails in the Windows agent)', () => {
  const changes = releaseChanges(base, head);
  const r = checkCompatRecord(record([allPass('a', '1.1.0'), { ...allPass('new', '1.0.0'), windows: 'fail', note: 'Import error: unknown field.' }]), changes);
  assert.deepEqual(r.held, ['new: failed to import in the Windows agent']);
  assert.deepEqual(r.passed, ['a']);
  assert.deepEqual(r.errors, []);
});

test('pending results hold the release; a fully pending record needs no date, login or app versions yet', () => {
  const changes = releaseChanges(base, head);
  const pend = (p, v) => ({ pack: p, version: v, mac: 'pending', windows: 'pending', ios: 'pending', android: 'pending' });
  const r = checkCompatRecord({ release: 'x', results: [pend('a', '1.1.0'), pend('new', '1.0.0')] }, changes);
  assert.deepEqual(r.errors, []);
  assert.equal(r.pending.length, 8);
  assert.equal(r.pending[0], 'a: Mac agent not checked yet');
});

test('record validation: who, when, app versions, versions, unknown or stale entries', () => {
  const changes = releaseChanges(base, head);
  const bad = checkCompatRecord({
    release: '', extra: 1, date: '2026-13-01', checkedBy: 'not a login', apps: { mac: 'latest', web: '1.0' },
    results: [allPass('a', '1.0.0'), allPass('a', '1.1.0'), allPass('c'), allPass('gone'), { ...allPass('new', '1.0.0'), note: '<b>x</b>', colour: 1 }, 'x', { pack: 'Bad Id' }, { ...allPass('new', 'v1') }],
  }, changes);
  const text = bad.errors.join('\n');
  for (const re of [/record\.extra is not a known field/, /record\.release must name/, /a: record is for version 1\.0\.0, the release has 1\.1\.0/, /record\.results\[1\] repeats a/,
    /c: not added or changed in this release/, /gone: not added or changed in this release/, /record\.results\[4\]\.note must not contain markup/, /record\.results\[4\]\.colour is not a known field/,
    /record\.results\[5\] must be an object/, /record\.results\[6\]\.pack must be a pack id/, /record\.results\[7\]\.version must be a semantic version/, /record\.date must be the check date/,
    /record\.checkedBy must be the GitHub login/, /record\.apps\.mac must be the Mac agent version/, /record\.apps\.ios must be the iOS app version/, /record\.apps\.web is not a known app/]) assert.match(text, re);
  assert.deepEqual(checkCompatRecord(null, changes).errors, ['the compatibility record must be a JSON object']);
  assert.deepEqual(checkCompatRecord({ release: 'x', results: {} }, changes).errors, ['record.results must be a list']);
  assert.match(checkCompatRecord(record([allPass('a', '1.1.0'), allPass('new', '1.0.0')], { apps: [] }), changes).errors.join(), /record\.apps must list/);
  // A metadata-only pack may be listed as a sample.
  assert.deepEqual(checkCompatRecord(record([allPass('a', '1.1.0'), allPass('new', '1.0.0'), allPass('b')]), changes).errors, []);
});

test('compatMarkdown: a table for the catalogue release note', () => {
  const changes = releaseChanges(base, head);
  const md = compatMarkdown(record([allPass('a', '1.1.0'), { ...allPass('new', '1.0.0'), windows: 'fail' }, 'x']), changes);
  assert.match(md, /^\| Pack \| Version \| Change \| Mac agent 1\.8\.0 \| Windows agent 1\.8\.0 \| iOS app 1\.8 \| Android app 1\.8\.2 \|$/m);
  assert.match(md, /^\| new \| 1\.0\.0 \| added \| pass \| fail \| pass \| pass \|$/m);
  assert.match(md, /Checked by Ahmed-M-Hussein on 2026-12-01\./);
  assert.match(compatMarkdown({}, []), /Not checked yet\./);
  assert.match(compatMarkdown({ checkedBy: 'x', results: [{ pack: 'zz' }] }, []), /^\| zz \|  \|  \|  \|  \|  \|  \|$/m);
});

// ---------------------------------------------------------------- CLI (real git history)

function releaseRepo() {
  const r = makeRepo(['slack', 'zoom']);
  r.write('packs/qanew.nitrohub-pack.json', packWith(8, 'QA New'));
  r.write('packs/qanew.meta.json', { name: 'QA New', category: 'Development', platforms: ['mac'], version: '1.0.0' });
  r.meta('zoom', (m) => ({ ...m, tags: ['meetings', 'chat'] }));
  return r;
}

test('CLI: a complete record passes and prints the release-note table', () => {
  const r = releaseRepo();
  r.write('compat.json', record([allPass('qanew', '1.0.0')]));
  const out = run(['--base', 'HEAD', '--record', 'compat.json', '--markdown'], r.dir);
  assert.equal(out.code, 0, out.err.join('\n'));
  const text = out.out.join('\n');
  assert.match(text, /Packs to import since HEAD: qanew \(added\)\./);
  assert.match(text, /1 pack changed metadata only/);
  assert.match(text, /\| qanew \| 1\.0\.0 \| added \| pass \| pass \| pass \| pass \|/);
  assert.match(text, /Compatibility check passed for catalogue-test: 1 pack imported in all four apps\./);
});

test('CLI: a failed import or a pending result holds the release (exit 1)', () => {
  const r = releaseRepo();
  r.write('compat.json', record([{ ...allPass('qanew', '1.0.0'), windows: 'fail' }]));
  const failed = run(['--base', 'HEAD', '--record', 'compat.json'], r.dir);
  assert.equal(failed.code, 1);
  assert.match(failed.err.join(), /Release held \(a pack failed to import; revert or fix it before release\):\n- qanew: failed to import in the Windows agent/);
  r.write('compat.json', { release: 'x', results: [{ ...allPass('qanew', '1.0.0'), ios: 'pending', android: 'pending', mac: 'pending', windows: 'pending' }] });
  const pending = run(['--base', 'HEAD', '--record', 'compat.json'], r.dir);
  assert.equal(pending.code, 1);
  assert.match(pending.err.join(), /Release held \(the compatibility record is not complete\)/);
  assert.match(pending.err.join(), /qanew: iOS app not checked yet/);
});

test('CLI: usage, a missing or non-file record, a bad ref and invalid JSON', () => {
  const r = releaseRepo();
  assert.equal(run([], r.dir).code, 2);
  assert.equal(run(['--base', 'HEAD', '--record'], r.dir).code, 2);
  assert.equal(run(['--base', '--record', 'x.json'], r.dir).code, 2);
  assert.match(run(['--base', 'HEAD', '--record', 'nope.json'], r.dir).err.join(), /nope\.json does not exist/);
  assert.match(run(['--base', 'HEAD', '--record', 'packs'], r.dir).err.join(), /packs is a folder/);
  r.write('compat.json', '{');
  assert.match(run(['--base', 'HEAD', '--record', 'compat.json'], r.dir).err.join(), /Release held: .*JSON/);
  r.write('compat.json', record([]));
  assert.match(run(['--base', 'no-such-ref', '--record', 'compat.json'], r.dir).err.join(), /Release held: cannot read no-such-ref/);
  // Nothing changed since the base: an empty record passes.
  r.commit('release');
  const none = run(['--base', 'HEAD', '--record', 'compat.json'], r.dir);
  assert.equal(none.code, 0, none.err.join());
  assert.match(none.out.join(), /Packs to import since HEAD: none\./);
});

test('the checklist documents the four apps, the record template and the hold rule', () => {
  const doc = read('docs/pack-release-checklist.md');
  for (const label of Object.values(TARGETS)) assert.ok(doc.includes(label), label);
  assert.match(doc, /node tools\/check-pack-compat\.mjs --base/);
  assert.match(doc, /held/i);
  const template = JSON.parse(doc.match(/```json\n([\s\S]*?)\n```/)[1].replace('<pack id>', 'qa'));
  const changes = [{ id: 'qa', change: 'added', version: '1.0.0', needsImport: true }];
  const r = checkCompatRecord(template, changes);
  assert.deepEqual(r.errors, [], 'the template is a valid, not yet checked record');
  assert.equal(r.pending.length, 4, 'every result starts as pending, which holds the release');
});


test('CLI entry point: prints results and sets the exit code (child process)', () => {
  const r = releaseRepo();
  r.write('compat.json', record([allPass('qanew', '1.0.0')]));
  const script = join(root, 'tools', 'check-pack-compat.mjs');
  const ok = spawnSync(process.execPath, [script, '--base', 'HEAD', '--record', 'compat.json'], { cwd: r.dir, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Compatibility check passed/);
  const usage = spawnSync(process.execPath, [script], { cwd: r.dir, encoding: 'utf8' });
  assert.equal(usage.status, 2);
  assert.match(usage.stderr, /Usage: node tools\/check-pack-compat\.mjs/);
});

test('the Sprint 3 record lists every pack added since v0.2.0 (sprint/2 tip) with a result for all four apps', () => {
  const rec = JSON.parse(readFileSync(join(root, 'docs', '06-release', 'pack-compat-sprint-3.json'), 'utf8'));
  const added = ['affinityphoto', 'aftereffects', 'finalcutpro', 'imovie', 'lightroomclassic'];
  assert.deepEqual(rec.results.map((r) => r.pack).sort(), added);
  for (const r of rec.results) for (const t of Object.keys(TARGETS)) assert.ok(['pass', 'fail', 'pending'].includes(r[t]), `${r.pack} ${t}`);
  // Checked against the five additions: the record is well-formed; pending results hold the release.
  const changes = added.map((id) => ({ id, change: 'added', version: '1.0.0', needsImport: true }));
  const result = checkCompatRecord(rec, changes);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.held, []);
});

test('the Sprint 4 record lists every pack added since the Sprint 3 catalogue (bf3a49b), all pending', () => {
  const rec = JSON.parse(readFileSync(join(root, 'docs', '06-release', 'pack-compat-sprint-4.json'), 'utf8'));
  const added = ['gimp', 'keynote', 'logicpro', 'pixelmatorpro', 'safari', 'xcode'];
  assert.equal(rec.base, 'bf3a49b');
  assert.deepEqual(rec.results.map((r) => r.pack).sort(), added);
  for (const r of rec.results) for (const t of Object.keys(TARGETS)) assert.equal(r[t], 'pending', `${r.pack} ${t}`);
  const changes = added.map((id) => ({ id, change: 'added', version: '1.0.0', needsImport: true }));
  assert.deepEqual(checkCompatRecord(rec, changes).errors, []);
  // Against git: the six additions need an import, the US-31 backfill is metadata only, and the
  // release is held only because results are pending (no pack is missing from the record).
  const r = run(['--base', 'bf3a49b', '--record', 'docs/06-release/pack-compat-sprint-4.json'], root);
  assert.equal(r.code, 1);
  assert.match(r.out.join('\n'), /Packs to import since bf3a49b: gimp \(added\), keynote \(added\), logicpro \(added\), pixelmatorpro \(added\), safari \(added\), xcode \(added\)\./);
  assert.match(r.out.join('\n'), /50 packs changed metadata only/);
  const problems = r.err.join('\n').split('\n').filter((l) => l.startsWith('- '));
  assert.equal(problems.length, 24);
  assert.ok(problems.every((l) => /not checked yet$/.test(l)), problems.join('\n'));
});
