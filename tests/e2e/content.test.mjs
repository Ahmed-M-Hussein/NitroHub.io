// QA end-to-end tests, Sprint 1: US-1 and US-3 (plus US-2 facts in translations) checked in a real
// browser, on the rendered DOM in English, French and Arabic. Skipped when no browser is installed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, serve, skipE2E } from './cdp.mjs';
import { makeSite, repo } from '../integration/site-copy.mjs';

const PAGES = ['index.html', 'features.html', 'marketplace.html', 'generator.html', 'download.html'];
const TRANSLATED = ['index.html', 'features.html'];
const LANGS = ['en', 'fr', 'ar'];
const allowlist = JSON.parse(readFileSync(join(repo, 'tools', 'old-name-allowlist.json'), 'utf8'));
const facts = JSON.parse(readFileSync(join(repo, 'site-facts.json'), 'utf8'));
let browser, server;

before(async () => { if (skipE2E) return; server = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await server?.close(); });

/** Opens a page with the language preference stored, as a returning visitor would have it. */
async function open(page, lang = 'en', base = server.url) {
  const p = await browser.newPage();
  await p.beforeLoad(`try { localStorage.setItem('nd-lang', ${JSON.stringify(lang)}); } catch (e) {}`);
  await p.goto(base + page);
  return p;
}

