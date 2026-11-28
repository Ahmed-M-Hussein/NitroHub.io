// Sprint 3 fix loop 1: QA defects DEF-1 and DEF-2 and security findings SEC-10 to SEC-13.
// The browser part of DEF-3 is in tests/e2e/key-labels.test.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { sourceUrlError, isFutureDate, validateMeta } from '../tools/lib/pack-meta.mjs';
import { validateExclusions, validateChangelog } from '../tools/lib/pack-changes.mjs';
import { run as buildCatalog, loadVocabulary } from '../tools/build-catalog.mjs';
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, mkdirSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run as iconCoverage, coverage } from '../tools/icon-coverage.mjs';
import { read } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';

after(removePackSites);

const json = (f) => JSON.parse(read(f));

// ---------------------------------------------------------------- DEF-2

const CHAPTERS = {
  finalcutpro: 'https://support.apple.com/guide/final-cut-pro/keyboard-shortcuts-ver90ba5929/mac',
  imovie: 'https://support.apple.com/guide/imovie/keyboard-shortcuts-movd9d8f91e8/mac',
  affinityphoto: 'https://affinity.help/photo2/en-US.lproj/pages/Workspace/shortcuts.html',
};

test('DEF-2: Final Cut Pro, iMovie and Affinity Photo cite the keyboard-shortcut chapter, and the allowlist accepts it', () => {
  const allowed = json('packs/source-domains.json').allowed;
  const catalog = json('catalog.json').packs;
  for (const [id, url] of Object.entries(CHAPTERS)) {
    const meta = json(`packs/${id}.meta.json`);
    assert.deepEqual(meta.sources, [url], id);
    assert.equal(sourceUrlError(url, allowed), null, url);
    assert.deepEqual(catalog.find((p) => p.id === id).sources, [url], `${id} in catalog.json`);
    // Not yet on main: the first published version stays 1.0.0 (see the sprint 3 report, fix loop 1).
    assert.equal(meta.version, '1.0.0', id);
  }
  assert.doesNotMatch(read('docs/control-pack-review.md'), /guide\/(final-cut-pro|imovie)\/welcome|photo2\/en-US\.lproj\/index\.html/);
});

// ---------------------------------------------------------------- DEF-1

const NOW = new Date('2026-11-29T12:00:00Z');
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test('DEF-1: isFutureDate allows today and one day ahead (time zones), rejects two days ahead', () => {
  assert.equal(isFutureDate('2026-11-28', NOW), false);
  assert.equal(isFutureDate('2026-11-29', NOW), false);
  assert.equal(isFutureDate('2026-11-30', NOW), false, 'one-day tolerance');
  assert.equal(isFutureDate('2026-12-01', NOW), true);
  assert.equal(isFutureDate('2099-01-01', NOW), true);
  // Late in the UTC day the tolerance still covers time zones up to UTC+14.
  assert.equal(isFutureDate('2026-11-30', new Date('2026-11-29T23:59:59Z')), false);
  assert.equal(isFutureDate('2026-12-01', new Date('2026-11-29T00:00:00Z')), true);
  assert.equal(isFutureDate('2026-02-30', NOW), false, 'an invalid date is reported by isDate instead');
  assert.equal(isFutureDate(undefined, NOW), false);
});

test('DEF-1: meta added and updated dates must not be in the future', () => {
  const ctx = { ...loadVocabulary(), macPacks: new Set(), now: NOW };
  const meta = { name: 'Zoom', category: 'Communication', description: 'Meeting controls.', color: '#2D8CFF', platforms: ['windows'], author: 'NitroHub', version: '1.0.0' };
  assert.deepEqual(validateMeta('zoom', { ...meta, added: '2026-11-29', updated: '2026-11-30' }, ctx), []);
  assert.deepEqual(validateMeta('zoom', { ...meta, added: '2026-11-01', updated: '2099-01-01' }, ctx), ['zoom: meta.updated must not be in the future']);
  assert.deepEqual(validateMeta('zoom', { ...meta, added: '2099-01-01', updated: '2099-01-01' }, ctx),
    ['zoom: meta.added must not be in the future', 'zoom: meta.updated must not be in the future']);
});

test('DEF-1: an exclusion date must not be in the future', () => {
  const x = { app: 'CapCut', pack: 'capcut', story: 'US-43', date: '2099-01-01', reason: 'No official shortcut documentation.' };
  assert.deepEqual(validateExclusions([x], NOW), ['packs/changelog.json excluded[0].date must not be in the future']);
  assert.deepEqual(validateExclusions([{ ...x, date: '2026-11-30' }], NOW), []);
  assert.deepEqual(validateChangelog({ entries: [], excluded: [x] }, NOW), ['packs/changelog.json excluded[0].date must not be in the future']);
});

