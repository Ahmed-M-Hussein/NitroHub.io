// QA end-to-end tests, Sprint 3 ("Mac apps get packs"): the marketplace as a visitor sees it.
// - US-33: the category chips are the 13 BR-18 categories (no "Community", no "Gaming and chat"),
//   and every chip filters to the packs of that category.
// - US-42, US-43, US-44: the five wave 1 packs appear in the right category with the right
//   platform label; Final Cut Pro and iMovie say "Mac only" and never "Windows only".
// - The derived counts (55 packs, 31 with Mac) show on the marketplace and the home page.
// - CapCut is not offered. Each new pack's detail dialog renders its controls (the pack file
//   validates in the browser) without page errors.
// Skipped when no browser is installed. Every wait is bounded.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, serve, skipE2E } from './cdp.mjs';
import { repo } from '../integration/site-copy.mjs';

const catalog = JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8')).packs;
const MAC = catalog.filter((p) => p.platforms.includes('mac')).length;
const WAVE1 = {
  'Final Cut Pro': { category: 'Video editing', platform: 'Mac only', file: 'finalcutpro' },
  iMovie: { category: 'Video editing', platform: 'Mac only', file: 'imovie' },
  'Adobe After Effects': { category: 'Video editing', platform: 'Mac and Windows', file: 'aftereffects' },
  'Adobe Lightroom Classic': { category: 'Design and photo', platform: 'Mac and Windows', file: 'lightroomclassic' },
  'Affinity Photo': { category: 'Design and photo', platform: 'Mac and Windows', file: 'affinityphoto' },
};
const CATEGORIES = ['AI assistants', 'Audio and music', 'Browsers', 'Communication', 'Design and photo', 'Development', 'Game development and 3D',
  'Gaming', 'Notes and tasks', 'Office and documents', 'Streaming and media', 'System tools', 'Video editing'];

let browser, server;
const within = (p, ms = 10_000) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms).unref())]);
before(async () => { if (skipE2E) return; server = await serve(); browser = await launch(); }, { timeout: 60_000 });
after(async () => { await within(browser?.close()); await within(server?.close()); });

