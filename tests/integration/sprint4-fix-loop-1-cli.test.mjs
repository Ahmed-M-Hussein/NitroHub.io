// Sprint 4 fix loop 1: the real command-line tools, run as child processes in throwaway copies.
// Nothing here writes to the working tree of the real repository and nothing is downloaded.
//   DEF-1  the quality gate fails a pack whose sources, assumptions or added date is absent
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makePrRepo, removePrRepos } from './pr-repo.mjs';
import { repo } from './site-copy.mjs';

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
