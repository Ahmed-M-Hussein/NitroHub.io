// US-31: version, dates, sources and assumptions backfilled for the 50 packs that predate US-27
// (BR-22, BR-23, BR-17, BR-29). Version 1.0.0; added and updated come from git history (the pack
// file was first added on 2026-11-09 and last changed on 2026-11-22, the NitroHub format rename);
// sources and assumptions come from docs/control-pack-review.json and .md.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { run, buildCatalog } from '../tools/build-catalog.mjs';
import { evaluateQuality } from '../tools/lib/quality.mjs';
import { sourceUrlError, isDate } from '../tools/lib/pack-meta.mjs';
import { read, root } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(removePackSites);
const json = (f) => JSON.parse(read(f));
const ids = () => readdirSync(resolve(root, 'packs')).filter((f) => f.endsWith('.nitrohub-pack.json')).map((f) => f.replace('.nitrohub-pack.json', '')).sort();
// Packs published with an "added" change note (Sprint 3 onward) carried their metadata from the start.
const withNote = () => new Set(json('packs/changelog.json').entries.filter((e) => e.type === 'added').map((e) => e.pack));
const backfilled = () => ids().filter((id) => !withNote().has(id));
const review = new Map(json('docs/control-pack-review.json').map((r) => [r.id, r]));
const allowlist = json('packs/source-domains.json').allowed;

test('US-31: exactly the 50 original packs are backfilled', () => {
  assert.equal(backfilled().length, 50);
});

test('US-31 Scenario: All 50 packs have the metadata (no pack fails for missing version, date, source or assumptions)', () => {
  for (const id of ids()) {
    const m = json(`packs/${id}.meta.json`);
    assert.match(m.version ?? '', /^\d+\.\d+\.\d+$/, `${id} version`);
    assert.ok(isDate(m.added) && isDate(m.updated) && m.added <= m.updated, `${id} dates`);
    assert.ok(Array.isArray(m.sources) && m.sources.length >= 1, `${id} sources`);
    for (const s of m.sources) assert.equal(sourceUrlError(s, allowlist), null, `${id} ${s}`);
    assert.ok(typeof m.assumptions === 'string' && m.assumptions.length > 20, `${id} assumptions`);
  }
  // The gate has no version-missing or updated-missing failure, and the baseline no such entries.
  const { records } = buildCatalog(root);
  const failures = evaluateQuality(records, json('tools/quality-config.json'));
  assert.deepEqual(failures.filter((f) => ['version-missing', 'updated-missing'].includes(f.rule)), []);
  const baseline = json('tools/quality-baseline.json').failures;
  assert.equal(baseline['version-missing'], undefined);
  assert.equal(baseline['updated-missing'], undefined);
  // catalog.json publishes the fields.
  const catalog = new Map(json('catalog.json').packs.map((p) => [p.id, p]));
  for (const id of backfilled()) {
    const p = catalog.get(id);
    assert.equal(p.version, '1.0.0', id);
    assert.ok(p.sources.length && p.assumptions, id);
    assert.deepEqual(p.verification, { level: 'schema-validated' }, `${id}: the level is derived (US-29)`);
  }
});

test('US-31: version 1.0.0, dates from git history, the reviewed source and the review notes', () => {
  for (const id of backfilled()) {
    const m = json(`packs/${id}.meta.json`);
    const r = review.get(id);
    assert.ok(r, `${id} has a review row`);
    assert.equal(m.version, '1.0.0', id);
    assert.equal(m.added, '2026-11-09', `${id}: first added in c5e54a3`);
    assert.equal(m.updated, '2026-11-22', `${id}: last pack file change in 3cfc573`);
    assert.deepEqual(m.sources, [r.source], id);
    assert.ok(m.assumptions.startsWith(r.notes.trim()), `${id}: assumptions start with the review notes`);
    assert.match(m.assumptions, /app version was not recorded/, `${id}: the unknown app version is stated`);
    assert.equal(m.verification, undefined, `${id}: no Tested in app record`);
  }
});

test('US-31 Scenario: Review condition carried over (a review note that needs the app focused is in the assumptions)', () => {
  const focus = backfilled().filter((id) => /focus/i.test(review.get(id).notes));
  assert.ok(focus.length >= 10, `${focus.length} packs need focus`);
  for (const id of focus) assert.match(json(`packs/${id}.meta.json`).assumptions, /focus/i, id);
  assert.match(json('packs/chrome.meta.json').assumptions, /focused application required/);
});

test('US-31: removing the version again fails the gate (version-missing is no longer tolerated)', () => {
  const site = makePackSite();
  site.meta('chrome', ({ version, updated, ...m }) => m);
  const r = run(['--validate'], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join('\n'), /chrome: version missing \[version-missing\]/);
  assert.match(r.err.join('\n'), /chrome: updated date missing \[updated-missing\]/);
});
