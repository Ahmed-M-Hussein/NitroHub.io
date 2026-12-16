// QA integration tests, Sprint 1: US-5 acceptance criteria exercised through the real
// `node tools/sync-layout.mjs` command on a throwaway copy of the site.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeSite } from './site-copy.mjs';

const sites = [];
const site = () => { const s = makeSite(); sites.push(s); return s; };
after(() => sites.forEach((s) => s.remove()));

const block = (html, name) => html.replace(/\r\n/g, '\n').match(new RegExp(`<!-- layout:${name}\\b[\\s\\S]*?<!-- /layout:${name} -->`))?.[0];

test('baseline: the committed site passes sync-layout --check (exit 0)', () => {
  const r = site().run('sync-layout.mjs', '--check');
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /Layout is up to date on every page\./);
});

test('US-5 Scenario: Identical navigation and footer (independent comparison of every page)', () => {
  const s = site();
  const pages = s.pages();
  assert.deepEqual(pages, ['download.html', 'features.html', 'generator.html', 'index.html', 'marketplace.html', 'privacy.html', 'support.html', 'terms.html']);
  const norm = (b) => b.replace(/ aria-current="page"/g, '');
  const ref = s.read('index.html');
  for (const p of pages) {
    const html = s.read(p);
    for (const name of ['header', 'footer']) {
      assert.ok(block(html, name), `${p} has the ${name} block`);
      assert.equal(norm(block(html, name)), norm(block(ref, name)), `${p} ${name} matches index.html`);
    }
    const current = [...block(html, 'header').matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)];
    if (p === 'terms.html' || p === 'privacy.html') { assert.equal(current.length, 0, `${p} is a footer page`); continue; }
    assert.equal(current.length, 1, `${p} has exactly one aria-current link`);
    const expectedHref = p === 'index.html' ? './' : p;
    assert.match(current[0][0], new RegExp(`href="${expectedHref.replace('.', '\\.')}"`), `${p} marks its own link`);
  }
});

test('US-5 Scenario: Entry for a page that does not exist yet (Changelog disabled, then enabled)', () => {
  const s = site();
  for (const p of s.pages()) assert.doesNotMatch(s.read(p), />\s*Changelog\s*</, `${p} has no Changelog link`);
  // Every internal link in the shared header and footer resolves to a file in the site.
  for (const m of block(s.read('index.html'), 'header').concat(block(s.read('index.html'), 'footer')).matchAll(/\shref="([^"]+)"/g)) {
    const file = m[1].split('#')[0];
    if (!file || file === './' || /^https?:/.test(file) || file.endsWith('.png')) continue;
    assert.ok(s.pages().includes(file), `${file} exists`);
  }
  // Enabling the entry with a target that does not exist is refused, and nothing is written.
  const before = s.read('index.html');
  s.layout((c) => { c.nav.find((e) => e.id === 'changelog').enabled = true; c.nav.find((e) => e.id === 'changelog').href = 'changelog.html'; return c; });
  const r = s.run('sync-layout.mjs');
  assert.equal(r.code, 1);
  assert.match(r.err, /changelog\.html, which does not exist \(broken link\)/);
  assert.equal(s.read('index.html'), before);
  // Once the page exists the entry renders on every page.
  s.write('changelog.html', before);
  assert.equal(s.run('sync-layout.mjs').code, 0);
  for (const p of s.pages()) assert.match(block(s.read(p), 'header'), /<a href="changelog\.html"[^>]*>Changelog<\/a>/, p);
});

test('US-5 Scenario: Hand-edited header drifts and --check names marketplace.html only', () => {
  const s = site();
  s.edit('marketplace.html', (h) => h.replace('data-i18n="gnav.packs">Packs</a>', 'data-i18n="gnav.packs">Pack store</a>'));
  const r = s.run('sync-layout.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /marketplace\.html: navigation or footer differs from tools\/layout\.json/);
  for (const p of ['index.html', 'features.html', 'generator.html', 'download.html']) assert.doesNotMatch(r.err, new RegExp(`^${p}:`, 'm'));
  assert.match(s.read('marketplace.html'), /Pack store/, '--check never writes');
  // A footer edit is caught too, and the plain sync repairs it.
  const t = site();
  t.edit('download.html', (h) => h.replace('<footer class="site-foot">', '<footer class="site-foot" style="color:red">'));
  assert.match(t.run('sync-layout.mjs', '--check').err, /download\.html: navigation or footer differs/);
  assert.equal(t.run('sync-layout.mjs').code, 0);
  assert.equal(t.run('sync-layout.mjs', '--check').code, 0);
});

test('exploratory: a page that loses its layout markers, and an invalid layout config, fail the check', () => {
  const s = site();
  s.edit('generator.html', (h) => h.replace(/<!-- \/layout:footer -->/, ''));
  let r = s.run('sync-layout.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /generator\.html: missing <!-- layout:footer -->/);
  const t = site();
  t.write('tools/layout.json', '{"nav": "x", "footer": []}');
  r = t.run('sync-layout.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /layout\.nav must be a list/);
  t.write('tools/layout.json', '{ broken');
  r = t.run('sync-layout.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /^sync-layout: /m);
});
