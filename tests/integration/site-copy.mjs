// Test helper (QA, Sprint 1): throwaway copies of the site for end-to-end runs of the real
// command-line tools. The tools resolve the site root from their own location, so each copy
// carries its own tools/ folder. Nothing here writes to the working tree.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Copies the published root files, tools/ and docs/feature-guide.md into a new temp folder.
 * With { packs: true } it also copies packs/, so the site checks read the pack sources (WQ-5);
 * without it the copy has no packs/ and they read catalog.json.
 */
export function makeSite({ packs = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'nh-qa-'));
  for (const f of readdirSync(repo)) {
    const p = join(repo, f);
    if (statSync(p).isFile()) cpSync(p, join(dir, f));
  }
  cpSync(join(repo, 'tools'), join(dir, 'tools'), { recursive: true });
  if (packs) cpSync(join(repo, 'packs'), join(dir, 'packs'), { recursive: true });
  mkdirSync(join(dir, 'docs'));
  cpSync(join(repo, 'docs', 'feature-guide.md'), join(dir, 'docs', 'feature-guide.md'));
  const site = {
    dir,
    path: (f) => join(dir, f),
    read: (f) => readFileSync(join(dir, f), 'utf8'),
    write: (f, s) => writeFileSync(join(dir, f), s),
    edit: (f, fn) => site.write(f, fn(site.read(f))),
    facts: (patch) => site.edit('site-facts.json', (s) => JSON.stringify({ ...JSON.parse(s), ...patch }, null, 2) + '\n'),
    layout: (fn) => site.edit('tools/layout.json', (s) => JSON.stringify(fn(JSON.parse(s)), null, 2) + '\n'),
    /** Runs `node tools/<script> ...args` in the copy. Returns { code, out, err, all }. */
    run: (script, ...args) => {
      const r = spawnSync(process.execPath, [join(dir, 'tools', script), ...args], { cwd: dir, encoding: 'utf8' });
      return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
    },
    pages: () => readdirSync(dir).filter((f) => f.endsWith('.html')).sort(),
    remove: () => rmSync(dir, { recursive: true, force: true }),
  };
  return site;
}