/** Everything a visitor can read or follow: text, title, description, link texts, headings and hrefs. */
const snapshot = () => ({
  lang: document.documentElement.lang,
  text: document.body.innerText,
  title: document.title,
  description: document.querySelector('meta[name="description"]')?.content ?? '',
  og: [...document.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map((m) => m.content).join('\n'),
  links: [...document.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href') ?? '', hidden: !a.offsetParent && getComputedStyle(a).position !== 'fixed' })),
  headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,button,summary')].map((h) => h.textContent.trim()),
});

test('US-1 Scenario: No unintended old-name references remain (rendered pages, all languages)', { skip: skipE2E }, async () => {
  for (const lang of LANGS) {
    for (const page of PAGES) {
      const p = await open(page, lang);
      const s = await p.run(snapshot);
      await p.close();
      const where = `${page} [${lang}]`;
      for (const field of ['text', 'title', 'description', 'og']) assert.doesNotMatch(s[field], /nitrodeck/i, `${where} ${field}`);
      for (const l of s.links) assert.doesNotMatch(l.text, /nitrodeck/i, `${where} link text "${l.text}"`);
      for (const h of s.headings) assert.doesNotMatch(h, /nitrodeck/i, `${where} heading "${h}"`);
      for (const l of s.links.filter((x) => /nitrodeck/i.test(x.href))) {
        const entry = allowlist.entries.find((e) => l.href.toLowerCase().includes(e.match.toLowerCase()) && !e.file);
        assert.ok(entry?.reason, `${where}: link ${l.href} is on the allowlist with a reason`);
      }
    }
  }
});

test('US-1 Scenario: Release link pending OI-1 (every Download / releases link leads to the one configured URL)', { skip: skipE2E }, async () => {
  const entry = allowlist.entries.find((e) => facts.releasesUrl.toLowerCase().includes(e.match.toLowerCase()));
  assert.equal(entry?.status, 'pending OI-1');
  const seen = new Set();
  for (const page of PAGES) {
    const p = await open(page);
    const links = await p.run(() => [...document.querySelectorAll('a')]
      .filter((a) => /download|releases|télécharger|تنزيل|تحميل/i.test(a.textContent) || /releases/.test(a.getAttribute('href') ?? ''))
      .filter((a) => !a.hasAttribute('download') && a.offsetParent !== null)
      .map((a) => ({ text: a.textContent.trim(), href: a.href })));
    await p.close();
    for (const l of links) {
      const ok = l.href === new URL('download.html', server.url).href || l.href === facts.releasesUrl || (facts.macDownloadUrl && l.href === facts.macDownloadUrl)
        || [facts.appStoreUrl, facts.googlePlayUrl].some((u) => u && l.href === u);
      assert.ok(ok, `${page}: "${l.text}" goes to ${l.href}, not the download page, the configured releases URL, the Mac installer URL or a store URL`);
      seen.add(l.href);
    }
  }
  // The download page sends Windows visitors to the configured releases URL once it is confirmed,
  // and Mac visitors straight to the Mac installer once its URL is set.
  if (facts.releasesUrlConfirmed === true) assert.ok(seen.has(facts.releasesUrl), 'the releases URL is reachable');
  if (facts.macDownloadUrl) assert.ok(seen.has(facts.macDownloadUrl), 'the Mac installer URL is reachable');
  assert.ok(seen.has(new URL('download.html', server.url).href), 'Download links reach the download page');
});

test('US-1 Scenario: Old name in translated strings (FR and AR homepage and features page)', { skip: skipE2E }, async () => {
  for (const lang of ['fr', 'ar']) {
    for (const page of TRANSLATED) {
      const p = await open(page, lang);
      const s = await p.run(snapshot);
      await p.close();
      assert.equal(s.lang, lang, `${page} switched to ${lang}`);
      assert.doesNotMatch(s.text + s.title + s.description, /nitrodeck/i, `${page} [${lang}]`);
      assert.match(s.text, /NitroHub/, `${page} [${lang}] uses the NitroHub name`);
    }
  }
});

test('US-3 Scenario: Windows AI claim matches the feature guide (EN, FR, AR, rendered)', { skip: skipE2E }, async () => {
  const AI = /\bAI\b|\bIA\b|الذكاء الاصطناعي|assistant|مساعد/i;
  for (const lang of LANGS) {
    for (const page of TRANSLATED) {
      const p = await open(page, lang);
      const texts = await p.run(() => [...document.querySelectorAll('p,li,small,span,h3,h4,td,figcaption')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      const winLine = await p.run(() => document.querySelector('[data-i18n="os.win"]')?.textContent ?? null);
      await p.close();
      if (winLine !== null) assert.doesNotMatch(winLine, AI, `${page} [${lang}] Windows companion description`);
      // Any clause that talks about Windows must not attribute AI setup to it.
      for (const t of texts) {
        for (const clause of t.split(/[;.؛:]/)) {
          if (/windows/i.test(clause) && !/\bmac/i.test(clause)) assert.doesNotMatch(clause, AI, `${page} [${lang}]: "${clause.trim()}"`);
        }
      }
    }
  }
});

test('US-3 Scenario: Supported devices include phones (hero platform line, EN, FR, AR)', { skip: skipE2E }, async () => {
  const expected = {
    en: ['iPhone', 'iPad', 'Android phone', 'Android tablet', 'Mac', 'Windows PC'],
    fr: ['iPhone', 'iPad', 'Téléphone Android', 'Tablette Android', 'Mac', 'PC Windows'],
    ar: ['iPhone', 'iPad', 'هاتف Android', 'جهاز Android لوحي', 'Mac', 'كمبيوتر Windows'],
  };
  for (const lang of LANGS) {
    const p = await open('index.html', lang);
    const line = await p.run(() => { const e = document.querySelector('[data-i18n="hero.platforms"]'); return e && e.offsetParent !== null ? e.textContent : null; });
    const lede = await p.run(() => document.querySelector('[data-i18n="hero.lede"]').textContent);
    await p.close();
    assert.ok(line, `visible platform line [${lang}]`);
    assert.deepEqual(line.split(' · ').map((x) => x.trim()).sort(), [...expected[lang]].sort(), `[${lang}] ${line}`);
    assert.match(lede, /iPhone/, `[${lang}] hero lede names phones`);
  }
});

test('US-2: a changed fact reaches the French and Arabic pages after one sync ({fact.x} placeholders)', { skip: skipE2E }, async () => {
  const site = makeSite();
  try {
    site.facts({ aiProviderCount: 23, tileTypeCount: 17 });
    assert.equal(site.run('sync-facts.mjs').code, 0);
    const copy = await serve(site.dir);
    try {
      // Translated elements whose English text binds one of the changed facts.
      const html = site.read('index.html');
      const bound = [...html.matchAll(/<([a-z0-9]+)[^>]*\sdata-i18n="([^"]+)"[^>]*>((?:(?!<\/\1>)[\s\S])*?data-fact="(aiProviderCount|tileTypeCount)"[\s\S]*?)<\/\1>/g)]
        .map((m) => ({ key: m[2], fact: m[4] }));
      assert.ok(bound.length >= 3, `found ${bound.length} fact-bound translated elements`);
      const want = { aiProviderCount: '23', tileTypeCount: '17' };
      for (const lang of LANGS) {
        const p = await open('index.html', lang, copy.url);
        const got = await p.run((keys) => keys.map((k) => document.querySelector(`[data-i18n="${k}"]`)?.textContent ?? ''), bound.map((b) => b.key));
        const text = await p.run(() => document.body.innerText);
        await p.close();
        bound.forEach((b, i) => {
          assert.match(got[i], new RegExp(`(^|\\D)${want[b.fact]}(\\D|$)`), `[${lang}] ${b.key} shows the new ${b.fact}: "${got[i]}"`);
          assert.doesNotMatch(got[i], /(^|\D)(19|16)(\D|$)/, `[${lang}] ${b.key} has no stale value: "${got[i]}"`);
        });
        assert.doesNotMatch(text, /\{fact\./, `[${lang}] no raw placeholder`);
      }
    } finally { await copy.close(); }
  } finally { site.remove(); }
});
