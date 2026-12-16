// US-5: shared global navigation and footer on every page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { renderHeader, renderFooter, applyLayout, validateLayout } from '../tools/lib/layout.mjs';
import { syncLayout } from '../tools/sync-layout.mjs';
import { root, read, pages } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { createMenu, stickyHeader } = require('../layout.js');
const config = JSON.parse(read('tools/layout.json'));
const block = (html, name) => html.match(new RegExp(`<!-- layout:${name}[\\s\\S]*?<!-- /layout:${name} -->`))[0];
const strip = (s) => s.replace(/ aria-current="page"/g, '');

test('Scenario: Identical navigation and footer on every page, with aria-current on the current page', () => {
  const all = pages();
  assert.ok(all.length >= 4);
  const headers = all.map((p) => strip(block(read(p), 'header')));
  const footers = all.map((p) => strip(block(read(p), 'footer')));
  for (let i = 1; i < all.length; i++) {
    assert.equal(headers[i], headers[0], `${all[i]} header matches ${all[0]}`);
    assert.equal(footers[i], footers[0], `${all[i]} footer matches ${all[0]}`);
  }
  const current = (p) => [...block(read(p), 'header').matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
  assert.match(current('marketplace.html').join(), /href="marketplace\.html"/);
  assert.match(current('generator.html').join(), /href="generator\.html"/);
  assert.match(current('features.html').join(), /href="features\.html"/);
  assert.match(current('index.html').join(), /class="brand" href="\.\/"/);
  // The terms and privacy pages are reached from the footer, so no header link is current on them.
  for (const p of all) assert.equal(current(p).length, ['terms.html', 'privacy.html'].includes(p) ? 0 : 1, `${p} current header links`);
  assert.match(block(read('terms.html'), 'footer'), /<a href="terms\.html" aria-current="page"/);
});

test('the repository pages are in sync with tools/layout.json', () => {
  const r = syncLayout({ check: true });
  assert.equal(r.ok, true, r.messages.join('\n'));
});

test('Scenario: Entry for a page that does not exist yet is not rendered and reports no broken link', () => {
  const changelog = config.nav.find((e) => e.id === 'changelog');
  assert.equal(changelog.enabled, false);
  for (const p of pages()) assert.doesNotMatch(block(read(p), 'header'), /Changelog/);
  assert.deepEqual(validateLayout(config, (f) => pages().includes(f)), []);
  const broken = structuredClone(config);
  Object.assign(broken.nav.find((e) => e.id === 'changelog'), { enabled: true, href: 'changelog.html' });
  assert.deepEqual(validateLayout(broken, (f) => pages().includes(f)), ['layout.nav.changelog: links to changelog.html, which does not exist (broken link)']);
});

test('BR-15 entries are all present in the config, each enabled or tied to a delivering story', () => {
  assert.deepEqual(config.nav.map((e) => e.label), ['Product', 'Features', 'Download', 'Guides', 'Packs', 'Generator', 'Changelog', 'Support', 'FAQ']);
  assert.deepEqual(config.footer.filter((e) => e.id !== 'repo').map((e) => e.label), ['Privacy Policy', 'Terms of Use', 'Trademark notice', 'Cookie settings', 'Get help', 'For developers']);
  for (const e of [...config.nav, ...config.footer]) assert.ok(e.enabled || e.story, `${e.id} is enabled or names its story`);
});

test('Scenario: Hand-edited header drifts and the check names the page', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nh-layout-'));
  mkdirSync(join(dir, 'tools'));
  for (const f of ['site-facts.json', 'catalog.json', 'tools/layout.json', ...pages()]) copyFileSync(resolve(root, f), join(dir, f));
  assert.equal(syncLayout({ base: dir, check: true }).ok, true);
  const file = join(dir, 'marketplace.html');
  writeFileSync(file, readFileSync(file, 'utf8').replace('data-i18n="gnav.packs">Packs<', 'data-i18n="gnav.packs">All packs<'));
  const r = syncLayout({ base: dir, check: true });
  assert.equal(r.ok, false);
  assert.deepEqual(r.messages, ['marketplace.html: navigation or footer differs from tools/layout.json. Run: node tools/sync-layout.mjs']);
  syncLayout({ base: dir });
  assert.equal(syncLayout({ base: dir, check: true }).ok, true, 'sync repairs the drift');
});

test('a page without markers is reported; an invalid config stops the sync', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nh-layout-'));
  mkdirSync(join(dir, 'tools'));
  for (const f of ['site-facts.json', 'catalog.json']) copyFileSync(resolve(root, f), join(dir, f));
  writeFileSync(join(dir, 'tools', 'layout.json'), JSON.stringify({ nav: [{ id: 'n', label: 'N', i18n: 'n', href: 'new.html', enabled: true }], footer: [] }));
  writeFileSync(join(dir, 'new.html'), '<body><main></main></body>');
  const r = syncLayout({ base: dir, check: true });
  assert.equal(r.ok, false);
  assert.match(r.messages.join('\n'), /new\.html: missing <!-- layout:header -->/);
  assert.match(r.messages.join('\n'), /new\.html: missing <!-- layout:footer -->/);
  writeFileSync(join(dir, 'tools', 'layout.json'), JSON.stringify({ nav: [{ id: 'a', label: 'A', i18n: 'a', enabled: true }], footer: 'x' }));
  assert.deepEqual(syncLayout({ base: dir }).messages, ['layout.nav.a: an enabled entry needs href or factHref', 'layout.footer must be a list']);
});

