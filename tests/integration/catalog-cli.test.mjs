// QA, Sprint 2: US-27, US-28 and US-29 acceptance scenarios run end to end through the real
// `node tools/build-catalog.mjs` command on a full copy of the site, the way the "Validate packs"
// and "Rebuild catalog" workflows run it. Expectations are computed independently of the libraries.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { makePrRepo, removePrRepos, qaShortcuts } from './pr-repo.mjs';
import { repo } from './site-copy.mjs';
import { packCount } from '../helpers.mjs';

after(removePrRepos);
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const ORIGINAL_FIELDS = ['name', 'category', 'description', 'color', 'icon', 'platforms', 'match', 'author', 'official'];
const someTags = (n) => Object.keys(JSON.parse(readFileSync(join(repo, 'packs', 'tags.json'), 'utf8')).tags).slice(0, n);

/** A new, complete pack in an existing category, written into the copy. */
function addPack(r, id, { controls = 12, description = 'Start, stop and review QA test runs from one deck.', tags = someTags(3), extra = {} } = {}) {
  r.write(`packs/${id}.nitrohub-pack.json`, { format: 'nitrohub-pack', version: 2, title: 'QA App', items: qaShortcuts(controls) });
  r.write(`packs/${id}.meta.json`, {
    name: 'QA App', category: 'Development', description, color: '#123456', icon: 'code', platforms: ['windows', 'mac'],
    match: ['QA App'], author: 'NitroHub', official: true, tags, version: '1.0.0', added: '2026-11-15', updated: '2026-11-15',
    sources: ['https://code.visualstudio.com/docs/getstarted/keybindings'], assumptions: 'Default keymap; QA App must be focused.', ...extra,
  });
}

// ---------------------------------------------------------------- US-27

test('US-27 Scenario: Pack without new fields stays valid (CLI; since the US-31 backfill a copy drops the fields)', () => {
  // US-31 (Sprint 4) backfilled every pack, so no committed meta file lacks the optional fields.
  const metas = readdirSync(join(repo, 'packs')).filter((f) => f.endsWith('.meta.json'))
    .filter((f) => JSON.parse(readFileSync(join(repo, 'packs', f), 'utf8')).version === undefined);
  assert.deepEqual(metas, []);
  const r = makePrRepo();
  r.meta('zoom', (m) => Object.fromEntries(Object.entries(m).filter(([k]) => [...ORIGINAL_FIELDS, 'tags'].includes(k))));
  const b = r.json('tools/quality-baseline.json');
  r.write('tools/quality-baseline.json', { ...b, failures: { ...b.failures, 'updated-missing': ['zoom'], 'version-missing': ['zoom'], 'added-missing': ['zoom'], 'sources-missing': ['zoom'], 'assumptions-missing': ['zoom'] } });
  const v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 0, v.all);
  assert.match(v.out, new RegExp(`Validated ${packCount()} packs\\.`));
});