test('DEF-1 (CLI): build-catalog --validate rejects future dates against the real clock', () => {
  const site = makePackSite();
  site.meta('finalcutpro', (m) => ({ ...m, added: day(3), updated: day(3) }));
  const cl = site.json('packs/changelog.json');
  cl.excluded[0].date = day(3);
  site.write('packs/changelog.json', cl);
  const r = buildCatalog(['--validate', '--root', site.dir]);
  assert.equal(r.code, 1);
  const err = r.err.join(' ');
  assert.match(err, /finalcutpro: meta\.added must not be in the future/);
  assert.match(err, /finalcutpro: meta\.updated must not be in the future/);
  assert.match(err, /excluded\[0\]\.date must not be in the future/);
  site.meta('finalcutpro', (m) => ({ ...m, added: day(0), updated: day(1) }));
  cl.excluded[0].date = day(1);
  site.write('packs/changelog.json', cl);
  const ok = buildCatalog(['--validate', '--root', site.dir]);
  assert.equal(ok.code, 0, ok.err.join(' '));
});

// ---------------------------------------------------------------- SEC-10

const scratch = mkdtempSync(join(tmpdir(), 'nh-sec10-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const SECRET = join(scratch, 'outside.json');
writeFileSync(SECRET, 'RUNNER-SECRET-MARKER not json');
const OUTSIDE_DIR = join(scratch, 'outside-dir');
mkdirSync(OUTSIDE_DIR);
const KEEP = join(OUTSIDE_DIR, 'keep.txt');
writeFileSync(KEEP, 'unchanged');
const canLinkFiles = (() => { const l = join(scratch, 'probe'); try { symlinkSync(SECRET, l, 'file'); unlinkSync(l); return true; } catch { return false; } })();
const noFileLinks = canLinkFiles ? false : 'the OS does not allow creating file symbolic links for this user';
const RECORD = 'docs/control-icon-coverage.json';

/** A pack site with the coverage record copied in. */
function coverageSite() {
  const site = makePackSite();
  mkdirSync(site.path('docs'));
  writeFileSync(site.path(RECORD), read(RECORD));
  return site;
}

test('SEC-10: icon-coverage works on a clean copy (check and write)', () => {
  const site = coverageSite();
  assert.equal(iconCoverage(['--check'], site.dir).code, 0);
  rmSync(site.path(RECORD));
  const w = iconCoverage([], site.dir);
  assert.equal(w.code, 0, w.err.join(' '));
  assert.equal(readFileSync(site.path(RECORD), 'utf8'), read(RECORD), 'a missing record is written');
});

test('SEC-10: icon-coverage refuses a linked or folder record path and never writes through it', () => {
  for (const args of [[], ['--check']]) {
    const linked = coverageSite();
    rmSync(linked.path(RECORD));
    symlinkSync(OUTSIDE_DIR, linked.path(RECORD), 'junction');
    const r = iconCoverage(args, linked.dir);
    assert.equal(r.code, 1, args.join());
    assert.match(r.err.join(' '), /docs\/control-icon-coverage\.json is a symbolic link; only regular files are accepted \(SEC-9\)/);
    assert.equal(readFileSync(KEEP, 'utf8'), 'unchanged');

    const folder = coverageSite();
    rmSync(folder.path(RECORD));
    mkdirSync(folder.path(RECORD));
    const f = iconCoverage(args, folder.dir);
    assert.equal(f.code, 1);
    assert.match(f.err.join(' '), /docs\/control-icon-coverage\.json is a folder/);
  }
});

test('SEC-10: icon-coverage refuses a link or folder under packs/ before reading any pack', () => {
  const site = coverageSite();
  symlinkSync(OUTSIDE_DIR, site.path('packs/zzz.nitrohub-pack.json'), 'junction');
  const r = iconCoverage([], site.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join(' '), /packs\/zzz\.nitrohub-pack\.json is a symbolic link/);
  assert.equal(readFileSync(site.path(RECORD), 'utf8'), read(RECORD), 'the record is not rewritten');
  assert.throws(() => coverage(site.dir), /is a symbolic link/);
});

test('SEC-10: icon-coverage refuses file symbolic links for a pack or the record; the target is never read or written', { skip: noFileLinks }, () => {
  const pack = coverageSite();
  rmSync(pack.path('packs/zoom.nitrohub-pack.json'));
  symlinkSync(SECRET, pack.path('packs/zoom.nitrohub-pack.json'), 'file');
  const r = iconCoverage([], pack.dir);
  assert.equal(r.code, 1);
  assert.match(r.err.join(' '), /packs\/zoom\.nitrohub-pack\.json is a symbolic link/);
  assert.doesNotMatch(r.err.join(' '), /RUNNER-SECRET-MARKER/);

  const record = coverageSite();
  rmSync(record.path(RECORD));
  symlinkSync(SECRET, record.path(RECORD), 'file');
  assert.equal(iconCoverage([], record.dir).code, 1);
  assert.equal(readFileSync(SECRET, 'utf8'), 'RUNNER-SECRET-MARKER not json', 'the link target is not overwritten');
});
