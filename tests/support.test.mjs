// US-23: Support page that points visitors to GitHub Issues in the site repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { read, pages, textOf } from './helpers.mjs';
import { loadFacts } from '../tools/sync-facts.mjs';

const html = read('support.html');
const config = JSON.parse(read('tools/layout.json'));

test('Support page has French and Arabic text for every marked passage', () => {
  let translations;
  runInNewContext(read('i18n-support.js'), { NDI18N: { extend: (dicts) => { translations = dicts; } } });
  const keys = [...html.matchAll(/data-i18n="(support\.[^"]+)"/g)].map((match) => match[1]);
  keys.push('supportMeta.title', 'supportMeta.desc');
  for (const lang of ['fr', 'ar']) {
    for (const key of keys) assert.ok(translations[lang][key], `${lang}: ${key}`);
  }
  assert.match(html, /<script src="i18n\.js"><\/script><script src="i18n-support\.js"><\/script>/);
});

test('Scenario: Support buttons open GitHub Issues in the site repository', () => {
  const repo = loadFacts().siteRepoUrl;
  assert.ok(html.includes(`<a class="btn primary" href="${repo}/issues/new" rel="noopener" data-i18n="support.new">`));
  assert.ok(html.includes(`<a class="btn" href="${repo}/issues" rel="noopener" data-i18n="support.browse">`));
});

test('Support page loads the theme script so the theme button works', () => {
  assert.match(html, /<script src="download\.js"><\/script>/);
  assert.match(read('download.js'), /getElementById\("themeBtn"\)/);
});

test('Support page warns that issues are public', () => {
  assert.match(textOf(html), /Issues are public\. Do not include passwords, keys, personal information/);
});

test('Support is linked from every page header and footer', () => {
  assert.equal(config.nav.find((e) => e.id === 'support').enabled, true);
  assert.equal(config.footer.find((e) => e.id === 'help').enabled, true);
  for (const p of pages()) {
    assert.match(read(p), /<a href="support\.html"[^>]*data-i18n="gnav\.support">/, p);
    assert.match(read(p), /<a href="support\.html"[^>]*data-i18n="gfoot\.help">/, p);
  }
});
