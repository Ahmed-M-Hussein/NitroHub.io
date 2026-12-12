// US-22: Terms and Conditions page and trademark notice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { read, pages, textOf } from './helpers.mjs';

const text = textOf(read('terms.html'));
const config = JSON.parse(read('tools/layout.json'));

test('Terms have French and Arabic text for every marked passage', () => {
  let translations;
  runInNewContext(read('i18n-terms.js'), { NDI18N: { extend: (dicts) => { translations = dicts; } } });
  const keys = [...read('terms.html').matchAll(/data-i18n="(terms\.[^"]+)"/g)].map((match) => match[1]);
  keys.push('termsMeta.title', 'termsMeta.desc');
  for (const lang of ['fr', 'ar']) {
    for (const key of keys) assert.ok(translations[lang][key], `${lang}: ${key}`);
  }
  assert.match(read('terms.html'), /<script src="i18n\.js"><\/script><script src="i18n-terms\.js"><\/script>/);
});

test('Scenario: Terms state free and closed source', () => {
  assert.match(text, /NitroHub is free to use\. It is closed-source software\./);
});

test('Terms disclaim responsibility for how the app is used, within what the law allows', () => {
  assert.match(text, /We have no responsibility for how you or anyone else uses NitroHub/);
  assert.match(text, /not liable for any loss or damage/);
  assert.match(text, /"as is" and "as available"/);
  assert.match(text, /Nothing in these terms limits rights or liabilities that cannot be limited by law/);
});

test('Scenario: Trademark notice text and how to request removal', () => {
  assert.ok(text.includes('App names and logos are trademarks of their respective owners; NitroHub is not affiliated with or endorsed by them'));
  assert.match(text, /want it removed, open an issue/);
});

test('Approved terms are linked from every page footer', () => {
  assert.equal(config.footer.find((e) => e.id === 'terms').enabled, true);
  for (const p of pages()) {
    assert.match(read(p), /<a href="terms\.html"[^>]*data-i18n="gfoot\.terms">/, p);
    assert.match(read(p), /<a href="terms\.html#trademarks"/, p);
  }
});
