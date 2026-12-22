// Sprint 3 fix loop 1: QA defects DEF-1 and DEF-2 and security findings SEC-10 to SEC-13.
// The browser part of DEF-3 is in tests/e2e/key-labels.test.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, mkdirSync, rmSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceUrlError, isFutureDate, validateMeta, quote, plain, keyPath, oneLine } from '../tools/lib/pack-meta.mjs';
import { validateExclusions, validateChangelog, checkChangelogAppendOnly, checkPackChanges, checkMaintainerOnly } from '../tools/lib/pack-changes.mjs';
import { checkCompatRecord, compatMarkdown } from '../tools/lib/pack-compat.mjs';
import { applyBaseline } from '../tools/lib/quality.mjs';
import { run as buildCatalog, loadVocabulary } from '../tools/build-catalog.mjs';
import { run as iconCoverage, coverage } from '../tools/icon-coverage.mjs';
import { run as compatRun } from '../tools/check-pack-compat.mjs';
import { packsAt, showAt, refError } from '../tools/check-pack-changes.mjs';
import { read, root } from './helpers.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';
import { makeRepo, removeRepos } from './git-repo.mjs';

after(() => { removePackSites(); removeRepos(); });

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

// ---------------------------------------------------------------- SEC-11

const CAPCUT = { app: 'CapCut', pack: 'capcut', story: 'US-43', date: '2026-11-29', reason: 'No official shortcut documentation.' };
const OTHER = { app: 'Other App', pack: 'otherapp', story: 'US-46', date: '2026-11-29', reason: 'Not available on Mac.' };
const cl = (excluded) => ({ entries: [], excluded });

test('SEC-11: the excluded list is append-only: an entry cannot be edited or removed', () => {
  assert.deepEqual(checkChangelogAppendOnly(cl([CAPCUT]), cl([CAPCUT, OTHER])), [], 'appending is allowed');
  assert.deepEqual(checkChangelogAppendOnly(cl([CAPCUT, OTHER]), cl([OTHER, CAPCUT])), [], 'reordering is allowed');
  const edited = checkChangelogAppendOnly(cl([CAPCUT]), cl([{ ...CAPCUT, reason: 'Changed later.' }]));
  assert.deepEqual(edited, ['packs/changelog.json: excluded entry for "capcut" was changed or removed; the excluded list is append-only (an entry may only be removed by the pull request that publishes that pack)']);
  assert.equal(checkChangelogAppendOnly(cl([CAPCUT]), cl([])).length, 1, 'removal is rejected');
  assert.equal(checkChangelogAppendOnly(cl([CAPCUT]), { entries: [] }).length, 1, 'dropping the whole list is rejected');
  assert.equal(checkChangelogAppendOnly(cl([CAPCUT]), cl([{ ...CAPCUT, date: '2026-11-01' }])).length, 1, 'a changed date is rejected');
});

test('SEC-11: an exclusion may only disappear in the pull request that publishes that pack, and never be edited', () => {
  const published = new Set(['capcut']);
  assert.deepEqual(checkChangelogAppendOnly(cl([CAPCUT]), cl([]), published), []);
  assert.equal(checkChangelogAppendOnly(cl([CAPCUT]), cl([{ ...CAPCUT, reason: 'Edited.' }]), published).length, 1, 'still excluded and edited');
  assert.equal(checkChangelogAppendOnly(cl([CAPCUT, OTHER]), cl([]), published).length, 1, 'only the published pack may go');
  // checkPackChanges works out which packs this change publishes.
  const pack = (text) => ({ pack: text, meta: { version: '1.0.0', added: '2026-11-29' } });
  const note = { pack: 'capcut', version: '1.0.0', date: '2026-11-29', type: 'added', note: 'Added CapCut.' };
  const input = (head) => ({ base: new Map(), head, author: '', maintainers: new Set(), baseChangelog: cl([CAPCUT]), headChangelog: { entries: [note], excluded: [] } });
  assert.deepEqual(checkPackChanges(input(new Map([['capcut', pack('{}')]]))), []);
  assert.match(checkPackChanges(input(new Map())).join('\n'), /excluded entry for "capcut" was changed or removed/);
});

// ---------------------------------------------------------------- SEC-12

const EVIL = '\n::error file=index.html::forged';
const noNewLogLine = (messages, what) => {
  for (const m of [].concat(messages)) {
    assert.doesNotMatch(m, /[\n\r\u2028\u2029]/, `${what}: ${JSON.stringify(m)}`);
    assert.ok(m.includes('\\n::error'), `${what}: the key or value is printed escaped: ${m}`);
  }
};

test('SEC-12: helpers quote untrusted keys and values on one line', () => {
  assert.equal(keyPath('record', 'extra'), 'record.extra');
  assert.equal(keyPath('record', EVIL), 'record["\\n::error file=index.html::forged"]');
  assert.equal(quote(EVIL), '"\\n::error file=index.html::forged"');
  assert.equal(plain('1.0.0'), '1.0.0');
  assert.equal(plain(`1.0.0${EVIL}`), '"1.0.0\\n::error file=index.html::forged"');
  assert.equal(oneLine(`a${EVIL}\r\u2028b`), 'a\\u000a::error file=index.html::forged\\u000d\\u2028b');
});

