// QA end-to-end tests, Sprint 2: the carry-over content fixes DEF-1 (computer count bound to
// maxComputers) and DEF-5 (mobile app card names phones), checked on the rendered DOM in English,
// French and Arabic. These automate the developer's manual DoD 3 checks in sprint-2-report.md
// section 6. Skipped when no browser is installed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { launch, serve, skipE2E } from './cdp.mjs';
import { makeSite, repo } from '../integration/site-copy.mjs';

const LANGS = ['en', 'fr', 'ar'];
const COMPUTER_KEYS = { 'index.html': ['f4.t', 'b5.p'], 'features.html': ['x.a.lede'] };
const WORD_FOUR = /\bfour\b|\bquatre\b|أربع/i;
let browser, committed, changed, site;

before(async () => {
  if (skipE2E) return;
  site = makeSite();
  cpSync(join(repo, 'assets'), site.path('assets'), { recursive: true });
  site.facts({ maxComputers: 6 });
  assert.equal(site.run('sync-facts.mjs').code, 0);
  committed = await serve();
  changed = await serve(site.dir);
  browser = await launch();
}, { timeout: 60_000 });
// The CDP driver has no per-call timeout; never let cleanup hang the run (a lost reply was seen once under load).
const within = (p, ms = 10_000) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms).unref())]);
after(async () => { await within(browser?.close()); await within(committed?.close()); await within(changed?.close()); site?.remove(); });

async function read(server, page, lang, fn, arg) {
  const p = await browser.newPage();
  await p.beforeLoad(`try { localStorage.setItem('nd-lang', ${JSON.stringify(lang)}); } catch (e) {}`);
  await p.goto(server.url + page);
  const out = await p.run(fn, arg);
  await p.close();
  return out;
}
const keyTexts = (keys) => keys.map((k) => ({ key: k, text: document.querySelector(`[data-i18n="${k}"]`)?.textContent.replace(/\s+/g, ' ').trim() ?? null }));

test('DEF-1 (rendered): every "up to N computers" line shows maxComputers in EN, FR and AR, before and after a fact change', { skip: skipE2E, timeout: 120_000 }, async () => {
  for (const [server, n] of [[() => committed, '4'], [() => changed, '6']]) {
    for (const lang of LANGS) {
      for (const [page, keys] of Object.entries(COMPUTER_KEYS)) {
        const texts = await read(server(), page, lang, keyTexts, keys);
        for (const { key, text } of texts) {
          assert.ok(text, `${page} [${lang}] ${key} is present`);
          assert.match(text, new RegExp(`(^|\\D)${n}(\\D|$)`), `${page} [${lang}] ${key}: "${text}"`);
          assert.doesNotMatch(text, WORD_FOUR, `${page} [${lang}] ${key}: "${text}"`);
          if (n === '6') assert.doesNotMatch(text, /(^|\D)4(\D|$)/, `${page} [${lang}] ${key} still shows 4: "${text}"`);
        }
      }
      // The feature card built by data.js ("Stay connected to up to N computers").
      const body = await read(server(), 'features.html', lang, () => document.body.innerText);
      assert.doesNotMatch(body, /up to four computers|jusqu'à quatre|أربعة حواسيب/i, `features.html [${lang}]`);
      if (n === '6') assert.doesNotMatch(body, /up to 4 computers|jusqu'à 4 ordinateurs/i, `features.html [${lang}]`);
      if (n === '6' && lang === 'en') assert.match(body, /up to 6 computers/i);
    }
  }
});

test('DEF-5 (rendered): the features page mobile app card names iPhone, iPad and Android in EN, FR and AR', { skip: skipE2E, timeout: 120_000 }, async () => {
  const titles = { en: 'iPhone, iPad & Android', fr: 'iPhone, iPad et Android', ar: 'iPhone وiPad وAndroid' };
  for (const lang of LANGS) {
    const body = await read(committed, 'features.html', lang, () => document.body.innerText);
    assert.ok(body.toLowerCase().includes(titles[lang].toLowerCase()), `features.html [${lang}] shows "${titles[lang]}"`);
    assert.doesNotMatch(body, /iPad & Android\s*\n\s*Your personal control surface\s*\n\s*Use your tablet/, `features.html [${lang}]`);
  }
});