test('validateLayout catches duplicate ids, missing labels and a non-boolean flag', () => {
  const errors = validateLayout({ nav: [{ id: 'x', label: 'X', i18n: 'x', enabled: false }, { id: 'x', enabled: 'yes' }], footer: [] });
  assert.deepEqual(errors, ['layout.nav.x: id missing or duplicated', 'layout.nav.x: label and i18n key are required', 'layout.nav.x: enabled must be true or false']);
});

test('rendering keeps the page line endings, escapes labels and marks external links noopener', () => {
  const cfg = { nav: [{ id: 'a', label: 'A & B', i18n: 'k', href: 'a.html', enabled: true }], footer: [{ id: 'r', label: 'Repo', i18n: 'r', factHref: 'siteRepoUrl', external: true, enabled: true }] };
  const { html, errors } = applyLayout('<!-- layout:header -->\r\n<!-- /layout:header -->\r\n<!-- layout:footer --><!-- /layout:footer -->', 'a.html', cfg);
  assert.deepEqual(errors, []);
  assert.ok(!/[^\r]\n/.test(html), 'only CRLF line endings');
  assert.match(html, /<a href="a\.html" aria-current="page" data-i18n="k">A &amp; B<\/a>/);
  assert.match(html, /<a data-fact-href="siteRepoUrl" rel="noopener" data-i18n="r">Repo<\/a>/);
  assert.match(renderFooter('x.html', cfg), /<script src="layout\.js"><\/script>/);
});

test('Scenario: Narrow screen and keyboard use (menu structure)', () => {
  const header = renderHeader('index.html', config);
  // The menu button comes before the menu in DOM order, so Tab moves from the button into the open menu.
  assert.ok(header.indexOf('id="burger"') < header.indexOf('id="navlinks"'));
  assert.match(header, /id="burger" type="button" aria-label="Menu" aria-controls="navlinks" aria-expanded="false"/);
  for (const m of block(header, 'header').match(/<nav class="nav-links"[\s\S]*?<\/nav>/)[0].matchAll(/<a\b[^>]*>/g)) assert.match(m[0], /\shref="/, 'every entry is a focusable link');
  assert.match(read('styles.css'), /:focus-visible \{ outline: 2px solid/);
});

function fakeElement() {
  const listeners = {}, attrs = {}, classes = new Set();
  return {
    listeners, focused: false,
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    fire(type, event = {}) { for (const fn of listeners[type] || []) fn(event); },
    getAttribute: (n) => attrs[n] ?? null,
    setAttribute: (n, v) => { attrs[n] = v; },
    classList: { toggle: (c, force) => { if (force) classes.add(c); else classes.delete(c); return force; }, contains: (c) => classes.has(c) },
    focus() { this.focused = true; },
  };
}

test('Scenario: the menu opens, closes on Escape with focus returned, and closes after choosing a link', () => {
  const burger = fakeElement(), panel = fakeElement(), doc = fakeElement();
  burger.setAttribute('aria-expanded', 'false');
  const menu = createMenu(burger, panel, doc);
  burger.fire('click');
  assert.equal(burger.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.classList.contains('open'), true);
  doc.fire('keydown', { key: 'Tab' });
  assert.equal(menu.isOpen(), true, 'Tab does not close the menu');
  doc.fire('keydown', { key: 'Escape' });
  assert.equal(menu.isOpen(), false);
  assert.equal(panel.classList.contains('open'), false);
  assert.equal(burger.focused, true, 'focus returns to the menu button');
  burger.focused = false;
  doc.fire('keydown', { key: 'Escape' });
  assert.equal(burger.focused, false, 'Escape with the menu closed does nothing');
  menu.open();
  panel.fire('click', { target: { closest: (sel) => (sel === 'a' ? {} : null) } });
  assert.equal(menu.isOpen(), false, 'choosing a link closes the menu');
  menu.open();
  panel.fire('click', { target: { closest: () => null } });
  panel.fire('click', { target: null });
  assert.equal(menu.isOpen(), true, 'clicks outside links keep it open');
  menu.close();
  burger.fire('click'); burger.fire('click');
  assert.equal(menu.isOpen(), false, 'the button toggles');
});

test('stickyHeader adds the solid background after scrolling', () => {
  const nav = fakeElement(), win = { scrollY: 0, ...fakeElement() };
  const update = stickyHeader(nav, win);
  assert.equal(nav.classList.contains('stuck'), false);
  win.scrollY = 40; update();
  assert.equal(nav.classList.contains('stuck'), true);
  assert.equal(win.listeners.scroll.length, 1);
});

test('every navigation and footer label has French and Arabic translations', async () => {
  const { translations } = await import('./helpers.mjs');
  for (const e of [...config.nav, ...config.footer]) assert.equal(translations(e.i18n, ['i18n.js']).length, 2, `${e.i18n} has FR and AR`);
  for (const key of ['gnav.label', 'gnav.menu', 'gnav.theme', 'gfoot.tag', 'gfoot.label', 'lang.label']) assert.equal(translations(key, ['i18n.js']).length, 2, `${key} has FR and AR`);
});