test('SEC-12: changelog, exclusion, compatibility, meta and baseline messages never start a new log line', () => {
  noNewLogLine(validateExclusions([{ ...CAPCUT, [EVIL]: 1 }]), 'excluded key');
  noNewLogLine(validateChangelog({ entries: [{ pack: 'a', version: '1.0.0', date: '2026-11-01', type: 'added', note: 'Added.', [EVIL]: 1 }] }), 'entries key');
  noNewLogLine(validateChangelog({ entries: [0, 1].map(() => ({ pack: 'a', version: `1.0.0${EVIL}`, date: '2026-11-01', type: 'added', note: 'Added.' })) }).filter((e) => e.includes('repeats')), 'repeats');
  const compat = checkCompatRecord({ release: 'r', [EVIL]: 1, apps: { [EVIL]: '1.0' }, results: [{ pack: 'a', version: `1.0.0${EVIL}`, mac: 'pass', windows: 'pass', ios: 'pass', android: 'pass', [EVIL]: 1 }] },
    [{ id: 'a', change: 'added', version: '1.0.0', needsImport: true }]);
  noNewLogLine(compat.errors.filter((e) => /known|record is for/.test(e)), 'compat');
  assert.equal(compat.errors.filter((e) => /known|record is for/.test(e)).length, 4);
  const md = compatMarkdown({ checkedBy: `x${EVIL}`, apps: { mac: `1${EVIL}` }, results: [{ pack: `a${EVIL}|b`, mac: 'pass' }] }, []);
  assert.doesNotMatch(md, /^::/m, 'no markdown line starts a workflow command');
  const ctx = { ...loadVocabulary(), macPacks: new Set() };
  const meta = { name: 'Zoom', category: 'Communication', description: 'Meeting controls.', color: '#2D8CFF', platforms: ['windows'], author: 'NitroHub' };
  noNewLogLine(validateMeta('zoom', { ...meta, [EVIL]: 1 }, ctx), 'meta key');
  noNewLogLine(validateMeta('zoom', { ...meta, tags: [`chat${EVIL}`] }, ctx), 'tag value');
  noNewLogLine(validateMeta('zoom', { ...meta, sources: [`https://evil.example/${EVIL}`] }, ctx), 'source value');
  noNewLogLine(validateMeta('zoom', { ...meta, verification: { [EVIL]: 1, tested: [{ platform: 'windows', date: '2026-11-01', appVersion: '1.8.0', [EVIL]: 1 }] } }, ctx), 'verification keys');
  noNewLogLine(applyBaseline([], { failures: { [EVIL]: [] } }).errors, 'baseline rule');
  noNewLogLine(checkMaintainerOnly({ base: new Map(), head: new Map([['zoom', { pack: '{}', meta: { verification: { tested: [{}] } } }]]), author: `x${EVIL}`, maintainers: new Set() }), 'author');
});

test('SEC-12 (CLI): check-pack-changes prints an injected key escaped, never as a workflow command line', () => {
  const repo = makeRepo();
  const log = repo.json('packs/changelog.json');
  log.excluded = [...(log.excluded ?? []), { ...OTHER, [EVIL]: 'x' }];
  repo.write('packs/changelog.json', log);
  const r = spawnSync(process.execPath, [join(root, 'tools', 'check-pack-changes.mjs'), '--base', 'HEAD'], { cwd: repo.dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '', PR_AUTHOR: '' } });
  assert.equal(r.status, 1, r.stderr);
  const out = r.stdout + r.stderr;
  assert.match(out, /is not a known field/);
  assert.match(out, /\\n::error file=index\.html::forged/);
  assert.doesNotMatch(out, /^::/m, 'no output line starts with ::');
});

test('SEC-12 (CLI): build-catalog prints an injected meta key escaped', () => {
  const site = makePackSite();
  site.meta('zoom', (m) => ({ ...m, [EVIL]: 1 }));
  const r = buildCatalog(['--validate', '--root', site.dir]);
  assert.equal(r.code, 1);
  const out = r.err.join('\n');
  assert.match(out, /zoom: meta\["\\n::error file=index\.html::forged"\] is not a known meta field/);
  assert.doesNotMatch(out, /^::/m);
});

// ---------------------------------------------------------------- SEC-13

test('SEC-13: a --base value that starts with "-" is refused before git sees it', () => {
  for (const ref of ['-z', '--output=x', '-']) {
    assert.match(refError(ref), /must not start with "-"/, ref);
    const r = compatRun(['--base', ref, '--record', 'docs/06-release/pack-compat-sprint-3.json'], root);
    assert.equal(r.code, 2, ref);
  }
  assert.equal(refError('origin/main'), null);
  assert.equal(refError('95660b7'), null);
  const repo = makeRepo();
  assert.throws(() => packsAt(repo.dir, '-z'), /must not start with "-"/);
  assert.throws(() => showAt(repo.dir, '--output=x', 'packs/changelog.json'), /must not start with "-"/);
  assert.equal(packsAt(repo.dir, 'HEAD').size, 3, 'a normal ref still works (with --end-of-options)');
  assert.notEqual(showAt(repo.dir, 'HEAD', 'packs/changelog.json'), null);
  const cli = spawnSync(process.execPath, [join(root, 'tools', 'check-pack-changes.mjs'), '--base', '-z'], { cwd: repo.dir, encoding: 'utf8' });
  assert.equal(cli.status, 2);
  assert.match(cli.stderr, /must not start with "-"/);
});
