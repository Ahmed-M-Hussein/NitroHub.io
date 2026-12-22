// SEC-9: the pack gate (build-catalog.mjs and check-pack-changes.mjs) accepts only regular files
// under packs/ and as tools/quality-baseline.json. Symbolic links are rejected with a clear
// message and never followed; folders are rejected too.
// File symbolic links need a privilege on Windows (Developer Mode or admin). When the OS refuses
// to create one, those tests are skipped with the reason. Directory junctions need no privilege, so
// the "link under packs/" path is always exercised.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, symlinkSync, mkdirSync, rmSync, unlinkSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../tools/build-catalog.mjs';
import { runCheck, packsInTree, treeProblems } from '../tools/check-pack-changes.mjs';
import { pathKind, notRegularMessage, packsFolderProblems, optionalFileProblems } from '../tools/lib/regular-file.mjs';
import { makePackSite, removePackSites } from './pack-site.mjs';
import { makeRepo, removeRepos } from './git-repo.mjs';
import { packCount } from './helpers.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'nh-sec9-'));
after(() => { removePackSites(); removeRepos(); rmSync(scratch, { recursive: true, force: true }); });

// A file outside the tree that a link points at. Its content must never reach the output.
const SECRET = join(scratch, 'outside.json');
writeFileSync(SECRET, 'RUNNER-SECRET-MARKER not json');
const OUTSIDE_DIR = join(scratch, 'outside-dir');
mkdirSync(OUTSIDE_DIR);

/** Whether this OS lets the current user create a file symbolic link. */
function canSymlinkFiles() {
  const link = join(scratch, 'probe-link');
  try { symlinkSync(SECRET, link, 'file'); unlinkSync(link); return true; } catch { return false; }
}
const noFileLinks = canSymlinkFiles() ? false : 'the OS does not allow creating file symbolic links for this user';

/** Replaces a file in a tree with a symbolic link to `target`. */
const linkFile = (dir, rel, target = SECRET) => { unlinkSync(join(dir, rel)); symlinkSync(target, join(dir, rel), 'file'); };
/** Replaces a file with a directory junction (Windows) or directory symlink (elsewhere). */
const linkDir = (dir, rel, target = OUTSIDE_DIR) => { unlinkSync(join(dir, rel)); symlinkSync(target, join(dir, rel), 'junction'); };
const validate = (dir) => { const r = run(['--validate', '--root', dir]); return { ...r, all: [...r.out, ...r.err].join('\n') }; };

// ------------------------------------------------------------------------------- lib/regular-file

test('pathKind uses lstat: file, directory, missing, and a link is a link (not its target)', () => {
  assert.equal(pathKind(SECRET), 'file');
  assert.equal(pathKind(OUTSIDE_DIR), 'directory');
  assert.equal(pathKind(join(scratch, 'nope')), 'missing');
  const j = join(scratch, 'junction');
  symlinkSync(OUTSIDE_DIR, j, 'junction');
  assert.equal(pathKind(j), 'symlink');
  assert.match(notRegularMessage('packs/x.json', 'symlink'), /packs\/x\.json is a symbolic link; only regular files are accepted \(SEC-9\)/);
  assert.match(notRegularMessage('packs/x', 'directory'), /is a folder/);
  assert.match(notRegularMessage('packs/x', 'other'), /is not a regular file/);
});

test('packsFolderProblems and optionalFileProblems: a clean tree has none', () => {
  const site = makePackSite();
  assert.deepEqual(packsFolderProblems(site.dir), []);
  assert.deepEqual(optionalFileProblems(site.dir, 'tools/quality-baseline.json'), []);
  assert.deepEqual(optionalFileProblems(site.dir, 'tools/not-there.json'), []);
  assert.deepEqual(packsFolderProblems(join(scratch, 'no-tree')), [], 'a missing packs/ is reported by the callers');
});

// ---------------------------------------------------------------------------- build-catalog.mjs

test('build-catalog (SEC-9): the real tree still validates', () => {
  const r = validate(makePackSite().dir);
  assert.equal(r.code, 0, r.all);
  assert.match(r.all, new RegExp(`Validated ${packCount()} packs`));
});

const GATE_INPUTS = ['packs/zoom.nitrohub-pack.json', 'packs/zoom.meta.json', 'packs/changelog.json', 'tools/quality-baseline.json'];

