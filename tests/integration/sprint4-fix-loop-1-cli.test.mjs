// Sprint 4 fix loop 1: the real command-line tools, run as child processes in throwaway copies.
// Nothing here writes to the working tree of the real repository and nothing is downloaded.
//   DEF-1  the quality gate fails a pack whose sources, assumptions or added date is absent
//   DEF-2  pack list errors print their location as file:line: (SEC-15)
//   DEF-3  a missing or renamed feature guide fails check-site and sync-facts --check
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, renameSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { makePrRepo, removePrRepos } from './pr-repo.mjs';
import { repo, makeSite } from './site-copy.mjs';

after(removePrRepos);

const NEW_RULES = { sources: 'sources-missing', assumptions: 'assumptions-missing', added: 'added-missing' };

test('DEF-1 (CLI): the baseline tolerates none of the new rules (all packs already comply)', () => {
  const baseline = JSON.parse(readFileSync(join(repo, 'tools', 'quality-baseline.json'), 'utf8')).failures;
  for (const rule of Object.values(NEW_RULES)) assert.equal(baseline[rule], undefined, `${rule} has no baseline entry`);
  const r = makePrRepo();
  const ok = r.run('build-catalog.mjs', ['--validate']);
  assert.equal(ok.code, 0, ok.all);
  assert.doesNotMatch(ok.all, /sources-missing|assumptions-missing|added-missing/);
});

for (const [field, rule] of Object.entries(NEW_RULES)) {
  test(`DEF-1 (CLI): an absent "${field}" fails build-catalog --validate with [${rule}]`, () => {
    const r = makePrRepo();
    r.meta('chrome', ({ [field]: _gone, ...m }) => m);
    const v = r.run('build-catalog.mjs', ['--validate']);
    assert.equal(v.code, 1, v.all);
    assert.match(v.err, new RegExp(`chrome: [^\\n]*\\[${rule}\\]`));
    // --check (CI) fails the same way.
    assert.equal(r.run('build-catalog.mjs', ['--check']).code, 1);
  });
}

// ---------------------------------------------------------------- DEF-2 / SEC-15, DEF-3
// (a site copy: root files, tools/, docs/feature-guide.md, plus assets/ for the link checks)
const siteWithAssets = () => { const s = makeSite(); cpSync(join(repo, 'assets'), join(s.dir, 'assets'), { recursive: true }); return s; };

test('DEF-2 (CLI): a pack list error with a line number prints as file:line: (no stray space)', () => {
  const s = siteWithAssets();
  try {
    const lines = s.read('docs/feature-guide.md').split(/\r?\n/);
    const at = lines.findIndex((l) => /^\| Keynote \| Mac \|$/.test(l));
    assert.ok(at > 0, 'the guide lists Keynote');
    // An extra row is reported at its own line.
    s.edit('docs/feature-guide.md', (t) => t.replace(/\| Keynote \| Mac \|/, '| Keynote | Mac |\n| Paint.NET | Windows |'));
    const r = s.run('check-site.mjs');
    assert.equal(r.code, 1, r.all);
    assert.match(r.err, new RegExp(`^docs/feature-guide\.md:${at + 2}: pack list names "Paint\.NET"`, 'm'));
    assert.doesNotMatch(r.err, /docs\/feature-guide\.md: \d/, 'never "file: line:"');
    // A message without a line number keeps the "file: message" form.
    s.edit('docs/feature-guide.md', (t) => t.replace('| Paint.NET | Windows |\n', '').replace(/\| Xcode \| Mac \|\r?\n/, ''));
    const missing = s.run('check-site.mjs');
    assert.equal(missing.code, 1, missing.all);
    assert.match(missing.err, /^docs\/feature-guide\.md: pack list is missing "Xcode"/m);
  } finally { s.remove(); }
});

test('DEF-3 (CLI): a missing or renamed feature guide fails check-site and sync-facts --check', () => {
  const s = siteWithAssets();
  try {
    assert.equal(s.run('check-site.mjs').code, 0, 'the copy passes with the guide in place');
    assert.equal(s.run('sync-facts.mjs', '--check').code, 0);
    renameSync(s.path('docs/feature-guide.md'), s.path('docs/guide.md'));
    const site = s.run('check-site.mjs');
    assert.equal(site.code, 1, site.all);
    assert.match(site.err, /docs\/feature-guide\.md: missing; the feature guide must exist/);
    const facts = s.run('sync-facts.mjs', '--check');
    assert.equal(facts.code, 1, facts.all);
    assert.match(facts.err, /docs\/feature-guide\.md: missing/);
    // The write mode refuses too, and writes nothing.
    const before = s.read('index.html');
    assert.equal(s.run('sync-facts.mjs').code, 1);
    assert.equal(s.read('index.html'), before);
  } finally { s.remove(); }
});
