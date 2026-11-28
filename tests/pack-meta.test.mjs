// US-27: optional pack metadata fields in the meta file and catalogue.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import {
  validateMeta, catalogFields, verificationLevel, isDate, compareSemver, plainTextError, sourceUrlError,
  BASE_FIELDS, OPTIONAL_FIELDS, LEVELS,
} from '../tools/lib/pack-meta.mjs';
import { run, loadVocabulary } from '../tools/build-catalog.mjs';
import { read, packCount } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(removePackSites);
const require = createRequire(import.meta.url);
const vocab = loadVocabulary();
const ctx = { ...vocab, macPacks: new Set(['chrome', 'slack']) };
const base = () => ({ name: 'Zoom', category: 'Communication', description: 'Meeting controls.', color: '#2D8CFF', icon: 'gamepad', platforms: ['windows', 'mac'], match: ['Zoom'], author: 'NitroHub', official: true });
const errorsFor = (patch) => validateMeta('zoom', { ...base(), ...patch }, ctx);
const full = () => ({
  tags: ['meetings', 'chat', 'voice-chat'], version: '1.2.0', added: '2026-11-01', updated: '2026-11-15',
  sources: ['https://support.zoom.com/hc/en/article?id=zm_kb'], assumptions: 'Zoom desktop app, default keymap, meeting window focused.',
  verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] },
});

test('Scenario: Pack without new fields stays valid', () => {
  assert.deepEqual(validateMeta('zoom', base(), ctx), []);
  const site = makePackSite();
  // Since US-31 (Sprint 4) every committed pack has the optional fields, so a copy drops them again.
  // The meta files stay valid: the only failures are the quality-gate rules for a missing version,
  // dates, sources and assumptions (DEF-1), which the baseline no longer tolerates.
  for (const f of ['zoom', 'docker', 'excel']) site.meta(f, (m) => Object.fromEntries(Object.entries(m).filter(([k]) => [...BASE_FIELDS, 'tags'].includes(k))));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  const errors = r.err.join('\n');
  assert.doesNotMatch(errors, /meta\./, 'no meta field error');
  for (const f of ['zoom', 'docker', 'excel']) assert.match(errors, new RegExp(`${f}: version missing \\[version-missing\\]`));
  // With those gate entries tolerated again (as before US-31), the copy validates.
  const b = site.json('tools/quality-baseline.json');
  site.write('tools/quality-baseline.json', { ...b, failures: { ...b.failures, ...Object.fromEntries(['updated-missing', 'version-missing', 'added-missing', 'sources-missing', 'assumptions-missing'].map((rule) => [rule, ['docker', 'excel', 'zoom']])) } });
  const ok = run(['--validate'], site.dir);
  assert.equal(ok.code, 0, ok.err.join('\n'));
  assert.match(ok.out.join('\n'), new RegExp(`Validated ${packCount()} packs`));
});

test('Scenario: Pack with new fields is published to the catalogue (pack bytes and SHA-256 unchanged)', () => {
  const site = makePackSite();
  const before = site.read('packs/zoom.nitrohub-pack.json');
  run([], site.dir);
  const oldEntry = site.json('catalog.json').packs.find((p) => p.id === 'zoom');
  site.meta('zoom', (m) => ({ ...m, tags: ['meetings', 'chat', 'voice-chat'], version: '1.2.0', updated: '2026-11-15', verification: { level: 'schema-validated' } }));
  site.unbaseline('zoom', 'tags-min', 'version-missing', 'updated-missing'); // fixed failures leave the baseline (US-28)
  const r = run([], site.dir);
  assert.equal(r.code, 0, r.err.join('\n'));
  const entry = site.json('catalog.json').packs.find((p) => p.id === 'zoom');
  assert.deepEqual(entry.tags, ['meetings', 'chat', 'voice-chat']);
  assert.equal(entry.version, '1.2.0');
  assert.equal(entry.updated, '2026-11-15');
  assert.deepEqual(entry.verification, { level: 'schema-validated' });
  assert.equal(site.read('packs/zoom.nitrohub-pack.json'), before, 'pack file bytes unchanged');
  assert.equal(entry.sha256, oldEntry.sha256, 'SHA-256 unchanged');
  assert.equal(entry.sha256, createHash('sha256').update(before).digest('hex'));
  assert.equal(run(['--check'], site.dir).code, 0, 'catalog.json is current after the rebuild');
});