test('US-27 Scenario: Pack with new fields is published to the catalogue; pack bytes and SHA-256 unchanged', () => {
  const r = makePrRepo();
  const before = r.bytes('packs/zoom.nitrohub-pack.json');
  const committed = r.json('catalog.json').packs.find((p) => p.id === 'zoom');
  const tags = someTags(3);
  r.meta('zoom', (m) => ({ ...m, tags, version: '1.2.0', added: '2026-11-01', updated: '2026-11-15', verification: { level: 'schema-validated' } }));
  // zoom's version, updated and tags failures are now fixed, so the ratchet needs their entries removed.
  r.unbaseline('zoom', 'version-missing', 'updated-missing', 'tags-min');
  const w = r.run('build-catalog.mjs');
  assert.equal(w.code, 0, w.all);
  const entry = r.json('catalog.json').packs.find((p) => p.id === 'zoom');
  assert.deepEqual(entry.tags, tags);
  assert.equal(entry.version, '1.2.0');
  assert.equal(entry.updated, '2026-11-15');
  assert.equal(entry.added, '2026-11-01');
  assert.deepEqual(entry.verification, { level: 'schema-validated' });
  assert.ok(r.bytes('packs/zoom.nitrohub-pack.json').equals(before), 'pack file bytes unchanged');
  assert.equal(entry.sha256, sha(before));
  assert.equal(entry.sha256, committed.sha256, 'SHA-256 equals the committed catalogue');
  // Every other pack entry is unchanged.
  const others = (c) => c.packs.filter((p) => p.id !== 'zoom');
  assert.deepEqual(others(r.json('catalog.json')), others(JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8'))));
  assert.equal(r.run('build-catalog.mjs', ['--check']).code, 0, 'the rebuilt catalogue is current');
});

test('US-27 Scenario: Unsafe values are rejected, naming the field and pack id (CLI, nothing written)', () => {
  const cases = [
    [{ tags: ['javascript:alert(1)'] }, /zoom: meta\.tags "javascript:alert\(1\)"/],
    [{ sources: ['http://unknown.example/x'] }, /zoom: meta\.sources "http:\/\/unknown\.example\/x" must use https/],
    [{ sources: ['https://unknown.example/x'] }, /zoom: meta\.sources .*not on the vendor source allowlist/],
    [{ sources: ['https://user:pw@support.microsoft.com/x'] }, /zoom: meta\.sources .*credentials/],
    [{ assumptions: '<img src=x onerror=alert(1)>' }, /zoom: meta\.assumptions must not contain markup/],
    [{ platformNote: 'See javascript:alert(1)' }, /zoom: meta\.platformNote must not contain URLs/],
    [{ assumptions: 'Reads C:\\Users\\me\\secrets.txt' }, /zoom: meta\.assumptions must not contain file paths/],
    [{ version: '1.2' }, /zoom: meta\.version must be a semantic version/],
    [{ updated: '2026-02-30' }, /zoom: meta\.updated must be a date/],
    [{ added: '2026-11-16', updated: '2026-11-15' }, /zoom: meta\.updated must not be before added/],
    [{ macEquivalent: 'zoom' }, /zoom: meta\.macEquivalent must name a different pack/],
    [{ unexpected: 1 }, /zoom: meta\.unexpected is not a known meta field/],
  ];
  const r = makePrRepo();
  const catalogBefore = r.read('catalog.json');
  const original = r.read('packs/zoom.meta.json');
  for (const [patch, message] of cases) {
    r.meta('zoom', (m) => ({ ...JSON.parse(original), ...patch }));
    for (const mode of [['--validate'], []]) {
      const out = r.run('build-catalog.mjs', mode);
      assert.equal(out.code, 1, `${JSON.stringify(patch)} ${mode}: ${out.all}`);
      assert.match(out.err, message);
    }
    assert.equal(r.read('catalog.json'), catalogBefore, `catalog.json not written for ${JSON.stringify(patch)}`);
  }
});

test('US-27 Scenario: Pack file is untouched by the feature (pack-schema.js still rejects the new fields in pack files)', () => {
  const require = createRequire(import.meta.url);
  const schema = require(join(repo, 'pack-schema.js'));
  const validate = (schema.default ?? schema).validate;
  const pack = JSON.parse(readFileSync(join(repo, 'packs', 'zoom.nitrohub-pack.json'), 'utf8'));
  const bytes = (p) => Buffer.byteLength(JSON.stringify(p));
  assert.ok(validate(pack, { bytes: bytes(pack), official: true }) > 0, 'the committed pack is valid');
  for (const field of ['tags', 'added', 'updated', 'verification', 'sources', 'assumptions', 'platformNote', 'macEquivalent', 'minControlsJustification']) {
    const withField = { ...pack, [field]: field === 'tags' ? ['ai'] : 'x' };
    assert.throws(() => validate(withField, { bytes: bytes(withField), official: true }), `pack files still reject "${field}"`);
  }
  // When the Sprint 1 ref is available (local clones), the schema blob is byte-identical to it.
  const blob = (ref) => spawnSync('git', ['rev-parse', `${ref}:pack-schema.js`], { cwd: repo, encoding: 'utf8' });
  const s1 = blob('218206d');
  if (s1.status === 0) assert.equal(blob('HEAD').stdout, s1.stdout, 'pack-schema.js blob equals Sprint 1');
});

// ---------------------------------------------------------------- US-28

test('US-28 Scenario: Complete pack passes (unique description, category, 3 tags, version, date, level, 12 controls)', () => {
  const r = makePrRepo();
  addPack(r, 'qaapp');
  const v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 0, v.all);
  assert.match(v.out, new RegExp(`Validated ${packCount() + 1} packs\\.`));
  assert.equal(r.run('build-catalog.mjs').code, 0);
  const entry = r.json('catalog.json').packs.find((p) => p.id === 'qaapp');
  assert.equal(entry.verification.level, 'schema-validated');
  assert.equal(entry.items, 12);
});

test('US-28 Scenario: New thin pack is rejected with "below 8 meaningful controls" (5 controls, and 12 tiles that are only 5 distinct)', () => {
  const r = makePrRepo();
  addPack(r, 'thinapp', { controls: 5 });
  let v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1, v.all);
  assert.match(v.err, /thinapp: below 8 meaningful controls/);

  // 12 tiles, but 4 repeat a label and 3 repeat a binding: 5 meaningful controls.
  const five = qaShortcuts(5);
  const items = [...five, ...five.slice(0, 4).map((t) => ({ ...t, keys: { mods: ['primary'], key: 'z' } })), ...five.slice(0, 3).map((t, i) => ({ ...t, label: `Other ${i}` }))];
  r.write('packs/thinapp.nitrohub-pack.json', { format: 'nitrohub-pack', version: 2, title: 'QA App', items });
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1, v.all);
  assert.match(v.err, /thinapp: below 8 meaningful controls \(5 of 8/);

  // An approved justification (maintainer) is accepted; one approved by anybody else is not.
  r.meta('thinapp', (m) => ({ ...m, minControlsJustification: { reason: 'The app has only five actions.', approvedBy: 'someone-else', date: '2026-11-15' } }));
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1);
  assert.match(v.err, /minControlsJustification\.approvedBy "someone-else" is not in tools\/maintainers\.json/);
  r.meta('thinapp', (m) => ({ ...m, minControlsJustification: { ...m.minControlsJustification, approvedBy: 'Ahmed-M-Hussein' } }));
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 0, v.all);
});

