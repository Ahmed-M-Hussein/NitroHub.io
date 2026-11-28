// Test helper (QA, Sprint 2): a throwaway git repository holding a full copy of the site (root
// files, tools/, packs/ and the feature guide), committed on "main" and reachable as "origin/main",
// the same shape the CI workflows see. Tests then edit the working tree on a pull request branch
// and run the real command-line tools as child processes, exactly as .github/workflows does.
// Nothing here writes to the working tree of the real repository and nothing is downloaded.
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync, unlinkSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repo as realRepo } from './site-copy.mjs';

const made = [];

export function makePrRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'nh-qa-pr-'));
  made.push(dir);
  for (const f of readdirSync(realRepo)) {
    const p = join(realRepo, f);
    if (statSync(p).isFile()) cpSync(p, join(dir, f));
  }
  for (const d of ['tools', 'packs']) cpSync(join(realRepo, d), join(dir, d), { recursive: true });
  mkdirSync(join(dir, 'docs'));
  cpSync(join(realRepo, 'docs', 'feature-guide.md'), join(dir, 'docs', 'feature-guide.md'));

  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: dir, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  git('remote', 'add', 'origin', dir);
  git('fetch', '-q', 'origin');
  git('checkout', '-q', '-b', 'pr');

  const r = {
    dir,
    git,
    path: (f) => join(dir, f),
    read: (f) => readFileSync(join(dir, f), 'utf8'),
    bytes: (f) => readFileSync(join(dir, f)),
    json: (f) => JSON.parse(readFileSync(join(dir, f), 'utf8')),
    write: (f, v) => writeFileSync(join(dir, f), typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n'),
    remove: (f) => unlinkSync(join(dir, f)),
    meta: (id, fn) => r.write(`packs/${id}.meta.json`, fn(r.json(`packs/${id}.meta.json`))),
    pack: (id, fn) => r.write(`packs/${id}.nitrohub-pack.json`, fn(r.json(`packs/${id}.nitrohub-pack.json`))),
    /** Removes quality-baseline entries for a pack (all rules when none are given). */
    unbaseline: (id, ...rules) => {
      const b = r.json('tools/quality-baseline.json');
      for (const [rule, ids] of Object.entries(b.failures)) if (!rules.length || rules.includes(rule)) b.failures[rule] = ids.filter((x) => x !== id);
      r.write('tools/quality-baseline.json', b);
    },
    /** Commits the working tree to main and publishes it as origin/main (a merged pull request). */
    merge: (msg = 'merge') => {
      git('add', '-A');
      git('commit', '-q', '-m', msg);
      git('push', '-q', 'origin', 'pr:main');
      git('fetch', '-q', 'origin');
    },
    /** Runs `node tools/<script> ...args` in the copy, with extra environment variables. */
    run: (script, args = [], env = {}) => {
      const t0 = performance.now();
      const p = spawnSync(process.execPath, [join(dir, 'tools', script), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, PR_AUTHOR: '', ...env } });
      return { code: p.status, out: p.stdout, err: p.stderr, all: p.stdout + p.stderr, ms: performance.now() - t0 };
    },
  };
  return r;
}

export function removePrRepos() {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
}

/** n distinct shortcut tiles that do not collide with any binding in the committed packs. */
export function qaShortcuts(n, prefix = 'QA action') {
  const keys = 'abcdefghijklmnopqrstuvwxyz';
  return Array.from({ length: n }, (_, i) => ({ type: 'shortcut', label: `${prefix} ${i + 1}`, icon: 'run', keys: { mods: ['primary', 'alt', 'shift'], key: keys[i % 26] } }));
}
