// Sprint 3 fix loop 1: QA defects DEF-1 and DEF-2 and security findings SEC-10 to SEC-13.
// The browser part of DEF-3 is in tests/e2e/key-labels.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceUrlError } from '../tools/lib/pack-meta.mjs';
import { read } from './helpers.mjs';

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