test('US-28 Scenario: Existing failure is tolerated only through the baseline (docker min-controls)', () => {
  const r = makePrRepo();
  assert.ok(r.json('tools/quality-baseline.json').failures['min-controls'].includes('docker'), 'docker is listed for min-controls');
  let v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 0, 'docker does not fail the build');
  // Enrich docker to 8 meaningful controls while it is still listed.
  r.pack('docker', (p) => ({ ...p, items: [...p.items, ...qaShortcuts(6, 'Docker QA')] }));
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1, v.all);
  assert.match(v.err, /docker: min-controls now passes; remove fixed entry from baseline/);
  r.unbaseline('docker', 'min-controls');
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 0, v.all);
  // Boundary: 7 meaningful controls is still a failure, so the listed entry is still valid.
  r.pack('docker', (p) => ({ ...p, items: p.items.slice(0, 7) }));
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1);
  assert.match(v.err, /docker: below 8 meaningful controls \(7 of 8/);
});

test('US-28 Scenario: Generic description rejected on a pack not in the baseline', () => {
  const r = makePrRepo();
  addPack(r, 'genericapp', { description: 'Controls and shortcuts for X. Requires NitroHub pack v2.' });
  const v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1, v.all);
  assert.match(v.err, /genericapp: generic description/);
});