test('build-catalog (SEC-9): a link in place of a pack, meta, changelog or baseline file is rejected, not followed (directory junction, no privilege needed)', () => {
  for (const rel of GATE_INPUTS) {
    const site = makePackSite();
    linkDir(site.dir, rel);
    const r = validate(site.dir);
    assert.equal(r.code, 1, `${rel}: ${r.all}`);
    assert.ok(r.all.includes(`${rel} is a symbolic link; only regular files are accepted (SEC-9)`), `${rel}: ${r.all}`);
    assert.doesNotMatch(r.all, /missing packs\/<id>\.meta\.json|EISDIR/, `${rel}: reported once, as a link`);
  }
});

test('build-catalog (SEC-9): a folder under packs/ is rejected', () => {
  const site = makePackSite();
  mkdirSync(site.path('packs/extra.nitrohub-pack.json'));
  const r = validate(site.dir);
  assert.equal(r.code, 1, r.all);
  assert.match(r.all, /packs\/extra\.nitrohub-pack\.json is a folder; only regular files are accepted \(SEC-9\)/);
});

test('build-catalog (SEC-9): packs/ itself as a link is rejected before anything is read', () => {
  const site = makePackSite();
  const real = site.path('packs-real');
  renameSync(site.path('packs'), real);
  symlinkSync(real, site.path('packs'), 'junction');
  const r = validate(site.dir);
  assert.equal(r.code, 1, r.all);
  assert.match(r.all, /packs\/ is a symbolic link; only a real folder is accepted \(SEC-9\)/);
});

test('build-catalog (SEC-9): symlinked pack, meta, changelog and baseline files are rejected; the target is never read', { skip: noFileLinks }, () => {
  for (const [rel, expected] of [
    ['packs/zoom.nitrohub-pack.json', /packs\/zoom\.nitrohub-pack\.json is a symbolic link/],
    ['packs/zoom.meta.json', /packs\/zoom\.meta\.json is a symbolic link/],
    ['packs/changelog.json', /packs\/changelog\.json is a symbolic link/],
    ['tools/quality-baseline.json', /tools\/quality-baseline\.json is a symbolic link/],
  ]) {
    const site = makePackSite();
    linkFile(site.dir, rel);
    const r = validate(site.dir);
    assert.equal(r.code, 1, `${rel}: ${r.all}`);
    assert.match(r.all, expected, rel);
    assert.doesNotMatch(r.all, /RUNNER-SECRET-MARKER/, `${rel}: no excerpt of the link target in the log`);
  }
});

// ----------------------------------------------------------------------- check-pack-changes.mjs

const check = (repo) => runCheck({ base: repo.dir, ref: 'HEAD', author: 'contributor' });

test('check-pack-changes (SEC-9): a clean tree has no problems', () => {
  const repo = makeRepo();
  assert.deepEqual(treeProblems(repo.dir), []);
  assert.deepEqual(check(repo).errors, []);
});

test('check-pack-changes (SEC-9): a link (in place of a pack, meta, changelog or baseline file) or a folder under packs/ fails the check, and packsInTree refuses it', () => {
  for (const rel of GATE_INPUTS) {
    const linked = makeRepo();
    linkDir(linked.dir, rel);
    assert.deepEqual(check(linked).errors, [`${rel} is a symbolic link; only regular files are accepted (SEC-9)`], rel);
    if (rel.startsWith('packs/')) assert.throws(() => packsInTree(linked.dir), /is a symbolic link/, rel);
  }

  const folder = makeRepo();
  mkdirSync(join(folder.dir, 'packs', 'sub'));
  assert.deepEqual(check(folder).errors, ['packs/sub is a folder; only regular files are accepted (SEC-9)']);
});

test('check-pack-changes (SEC-9): symlinked pack, meta, changelog and baseline files fail; the target is never read', { skip: noFileLinks }, () => {
  for (const rel of ['packs/zoom.nitrohub-pack.json', 'packs/zoom.meta.json', 'packs/changelog.json', 'tools/quality-baseline.json']) {
    const repo = makeRepo();
    linkFile(repo.dir, rel);
    const { errors } = check(repo);
    assert.deepEqual(errors, [`${rel} is a symbolic link; only regular files are accepted (SEC-9)`], rel);
    assert.doesNotMatch(errors.join('\n'), /RUNNER-SECRET-MARKER/, rel);
  }
});
