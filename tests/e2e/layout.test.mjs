// QA end-to-end tests, Sprint 1: US-5 shared navigation and footer, checked in a real browser
// (rendered links, aria-current, link targets, and keyboard use at a 320 px viewport).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, serve, skipE2E } from './cdp.mjs';

const PAGES = ['index.html', 'features.html', 'marketplace.html', 'generator.html', 'download.html', 'support.html'];
let browser, server;
before(async () => { if (skipE2E) return; server = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await server?.close(); });

const layoutOf = () => {
  const links = (sel) => [...document.querySelectorAll(sel)].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href'), rel: a.getAttribute('rel'), current: a.getAttribute('aria-current') }));
  return { nav: links('#navlinks a'), brand: links('header.nav a.brand'), footer: links('footer.site-foot a'), currentCount: document.querySelectorAll('header.nav [aria-current="page"]').length };
};

test('US-5 Scenario: Identical navigation and footer, with aria-current on the current page (rendered)', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  let ref;
  for (const page of PAGES) {
    await p.goto(server.url + page);
    const l = await p.run(layoutOf);
    const strip = (xs) => xs.map(({ current, ...x }) => x);
    if (!ref) ref = l;
    assert.deepEqual(strip(l.nav), strip(ref.nav), `${page} navigation`);
    assert.deepEqual(strip(l.footer), strip(ref.footer), `${page} footer`);
    assert.equal(l.currentCount, 1, `${page} has one current link`);
    const current = [...l.brand, ...l.nav].find((x) => x.current === 'page');
    assert.equal(current.href, page === 'index.html' ? './' : page, `${page} marks itself`);
  }
  assert.deepEqual(ref.nav.map((x) => x.text), ['Features', 'Download', 'Packs', 'Generator', 'Support', 'FAQ']);
  for (const f of ref.footer.filter((x) => /^https?:/.test(x.href))) assert.equal(f.rel, 'noopener', `${f.href} has rel=noopener`);
  await p.close();
});

test('US-5 Scenario: Entry for a page that does not exist yet (no Changelog link, no broken link)', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  const targets = new Set();
  for (const page of PAGES) {
    await p.goto(server.url + page);
    const l = await p.run(layoutOf);
    for (const x of [...l.nav, ...l.footer]) {
      assert.doesNotMatch(x.text, /changelog/i, `${page}: ${x.text}`);
      assert.ok(x.href, `${page}: "${x.text}" has a target`);
      if (!/^https?:/.test(x.href)) targets.add(x.href);
    }
  }
  for (const href of targets) {
    const [file, anchor] = href.split('#');
    const res = await fetch(new URL(file || './', server.url));
    assert.equal(res.status, 200, `${href} resolves`);
    if (anchor) assert.match(await res.text(), new RegExp(`id="${anchor}"`), `${href} anchor exists`);
  }
  await p.close();
});

test('US-5 Scenario: Narrow screen and keyboard use (320 px, Tab through the menu, Escape closes it)', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  await p.viewport(320, 640);
  for (const page of PAGES) {
    await p.goto(server.url + page);
    const state = await p.run(() => {
      const b = document.getElementById('burger');
      const r = b.getBoundingClientRect();
      return { burger: getComputedStyle(b).display !== 'none' && r.right <= innerWidth, menu: getComputedStyle(document.getElementById('navlinks')).display, entries: document.querySelectorAll('#navlinks a').length };
    });
    assert.ok(state.burger, `${page}: menu button visible inside 320 px`);
    assert.equal(state.menu, 'none', `${page}: menu starts closed`);
    // Reach the menu button with the keyboard and open it.
    let focused = '';
    for (let i = 0; i < 6 && focused !== 'burger'; i++) { await p.key('Tab'); focused = await p.run(() => document.activeElement.id); }
    assert.equal(focused, 'burger', `${page}: menu button reachable with Tab`);
    await p.key('Enter');
    assert.equal(await p.run(() => document.getElementById('burger').getAttribute('aria-expanded')), 'true', `${page}: Enter opens the menu`);
    // Every entry receives focus in order, is inside the viewport and shows a visible focus indicator.
    for (let i = 0; i < state.entries; i++) {
      await p.key('Tab');
      const f = await p.run(() => {
        const a = document.activeElement, cs = getComputedStyle(a), r = a.getBoundingClientRect();
        return { inMenu: !!a.closest('#navlinks'), text: a.textContent.trim(), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, focusVisible: a.matches(':focus-visible'), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > 0 };
      });
      assert.ok(f.inMenu, `${page}: Tab ${i + 1} stays in the menu (${f.text})`);
      assert.ok(f.focusVisible && f.outline, `${page}: "${f.text}" shows visible focus`);
      assert.ok(f.inView, `${page}: "${f.text}" is on screen at 320 px`);
    }
    await p.key('Escape');
    const closed = await p.run(() => ({ expanded: document.getElementById('burger').getAttribute('aria-expanded'), display: getComputedStyle(document.getElementById('navlinks')).display, focus: document.activeElement.id }));
    assert.deepEqual(closed, { expanded: 'false', display: 'none', focus: 'burger' }, `${page}: Escape closes the menu and returns focus`);
    const overflow = await p.run(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, `${page}: no horizontal scrolling at 320 px (overflow ${overflow}px)`);
  }
  await p.close();
});

test('US-5: choosing a menu link at 320 px navigates and the menu is closed on the new page', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  await p.viewport(320, 640);
  await p.goto(server.url + 'index.html');
  await p.click('#burger');
  await p.clickAndWait('#navlinks a[href="download.html"]');
  assert.match(await p.run(() => location.pathname), /download\.html$/);
  assert.equal(await p.run(() => document.getElementById('burger').getAttribute('aria-expanded')), 'false');
  await p.close();
});
