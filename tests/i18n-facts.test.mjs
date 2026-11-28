// US-2: translated strings use {fact.name} placeholders instead of typed numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFacts } from '../tools/sync-facts.mjs';
import { read, translations, i18nElements } from './helpers.mjs';

const facts = loadFacts();
const translatedPages = ['index.html', 'features.html'];

test('every {fact.name} placeholder in the dictionaries names a known fact', () => {
  for (const file of ['i18n.js', 'i18n-features.js']) {
    for (const m of read(file).matchAll(/\{fact\.(\w+)\}/g)) assert.ok(Object.hasOwn(facts, m[1]), `${file}: unknown fact ${m[1]}`);
  }
});

test('a translated string whose English text binds a fact uses the placeholder in FR and AR', () => {
  let checked = 0;
  for (const page of translatedPages) {
    for (const el of i18nElements(read(page))) {
      const bound = [...el.inner.matchAll(/data-fact="(\w+)"/g)].map((m) => m[1]);
      if (!bound.length) continue;
      const values = translations(el.key);
      assert.ok(values.length >= 2, `${page}: ${el.key} has FR and AR translations`);
      for (const v of values) for (const f of bound) assert.ok(v.includes(`{fact.${f}}`), `${el.key} translation "${v}" should use {fact.${f}}`);
      checked++;
    }
  }
  assert.ok(checked >= 5, `expected several fact-bound translated strings, found ${checked}`);
});

test('placeholders used in the dictionaries are bound somewhere on a translated page', () => {
  const bound = new Set(translatedPages.flatMap((p) => [...read(p).matchAll(/data-fact="(\w+)"/g)].map((m) => m[1])));
  for (const m of read('i18n.js').matchAll(/\{fact\.(\w+)\}/g)) assert.ok(bound.has(m[1]), `{fact.${m[1]}} has no data-fact element to read from`);
});
