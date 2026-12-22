// Test helper (Sprint 2): a throwaway copy of the pack catalogue (packs/ plus the tools/ JSON
// configuration) for build-catalog and quality-gate tests. Nothing here writes to the working tree.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, readdirSync, mkdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from './helpers.mjs';

const made = [];

/** Copies packs/ and tools/*.json into a new temp folder. Call removePackSites() in after(). */
export function makePackSite() {
  const dir = mkdtempSync(join(tmpdir(), 'nh-packs-'));
  made.push(dir);
  cpSync(join(root, 'packs'), join(dir, 'packs'), { recursive: true });
  mkdirSync(join(dir, 'tools'));
  for (const f of readdirSync(join(root, 'tools')).filter((f) => f.endsWith('.json'))) cpSync(join(root, 'tools', f), join(dir, 'tools', f));
  const site = {
    dir,
    path: (f) => join(dir, f),
    read: (f) => readFileSync(join(dir, f), 'utf8'),
    json: (f) => JSON.parse(readFileSync(join(dir, f), 'utf8')),
    write: (f, s) => writeFileSync(join(dir, f), typeof s === 'string' ? s : JSON.stringify(s, null, 2) + '\n'),
    remove: (f) => unlinkSync(join(dir, f)),
    /** Applies fn to packs/<id>.meta.json (the returned object is written back). */
    meta: (id, fn) => site.write(`packs/${id}.meta.json`, fn(site.json(`packs/${id}.meta.json`))),
    /** Removes quality-baseline entries for a pack (all rules when none are given). */
    unbaseline: (id, ...rules) => {
      const b = site.json('tools/quality-baseline.json');
      for (const [rule, ids] of Object.entries(b.failures)) if (!rules.length || rules.includes(rule)) b.failures[rule] = ids.filter((x) => x !== id);
      site.write('tools/quality-baseline.json', b);
    },
    pack: (id, fn) => site.write(`packs/${id}.nitrohub-pack.json`, fn(site.json(`packs/${id}.nitrohub-pack.json`))),
  };
  return site;
}

export function removePackSites() {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
}

/** A pack file with n distinct shortcut controls. */
export function packWith(n, title = 'Test') {
  const keys = 'abcdefghijklmnopqrstuvwxyz';
  return {
    format: 'nitrohub-pack', version: 2, title,
    items: Array.from({ length: n }, (_, i) => ({ type: 'shortcut', label: `Action ${i + 1}`, icon: 'run', keys: { mods: ['primary'], key: keys[i % 26] } })),
  };
}