test('Scenario: Unsafe values are rejected, naming the field and pack id', () => {
  assert.match(errorsFor({ tags: ['javascript:alert(1)', 'chat'] }).join('\n'), /^zoom: meta\.tags "javascript:alert\(1\)" is not a tag slug/m);
  assert.match(errorsFor({ sources: ['http://unknown.example/x'] }).join('\n'), /^zoom: meta\.sources "http:\/\/unknown\.example\/x" must use https/m);
  assert.match(errorsFor({ sources: ['https://unknown.example/x'] }).join('\n'), /^zoom: meta\.sources .*not on the vendor source allowlist/m);
  const site = makePackSite();
  site.meta('zoom', (m) => ({ ...m, tags: ['javascript:alert(1)'] }));
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /zoom: meta\.tags/);
});

test('Scenario: Pack file is untouched by the feature (pack-schema.js field list unchanged)', () => {
  const lf = read('pack-schema.js');
  assert.equal(createHash('sha256').update(lf).digest('hex'), '7571288cb34ab79e8eb6d4a0c4c3a0aba5ab63f7cefa470382a097f2bef8d319', 'pack-schema.js is byte-identical to Sprint 1');
  const schema = require('../pack-schema.js');
  const pack = { format: 'nitrohub-pack', version: 2, title: 'X', items: [] };
  assert.equal(schema.validate(pack), 0);
  for (const field of ['tags', 'updated', 'verification', 'sources']) assert.throws(() => schema.validate({ ...pack, [field]: 'x' }), /Unknown or invalid fields/, `pack files still reject ${field}`);
});

test('a complete meta file with every optional field is valid and published', () => {
  const m = { ...base(), ...full(), platformNote: 'Works with the Zoom Workplace desktop app.', macEquivalent: 'slack', minControlsJustification: { reason: 'Few useful actions.', approvedBy: 'Ahmed-M-Hussein', date: '2026-11-15' } };
  assert.deepEqual(validateMeta('zoom', m, ctx), []);
  const out = catalogFields(m);
  assert.deepEqual(Object.keys(out), OPTIONAL_FIELDS);
  assert.deepEqual(out.verification, { level: LEVELS.testedInApp, tested: m.verification.tested });
});

test('unknown meta fields are rejected', () => {
  assert.deepEqual(errorsFor({ script: 'x' }), ['zoom: meta.script is not a known meta field']);
  assert.deepEqual(errorsFor({ verification: { level: 'schema-validated', by: 'x' } }), ['zoom: meta.verification.by is not a known field']);
});

test('original field rules still apply', () => {
  const e = validateMeta('x', { name: '', category: 'Nope', description: 5, color: 'red', platforms: ['linux'], author: '' }, ctx).join('\n');
  for (const f of ['category', 'name', 'description', 'color', 'platforms', 'author']) assert.match(e, new RegExp(`meta\\.${f} `));
  assert.deepEqual(validateMeta('x', [], ctx), ['x: meta file must be a JSON object']);
});

test('tags: slug, vocabulary, duplicates and limit', () => {
  assert.match(errorsFor({ tags: 'chat' }).join(), /must be a list/);
  assert.match(errorsFor({ tags: ['not-a-known-tag'] }).join(), /not in packs\/tags\.json/);
  assert.match(errorsFor({ tags: ['chat', 'chat'] }).join(), /must not repeat/);
  assert.match(errorsFor({ tags: Array(9).fill('chat') }).join(), /at most 8/);
  assert.match(errorsFor({ tags: [7] }).join(), /is not a tag slug/);
});

test('version and dates', () => {
  for (const v of ['1.2', 'v1.0.0', '01.0.0', '1.0.0-beta', 1]) assert.match(errorsFor({ version: v }).join(), /semantic version/, String(v));
  assert.match(errorsFor({ updated: '2026-02-30' }).join(), /meta\.updated must be a date/);
  assert.match(errorsFor({ added: '2026-11-16', updated: '2026-11-15' }).join(), /must not be before added/);
  assert.equal(isDate('2024-02-29'), true);
  assert.equal(isDate('2026-13-01'), false);
  assert.equal(isDate(20261201), false);
  assert.equal(compareSemver('1.10.0', '1.9.9'), 1);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
  assert.equal(compareSemver('0.9.0', '1.0.0'), -1);
});

test('sources: https, allowlisted host or host plus path prefix, no credentials or ports', () => {
  const list = ['support.zoom.com', 'github.com/obsproject/'];
  assert.equal(sourceUrlError('https://support.zoom.com/a', list), null);
  assert.equal(sourceUrlError('https://github.com/obsproject/obs-websocket', list), null);
  assert.match(sourceUrlError('https://github.com/attacker/x', list), /allowlist/);
  assert.match(sourceUrlError('https://evil.support.zoom.com.example/a', list), /allowlist/);
  assert.match(sourceUrlError('https://user:pw@support.zoom.com/', list), /credentials/);
  assert.match(sourceUrlError('https://support.zoom.com:8443/', list), /port/);
  assert.match(sourceUrlError('javascript:alert(1)', list), /https/);
  assert.match(sourceUrlError('not a url', list), /not a valid URL/);
  assert.match(sourceUrlError(5, list), /URL string/);
  assert.match(errorsFor({ sources: [] }).join(), /non-empty list/);
  assert.match(errorsFor({ sources: Array(11).fill('https://support.zoom.com/') }).join(), /at most 10/);
});

