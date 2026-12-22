// US-6: download page with per-platform paths and the current desktop version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFacts, releaseBlockers } from '../tools/lib/facts.mjs';
import { loadFacts } from '../tools/sync-facts.mjs';
import { read, textOf } from './helpers.mjs';

const facts = loadFacts();
const page = read('download.html');
const card = (html, id) => html.match(new RegExp(`<article\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?</article>`))[0];
const openTag = (html) => html.match(/^<[^>]*>/)[0];
const ctaOf = (html) => html.match(/<a\b[^>]*class="(?:btn primary|store-badge)"[^>]*>/)[0];
const STORES = new Set(['ios', 'android']);
const TARGETS = [
  { target: 'iPhone/iPad', id: 'ios', fact: 'appStoreUrl' },
  { target: 'Android', id: 'android', fact: 'googlePlayUrl' },
  { target: 'Mac', id: 'mac', fact: 'macDownloadUrl' },
  { target: 'Windows', id: 'windows', fact: 'windowsDownloadUrl' },
];

test('click 1: every page, including the homepage, links to the download page from the shared navigation', () => {
  for (const p of ['index.html', 'features.html', 'marketplace.html', 'generator.html', 'download.html']) {
    assert.match(read(p).match(/<nav class="nav-links"[\s\S]*?<\/nav>/)[0], /<a href="download\.html"/, p);
  }
  assert.match(read('index.html'), /<a class="btn primary" href="download\.html" data-i18n="start\.dl">Download<\/a>/);
  assert.match(read('features.html'), /<a class="btn primary" href="download\.html" data-i18n="x\.st\.btn1">/);
});

for (const { target, id, fact } of TARGETS) {
  test(`Scenario Outline: ${target} is within two clicks of the homepage (configured destination)`, () => {
    // With every destination configured, the option on the download page opens it directly.
    const configured = { ...facts, windowsDownloadUrl: facts.releasesUrl + '/download/windows-agent-v1.0.0/NitroHub-Setup-win-x64.exe', appStoreUrl: 'https://apps.apple.com/app/id000', googlePlayUrl: 'https://play.google.com/store/apps/details?id=x' };
    const html = card(applyFacts(page, configured).text, id);
    assert.doesNotMatch(openTag(html), /\shidden\b/);
    const cta = ctaOf(html);
    assert.ok(cta.includes(`href="${configured[fact].replace(/&/g, '&amp;')}"`), `${target} opens ${configured[fact]}`);
    assert.match(cta, /rel="noopener"/);
    // And the committed page matches the current facts.
    const live = card(page, id);
    if (facts[fact]) assert.ok(ctaOf(live).includes(`href="${facts[fact]}"`), `${target} committed link`);
    else if (STORES.has(id)) {
      // A store not yet configured keeps its card, with the badge link hidden and a dimmed badge shown.
      assert.match(ctaOf(live), /\shidden\b/, `${target} badge link is hidden while its URL is unset`);
      assert.match(live, /class="store-badge is-off"/, `${target} shows a dimmed badge`);
    } else assert.match(ctaOf(live), /\shidden\b/, `${target} is hidden while its URL is unset`);
  });
}

test('Scenario: Desktop version and date are shown', () => {
  const html = applyFacts(page, { ...facts, macVersion: '1.8.0', macReleaseDate: '2026-11-20' }).text;
  const mac = card(html, 'mac');
  const version = mac.match(/<p class="dl-version"[^>]*>[\s\S]*?<\/p>/)[0];
  assert.doesNotMatch(openTag(version), /\shidden\b/);
  assert.match(textOf(version), /^Version 1\.8\.0 · released 2026-11-20$/);
});

test('a missing desktop version or date hides the whole version line, never a placeholder', () => {
  const html = applyFacts(page, { ...facts, windowsVersion: '1.8.0', windowsReleaseDate: '' }).text;
  const version = card(html, 'windows').match(/<p class="dl-version"[^>]*>/)[0];
  assert.match(version, /\shidden\b/);
});

test('Scenario: Store URL not yet configured', () => {
  const html = applyFacts(page, { ...facts, appStoreUrl: '' }).text;
  const ios = card(html, 'ios');
  assert.match(openTag(ios), /\shidden\b/, 'the App Store option is not rendered');
  assert.doesNotMatch(ctaOf(ios), /\shref=/, 'no App Store link');
  assert.ok(releaseBlockers({ ...facts, appStoreUrl: '' }).includes('App Store URL missing (OI-1)'));
});

test('the Android card offers the internal test to invited testers until the store link is set', () => {
  const android = card(page, 'android');
  assert.match(android, /<a class="btn dl-test" href="https:\/\/play\.google\.com\/apps\/internaltest\/\d+" rel="noopener"/);
  assert.match(textOf(android), /invited testers/);
  assert.match(read('download.css'), /a\.store-badge:not\(\[hidden\]\) ~ \.dl-test \{ display: none; \}/);
});

test('the download page shows no placeholder text and needs no JavaScript for its links', () => {
  assert.doesNotMatch(page, /TBD|coming soon|placeholder|lorem/i);
  assert.doesNotMatch(page, /<script>/, 'no inline script');
  for (const m of page.matchAll(/<a\b[^>]*href="https?:[^"]*"[^>]*>/g)) assert.match(m[0], /rel="noopener"/);
});
