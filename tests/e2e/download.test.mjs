// QA end-to-end tests, Sprint 1: US-6 download page, clicked through in a real browser.
// External destinations are answered by a local stub (no network); the test records the URL reached.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, serve, skipE2E } from './cdp.mjs';
import { makeSite, repo } from '../integration/site-copy.mjs';

const CONFIGURED = {
  releasesUrlConfirmed: true,
  appStoreUrl: 'https://apps.apple.com/app/nitrohub/id1234567890',
  googlePlayUrl: 'https://play.google.com/store/apps/details?id=io.nitrohub.app',
  macVersion: '1.8.0', macReleaseDate: '2026-11-20',
  windowsVersion: '1.7.2', windowsReleaseDate: '2026-11-18',
};
const committedFacts = JSON.parse(readFileSync(join(repo, 'site-facts.json'), 'utf8'));
let browser, live, configured, site;

before(async () => {
  if (skipE2E) return;
  site = makeSite();
  site.facts(CONFIGURED);
  const sync = site.run('sync-facts.mjs');
  if (sync.code !== 0) throw new Error(sync.all);
  [live, configured, browser] = await Promise.all([serve(), serve(site.dir), launch()]);
});
after(async () => { await browser?.close(); await live?.close(); await configured?.close(); site?.remove(); });

const TARGETS = [
  { target: 'iPhone/iPad', id: 'ios', destination: CONFIGURED.appStoreUrl },
  { target: 'Android', id: 'android', destination: CONFIGURED.googlePlayUrl },
  { target: 'Mac', id: 'mac', destination: committedFacts.releasesUrl },
  { target: 'Windows', id: 'windows', destination: committedFacts.releasesUrl },
];

for (const { target, id, destination } of TARGETS) {
  test(`US-6 Scenario Outline: ${target} is within two clicks of the homepage`, { skip: skipE2E }, async () => {
    const p = await browser.newPage();
    await p.stubExternal();
    await p.viewport(1280, 800);
    await p.goto(configured.url + 'index.html');
    await p.clickAndWait('#navlinks a[href="download.html"]'); // click 1: "Download"
    assert.match(await p.run(() => location.pathname), /\/download\.html$/);
    await p.clickAndWait(`#${id} a.btn`); // click 2: the platform option
    assert.equal(await p.run(() => location.href), destination, `${target} arrives at the configured destination`);
    assert.ok(p.external.includes(destination));
    await p.close();
  });
}

test('US-6: the homepage "Download" call to action also reaches the download page in one click', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  await p.goto(live.url + 'index.html');
  await p.clickAndWait('a.btn.primary[data-i18n="start.dl"]');
  assert.match(await p.run(() => location.pathname), /\/download\.html$/);
  await p.goto(live.url + 'features.html');
  await p.clickAndWait('a.btn.primary[data-i18n="x.st.btn1"]');
  assert.match(await p.run(() => location.pathname), /\/download\.html$/);
  await p.close();
});

test('US-6 Scenario: Desktop version and date are shown (Mac 1.8.0, 2026-11-20)', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  await p.goto(configured.url + 'download.html');
  const v = await p.run(() => ['mac', 'windows'].map((id) => { const e = document.querySelector(`#${id} .dl-version`); return e.offsetParent ? e.innerText.replace(/\s+/g, ' ').trim() : null; }));
  assert.deepEqual(v, ['Version 1.8.0 · released 2026-11-20', 'Version 1.7.2 · released 2026-11-18']);
  await p.close();
});

test('US-6 Scenario: Store URL not yet configured (committed site: no App Store or Google Play option or link)', { skip: skipE2E }, async () => {
  assert.equal(committedFacts.appStoreUrl, '', 'precondition: the App Store URL fact is empty');
  const p = await browser.newPage();
  await p.goto(live.url + 'download.html');
  const s = await p.run(() => ({
    shown: [...document.querySelectorAll('.dl-card')].filter((c) => c.offsetParent !== null).map((c) => c.id),
    unavailable: [...document.querySelectorAll('.dl-status')].filter((el) => el.offsetParent).length,
    publicDesktopLinks: [...document.querySelectorAll('#mac a, #windows a')].filter((el) => el.offsetParent).length,
    storeLinks: [...document.querySelectorAll('a')].filter((a) => /apps\.apple\.com|play\.google\.com/.test(a.href)).length,
    storeText: /App Store|Google Play/.test(document.body.innerText),
    versionText: /Version/.test(document.body.innerText),
    deadLinks: [...document.querySelectorAll('a')].filter((a) => a.offsetParent !== null && !a.getAttribute('href')).length,
  }));
  assert.deepEqual(s, { shown: ['mac', 'windows'], unavailable: 2, publicDesktopLinks: 0, storeLinks: 0, storeText: false, versionText: false, deadLinks: 0 });
  await p.close();
  const r = makeSite();
  try { assert.match(r.run('sync-facts.mjs', '--check').err, /Release blocker: App Store URL missing/); } finally { r.remove(); }
});

test('US-6: the download links work with JavaScript disabled (static HTML)', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  await p.send('Emulation.setScriptExecutionDisabled', { value: true });
  await p.goto(configured.url + 'download.html');
  const links = await p.send('Runtime.evaluate', { expression: '[...document.querySelectorAll(".dl-card a.btn")].map(a => a.offsetParent ? a.href : null).join("|")', returnByValue: true });
  assert.equal(links.result.value, [CONFIGURED.appStoreUrl, CONFIGURED.googlePlayUrl, committedFacts.releasesUrl, committedFacts.releasesUrl].join('|'));
  await p.close();
});

test('exploratory: download page at 320 px and 2560 px has no horizontal overflow and every option is visible', { skip: skipE2E }, async () => {
  const p = await browser.newPage();
  for (const width of [320, 2560]) {
    await p.viewport(width, 900);
    await p.goto(configured.url + 'download.html');
    const s = await p.run(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      cards: [...document.querySelectorAll('.dl-card a.btn')].map((a) => { const r = a.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= document.documentElement.clientWidth; }),
    }));
    assert.ok(s.overflow <= 0, `${width}px overflow ${s.overflow}`);
    assert.deepEqual(s.cards, [true, true, true, true], `${width}px buttons fit`);
  }
  await p.close();
});