test('US-28 rules beyond the scenarios: tags, version, date, duplicate, sentences, release mode', () => {
  const r = makePrRepo();
  addPack(r, 'qaone', { tags: someTags(1) });
  let v = r.run('build-catalog.mjs', ['--validate']);
  assert.match(v.err, /qaone: needs 2 or more tags/);
  addPack(r, 'qaone', { extra: { version: undefined, updated: undefined } });
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.match(v.err, /qaone: version missing/);
  assert.match(v.err, /qaone: updated date missing/);
  addPack(r, 'qaone', { description: 'One. Two. Three. Four.' });
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.match(v.err, /qaone: description must be 1 to 3 sentences \(4 sentences\)/);
  addPack(r, 'qaone');
  addPack(r, 'qatwo');
  v = r.run('build-catalog.mjs', ['--validate']);
  assert.match(v.err, /qaone: description is not unique \(same as qatwo\)/);
  r.remove('packs/qatwo.nitrohub-pack.json');
  r.remove('packs/qatwo.meta.json');
  assert.equal(r.run('build-catalog.mjs', ['--validate']).code, 0);
  const rel = r.run('build-catalog.mjs', ['--validate', '--release']);
  assert.equal(rel.code, 1);
  assert.match(rel.err, /baseline must be empty for a release/);
});

test('US-28 ratchet: the committed baseline matches today\'s failures exactly (167 entries after US-33, BR-19 thin list)', () => {
  const b = JSON.parse(readFileSync(join(repo, 'tools', 'quality-baseline.json'), 'utf8')).failures;
  const total = Object.values(b).reduce((n, ids) => n + ids.length, 0);
  assert.equal(total, 67);
  assert.equal(b['min-controls'].length, 9);
  assert.equal(b['windows-only-note'].length, 8);
  assert.equal(b['tags-min'], undefined, 'US-33 fixed every tags-min failure, so the rule left the baseline');
  assert.equal(b['description-generic'].length, 50);
  for (const rule of ['version-missing', 'updated-missing']) assert.equal(b[rule], undefined, `US-31 fixed every ${rule} failure`);
});

// ---------------------------------------------------------------- US-29

test('US-29 Scenario: Schema-validated is automatic (committed catalogue and a rebuild)', () => {
  const committed = JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8')).packs;
  assert.equal(committed.length, packCount());
  for (const p of committed) assert.deepEqual(p.verification, { level: 'schema-validated' }, p.id);
  const r = makePrRepo();
  assert.equal(r.run('build-catalog.mjs').code, 0);
  assert.equal(r.read('catalog.json'), readFileSync(join(repo, 'catalog.json'), 'utf8').replace(/\r\n/g, '\n'));
});

test('US-29 Scenario: Level is never raised automatically (no record means never tested-in-app; hand-written levels refused)', () => {
  const r = makePrRepo();
  for (const [level, message] of [['tested-in-app', /zoom: meta\.verification\.level "tested-in-app" does not match the records/], ['untested', /"untested" is not used for marketplace packs/], ['gold', /must be schema-validated or tested-in-app/]]) {
    r.meta('zoom', (m) => ({ ...m, verification: { level } }));
    const v = r.run('build-catalog.mjs', ['--validate']);
    assert.equal(v.code, 1, level);
    assert.match(v.err, message);
  }
  r.meta('zoom', (m) => ({ ...m, verification: { tested: [] } }));
  assert.equal(r.run('build-catalog.mjs').code, 0);
  assert.equal(r.json('catalog.json').packs.find((p) => p.id === 'zoom').verification.level, 'schema-validated', 'an empty record list is not a test');
  // A record for a platform the pack does not support is refused (zoom is Windows only).
  r.meta('zoom', (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] } }));
  const v = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(v.code, 1);
  assert.match(v.err, /zoom: meta\.verification\.tested\[0\]\.platform "mac" is not one of the pack's platforms/);
});
