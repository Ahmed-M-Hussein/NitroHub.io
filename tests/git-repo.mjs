// Test helper (Sprint 2): a throwaway git repository holding a few packs and the tools/ JSON
// configuration, committed as the "base branch". Tests then edit the working tree and run the
// pull request checks against HEAD. Nothing here touches the real repository.
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync, unlinkSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from './helpers.mjs';

const made = [];

export function makeRepo(ids = ['slack', 'zoom', 'docker']) {
  const dir = mkdtempSync(join(tmpdir(), 'nh-git-'));
  made.push(dir);
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: dir, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  mkdirSync(join(dir, 'packs'));
  mkdirSync(join(dir, 'tools'));
  for (const id of ids) for (const ext of ['nitrohub-pack', 'meta']) cpSync(join(root, 'packs', `${id}.${ext}.json`), join(dir, 'packs', `${id}.${ext}.json`));
  for (const f of ['packs/changelog.json', 'tools/maintainers.json', 'tools/quality-baseline.json']) if (existsSync(join(root, f))) cpSync(join(root, f), join(dir, f));
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  const repo = {
    dir,
    git,
    read: (f) => readFileSync(join(dir, f), 'utf8'),
    json: (f) => JSON.parse(readFileSync(join(dir, f), 'utf8')),
    write: (f, v) => writeFileSync(join(dir, f), typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n'),
    remove: (f) => unlinkSync(join(dir, f)),
    meta: (id, fn) => repo.write(`packs/${id}.meta.json`, fn(repo.json(`packs/${id}.meta.json`))),
    pack: (id, fn) => repo.write(`packs/${id}.nitrohub-pack.json`, fn(repo.json(`packs/${id}.nitrohub-pack.json`))),
    /** Commits the working tree as the new base. */
    commit: (msg = 'base') => { git('add', '-A'); git('commit', '-q', '-m', msg); },
  };
  return repo;
}

export function removeRepos() {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
}