test('free text cannot carry markup, URLs, paths or control characters', () => {
  assert.equal(plainTextError('Needs the meeting window focused. Mac/Windows default keymap.', 100), null);
  for (const [value, msg] of [['', /non-empty/], ['x'.repeat(11), /at most 10/], ['a\u0007b', /control/], ['<script>', /markup/], ['see https://x.io', /URLs/], ['javascript:alert(1)', /URLs/], ['www.example.com', /URLs/], ['C:\\Program Files', /paths/], ['open ~/Library', /paths/], ['run /usr/bin/x', /paths/]]) {
    assert.match(plainTextError(value, value.startsWith('xxxxx') ? 10 : 100), msg, JSON.stringify(value));
  }
  assert.match(errorsFor({ assumptions: '<b>x</b>' }).join(), /meta\.assumptions must not contain markup/);
  assert.match(errorsFor({ platformNote: 'see http://x' }).join(), /meta\.platformNote must not contain URLs/);
});

test('macEquivalent must name another published Mac pack', () => {
  assert.deepEqual(errorsFor({ macEquivalent: 'chrome' }), []);
  assert.match(errorsFor({ macEquivalent: 'Bad Id' }).join(), /must be a pack id/);
  assert.match(errorsFor({ macEquivalent: 'zoom' }).join(), /different pack/);
  assert.match(errorsFor({ macEquivalent: 'finder' }).join(), /not a published pack with Mac support/);
});

test('minControlsJustification needs a reason, a maintainer approval and a date', () => {
  assert.match(errorsFor({ minControlsJustification: 'because' }).join(), /must be an object/);
  const e = errorsFor({ minControlsJustification: { reason: '', approvedBy: 'someone-else', date: 'today', extra: 1 } }).join('\n');
  assert.match(e, /minControlsJustification\.extra is not a known field/);
  assert.match(e, /minControlsJustification\.reason must be non-empty/);
  assert.match(e, /"someone-else" is not in tools\/maintainers\.json/);
  assert.match(e, /minControlsJustification\.date must be a date/);
  assert.match(errorsFor({ minControlsJustification: { reason: 'x', approvedBy: 'bad login!', date: '2026-11-15' } }).join(), /must be a GitHub login/);
});

test('meta files that do not parse, or have no pack file, fail validation', () => {
  const site = makePackSite();
  site.write('packs/orphan.meta.json', base());
  site.write('packs/zoom.meta.json', '{ not json');
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /orphan: meta file has no matching pack file/);
  assert.match(r.err.join('\n'), /zoom: meta file is not valid JSON/);
});

test('pack files are still validated by pack-schema.js; --check reports a stale catalogue', () => {
  const site = makePackSite();
  site.pack('zoom', (p) => ({ ...p, tags: ['x'] }));
  site.write('packs/Bad_Id.nitrohub-pack.json', '{}');
  site.remove('packs/docker.meta.json');
  const r = run(['--validate'], site.dir);
  assert.match(r.err.join('\n'), /zoom: Unknown or invalid fields/);
  assert.match(r.err.join('\n'), /Bad_Id: id must match/);
  assert.match(r.err.join('\n'), /docker: missing packs\/<id>\.meta\.json/);
  const ok = makePackSite();
  ok.write('catalog.json', '{}\n');
  assert.equal(run(['--check'], ok.dir).code, 1);
  assert.match(run(['--check'], ok.dir).err.join(), /out of date/);
  const broken = makePackSite();
  broken.remove('packs/tags.json');
  assert.match(run(['--validate'], broken.dir).err.join(), /Catalog invalid/);
});

test('every published pack gets a verification level derived from its records', () => {
  assert.equal(verificationLevel(base()), LEVELS.schemaValidated);
  assert.equal(verificationLevel({ verification: { tested: [] } }), LEVELS.schemaValidated);
  assert.equal(verificationLevel({ verification: { tested: [{}] } }), LEVELS.testedInApp);
  const catalog = JSON.parse(read('catalog.json'));
  for (const p of catalog.packs) assert.ok([LEVELS.schemaValidated, LEVELS.testedInApp].includes(p.verification?.level), `${p.id} has a level`);
});
