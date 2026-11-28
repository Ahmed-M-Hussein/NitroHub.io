// Sprint 4 fix loop 1: pack metadata corrections made before the Sprint 4 packs first reach main.
//   Pixelmator host  pixelmator.com answers with a 301 to www.pixelmator.com, so the allowlist and
//                    the Pixelmator Pro source use the www host.
//   DEF-4            GIMP 2.10 installs as GIMP-2.10.app (Mac) and runs as gimp-2.10.exe (Windows);
//                    the meta "match" list (site-side, many names allowed) now names both.
// Both packs are new in Sprint 4 and not on main yet, so they stay at 1.0.0 with their single
// "added" change note: there is no released version to bump from (the Sprint 3 rule).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';
import { sourceUrlError } from '../tools/lib/pack-meta.mjs';

const json = (f) => JSON.parse(read(f));
const catalog = () => new Map(json('catalog.json').packs.map((p) => [p.id, p]));
const notes = (id) => json('packs/changelog.json').entries.filter((e) => e.pack === id);

test('Pixelmator host: the allowlist holds www.pixelmator.com only, and the meta source uses it', () => {
  const allowed = json('packs/source-domains.json').allowed;
  assert.ok(allowed.includes('www.pixelmator.com'));
  assert.ok(!allowed.includes('pixelmator.com'), 'the redirecting bare host is no longer allowed');
  const url = 'https://www.pixelmator.com/support/guide/pixelmator-pro/1212';
  const meta = json('packs/pixelmatorpro.meta.json');
  assert.deepEqual(meta.sources, ['https://support.apple.com/guide/pixelmator-pro/pix71a3304c4/mac', url]);
  assert.equal(sourceUrlError(url, allowed), null);
  assert.ok(sourceUrlError('https://pixelmator.com/support/guide/pixelmator-pro/1212', allowed), 'the old URL is rejected');
  assert.deepEqual(catalog().get('pixelmatorpro').sources, meta.sources, 'catalog.json was rebuilt');
  assert.equal(meta.version, '1.0.0', 'unreleased pack: no version bump');
  assert.deepEqual(notes('pixelmatorpro').map((e) => `${e.version} ${e.type}`), ['1.0.0 added']);
});

test('DEF-4: GIMP matches GIMP 3.0 and GIMP 2.10 names on Mac and Windows; the pack file is unchanged', () => {
  const meta = json('packs/gimp.meta.json');
  assert.deepEqual(meta.match, ['GIMP', 'GNU Image Manipulation Program', 'GIMP-2.10', 'gimp-2.10.exe']);
  assert.deepEqual(catalog().get('gimp').match, meta.match, 'catalog.json was rebuilt');
  const pack = json('packs/gimp.nitrohub-pack.json');
  const launcher = pack.items.flatMap((i) => i.items ?? [i]).find((i) => i.type === 'app');
  assert.equal(launcher.appName, 'GIMP', 'the launcher (pack file) is not changed');
  assert.ok(meta.match.includes(launcher.appName));
  assert.match(meta.assumptions, /GIMP 2\.10 or 3\.0/);
  assert.equal(meta.version, '1.0.0', 'unreleased pack: no version bump');
  assert.deepEqual(notes('gimp').map((e) => `${e.version} ${e.type}`), ['1.0.0 added']);
});
