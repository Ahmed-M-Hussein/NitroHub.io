// End-to-end tests, Sprint 4 ("Wave 1 complete; wave 2 starts"): the marketplace as a visitor sees it.
// - US-45: Pixelmator Pro (Mac only) and GIMP (Mac and Windows) in Design and photo.
// - US-68, US-70: Safari, Keynote, Xcode and Logic Pro, Mac only, in their BR-18 categories.
// - Each new pack's detail dialog validates the pack file in the browser and renders its controls.
// - The Mac filter count equals the catalogue's Mac packs (the count the feature guide shows, US-46).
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
const SPRINT4 = {
  'Pixelmator Pro': { category: 'Design and photo', platform: 'Mac only', file: 'pixelmatorpro', story: 'US-45' },
  GIMP: { category: 'Design and photo', platform: 'Mac and Windows', file: 'gimp', story: 'US-45' },
  Safari: { category: 'Browsers', platform: 'Mac only', file: 'safari', story: 'US-68' },
  Keynote: { category: 'Office and documents', platform: 'Mac only', file: 'keynote', story: 'US-68' },
  Xcode: { category: 'Development', platform: 'Mac only', file: 'xcode', story: 'US-70' },
  'Logic Pro': { category: 'Audio and music', platform: 'Mac only', file: 'logicpro', story: 'US-70' },
};

let browser, server;
const within = (p, ms = 10_000) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms).unref())]);
before(async () => { if (skipE2E) return; server = await serve(); browser = await launch(); }, { timeout: 60_000 });
after(async () => { await within(browser?.close()); await within(server?.close()); });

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

test('US-45, US-68, US-70 (rendered): the six new packs show in their category with the right platform label; the Mac filter shows every Mac pack', { skip: skipE2E, timeout: 120_000 }, async () => {
  const p = await browser.newPage();
  await p.goto(server.url + 'marketplace.html');
  await until(p, `document.querySelectorAll('#grid .mp-card').length > 0`);
  assert.equal(await p.eval(`document.querySelector('#count').textContent`), `${catalog.length} packs`);
  const all = await p.run(cards);
  for (const [name, want] of Object.entries(SPRINT4)) {
    const card = all.find((c) => c.name === name);
    assert.ok(card, `${want.story} ${name} is on the marketplace`);
    assert.equal(card.category, want.category, name);
    assert.ok(card.tags.includes(want.platform), `${name}: ${card.tags}`);
    assert.ok(!card.tags.includes('Windows only'), `${name} shows no "Windows only" note`);
  }
  await p.run(() => { [...document.querySelectorAll('#platform button')].find((b) => b.textContent === 'Mac').setAttribute('data-qa', 'target'); });
  await p.click('#platform button[data-qa="target"]');
  await until(p, `document.querySelector('#count').textContent === '${MAC} packs'`);
  const mac = (await p.run(cards)).map((c) => c.name);
  for (const name of Object.keys(SPRINT4)) assert.ok(mac.includes(name), `${name} is listed for Mac`);
  assert.deepEqual(p.errors, []);
  await p.close();
});

test('US-45, US-68, US-70 (rendered): each new detail dialog validates the pack and renders its controls', { skip: skipE2E, timeout: 120_000 }, async () => {
  for (const [name, want] of Object.entries(SPRINT4)) {
    const p = await browser.newPage();
    await p.goto(`${server.url}marketplace.html?pack=${want.file}`);
    await until(p, `document.querySelector('#detail').open && document.querySelectorAll('#dTiles .mp-tile').length > 0 || /unavailable/.test(document.querySelector('#dTiles').textContent)`);
    const d = await p.run(() => ({
      title: document.querySelector('#dTitle').textContent, meta: document.querySelector('#dMeta').textContent,
      tiles: document.querySelectorAll('#dTiles > .mp-tile').length, text: document.querySelector('#dTiles').textContent,
    }));
    assert.equal(d.title, name);
    assert.doesNotMatch(d.text, /Preview unavailable/, `${name} preview renders`);
    assert.ok(d.tiles >= 8, `${name} shows ${d.tiles} top-level tiles`);
    assert.match(d.meta, new RegExp(`^${want.category} · ${want.platform} · by NitroHub \\(official\\)$`));
    assert.deepEqual(p.errors, [], name);
    await p.close();
  }
});
