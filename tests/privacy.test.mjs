// US-21: Privacy Policy page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { read, pages, textOf } from './helpers.mjs';

const html = read('privacy.html');
const config = JSON.parse(read('tools/layout.json'));

test('Privacy page has French and Arabic text for every marked passage', () => {
  let translations;
  runInNewContext(read('i18n-privacy.js'), { NDI18N: { extend: (dicts) => { translations = dicts; } } });
  const keys = [...html.matchAll(/data-i18n="(privacy\.[^"]+)"/g)].map((match) => match[1]);
  keys.push('privacyMeta.title', 'privacyMeta.desc');
  for (const lang of ['fr', 'ar']) {
    for (const key of keys) assert.ok(translations[lang][key], `${lang}: ${key}`);
  }
  assert.match(html, /<script src="i18n\.js"><\/script><script src="i18n-privacy\.js"><\/script>/);
  assert.match(html, /<script src="download\.js"><\/script>/, 'theme button works');
});

test('Privacy page states that there is no account and no tracking', () => {
  assert.match(textOf(html), /There is no NitroHub account/);
  assert.match(textOf(html), /no advertising, no analytics and no tracking/);
});

test('Privacy Policy is linked from every page footer', () => {
  assert.equal(config.footer.find((e) => e.id === 'privacy').enabled, true);
  for (const p of pages()) assert.match(read(p), /<a href="privacy\.html"[^>]*data-i18n="gfoot\.privacy">/, p);
});