/** Polls a page expression until it is truthy (bounded). */
async function until(page, expr, ms = 10_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.eval(expr);
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for: ${expr}`);
    await sleep(50);
  }
}
const cards = () => [...document.querySelectorAll('#grid .mp-card')].map((c) => ({
  name: c.querySelector('h3').textContent, category: c.querySelector('.mp-sub').textContent,
  tags: [...c.querySelectorAll('.mp-tag')].map((t) => t.textContent),
}));
const count = () => document.querySelector('#count').textContent;

async function marketplace() {
  const p = await browser.newPage();
  await p.goto(server.url + 'marketplace.html');
  await until(p, `document.querySelectorAll('#grid .mp-card').length > 0`);
  return p;
}
async function clickButton(p, container, text) {
  await p.run((c, t) => { [...document.querySelectorAll(`${c} button`)].find((b) => b.textContent === t).setAttribute('data-qa', 'target'); }, container, text);
  await p.click(`${container} button[data-qa="target"]`);
  await p.run((c) => document.querySelector(`${c} [data-qa]`)?.removeAttribute('data-qa'), container);
}

test('US-33 (rendered): the category chips are All plus the 13 BR-18 categories; each chip filters to its packs', { skip: skipE2E, timeout: 120_000 }, async () => {
  const p = await marketplace();
  const chips = await p.run(() => [...document.querySelectorAll('#cats button')].map((b) => b.textContent));
  assert.equal(chips[0], 'All');
  assert.deepEqual(chips.slice(1).sort(), [...CATEGORIES].sort());
  assert.ok(!chips.includes('Community') && !chips.includes('Gaming and chat'));
  for (const c of CATEGORIES) {
    await clickButton(p, '#cats', c);
    const want = catalog.filter((x) => x.category === c).length;
    await until(p, `document.querySelector('#count').textContent === ${JSON.stringify(`${want} ${want === 1 ? 'pack' : 'packs'}`)}`);
    const shown = await p.run(cards);
    assert.ok(shown.length >= 2, `${c} shows ${shown.length}`);
    assert.ok(shown.every((s) => s.category === c), `${c} shows only its own packs`);
    assert.equal(await p.eval(`document.querySelector('#cats button[aria-pressed="true"]').textContent`), c);
  }
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('US-42/43/44 (rendered): the five wave 1 packs show in their category with the right platform label', { skip: skipE2E, timeout: 120_000 }, async () => {
  const p = await marketplace();
  assert.equal(await p.run(count), `${catalog.length} packs`);
  assert.ok(catalog.length >= 55, 'Sprint 3 left 55 packs; later sprints add more (derived)');
  const all = await p.run(cards);
  for (const [name, want] of Object.entries(WAVE1)) {
    const card = all.find((c) => c.name === name);
    assert.ok(card, `${name} is on the marketplace`);
    assert.equal(card.category, want.category, name);
    assert.ok(card.tags.includes(want.platform), `${name}: ${card.tags}`);
    assert.ok(card.tags.includes('Official'), name);
    assert.ok(!card.tags.includes('Windows only'), `${name} shows no "Windows only" note`);
  }
  // Platform filter: Mac shows every Mac pack (31 at the end of Sprint 3), including the two Mac-only packs; Windows hides them.
  await clickButton(p, '#platform', 'Mac');
  await until(p, `document.querySelector('#count').textContent === '${MAC} packs'`);
  assert.ok(MAC >= 31);
  const mac = (await p.run(cards)).map((c) => c.name);
  for (const name of Object.keys(WAVE1)) assert.ok(mac.includes(name), `${name} is listed for Mac`);
  await clickButton(p, '#platform', 'Windows');
  await until(p, `document.querySelector('#count').textContent === '${catalog.length - catalog.filter((x) => x.platforms.join() === 'mac').length} packs'`);
  const win = (await p.run(cards)).map((c) => c.name);
  assert.ok(!win.includes('Final Cut Pro') && !win.includes('iMovie'), 'Mac-only packs are not listed for Windows');
  assert.ok(win.includes('Adobe After Effects') && win.includes('Affinity Photo') && win.includes('Adobe Lightroom Classic'));
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('US-43 (rendered): CapCut is not offered; searching for it shows the empty state', { skip: skipE2E, timeout: 60_000 }, async () => {
  const p = await marketplace();
  await p.run(() => { const q = document.querySelector('#q'); q.value = 'capcut'; q.dispatchEvent(new Event('input')); });
  await until(p, `document.querySelector('#count').textContent === '0 packs'`);
  assert.equal(await p.eval(`document.querySelector('#empty').hidden`), false);
  // Search finds the new packs by name and by match name.
  for (const [q, name] of [['final cut', 'Final Cut Pro'], ['lightroom', 'Adobe Lightroom Classic'], ['affinity', 'Affinity Photo'], ['after effects', 'Adobe After Effects'], ['imovie', 'iMovie']]) {
    await p.run((v) => { const i = document.querySelector('#q'); i.value = v; i.dispatchEvent(new Event('input')); }, q);
    await until(p, `[...document.querySelectorAll('#grid .mp-card h3')].some((h) => h.textContent === ${JSON.stringify(name)})`);
  }
  await p.close();
});

test('US-42/43/44 (rendered): each wave 1 detail dialog validates the pack and renders its controls', { skip: skipE2E, timeout: 120_000 }, async () => {
  for (const [name, want] of Object.entries(WAVE1)) {
    const p = await browser.newPage();
    await p.goto(`${server.url}marketplace.html?pack=${want.file}`);
    await until(p, `document.querySelector('#detail').open && document.querySelectorAll('#dTiles .mp-tile').length > 0 || /unavailable/.test(document.querySelector('#dTiles').textContent)`);
    const d = await p.run(() => ({
      title: document.querySelector('#dTitle').textContent, meta: document.querySelector('#dMeta').textContent,
      tiles: document.querySelectorAll('#dTiles > .mp-tile').length, text: document.querySelector('#dTiles').textContent,
      install: document.querySelector('#dInstall').getAttribute('href'),
    }));
    assert.equal(d.title, name);
    assert.doesNotMatch(d.text, /Preview unavailable/, `${name} preview renders`);
    assert.ok(d.tiles >= 8, `${name} shows ${d.tiles} top-level tiles`);
    assert.match(d.meta, new RegExp(`^${want.category} · ${want.platform} · by NitroHub \\(official\\)$`));
    assert.match(d.install, new RegExp(`^nitrohub://install\\?pack=${want.file}&sha256=[0-9a-f]{64}$`));
    assert.deepEqual(p.errors, [], name);
    await p.close();
  }
});

test('Derived counts (rendered): the home page shows 55 packs in EN, FR and AR', { skip: skipE2E, timeout: 90_000 }, async () => {
  for (const lang of ['en', 'fr', 'ar']) {
    const p = await browser.newPage();
    await p.beforeLoad(`try { localStorage.setItem('nd-lang', ${JSON.stringify(lang)}); } catch (e) {}`);
    await p.goto(server.url + 'index.html');
    const text = await until(p, `document.querySelector('[data-i18n="packs.sub"]')?.textContent`);
    assert.match(text, new RegExp(`(^|\\D)${catalog.length}(\\D|$)`), `[${lang}] ${text}`);
    assert.doesNotMatch(text, /(^|\D)50(\D|$)/, `[${lang}] ${text}`);
    await p.close();
  }
});
