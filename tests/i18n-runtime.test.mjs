// DEF-6 (Sprint 1 carry-over): unit tests for the fact-placeholder logic in i18n.js. The browser
// script runs in a vm context with a minimal fake DOM; no browser is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import { read, root } from './helpers.mjs';

const source = read('i18n.js');

function node({ fact, i18n, attr, text = '', attrs = {} } = {}) {
  const dataset = {};
  if (fact) dataset.fact = fact;
  if (i18n) dataset.i18n = i18n;
  if (attr) dataset.i18nAttr = attr;
  const listeners = {};
  return {
    dataset, textContent: text, hidden: true, attrs: { ...attrs },
    getAttribute(name) { return this.attrs[name] ?? null; },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    addEventListener(type, fn) { listeners[type] = fn; },
    click() { listeners.click?.(); },
  };
}

/** Loads i18n.js against a fake page. `nodes` are the page elements; returns the window and nodes. */
function load(nodes, { saved = null, language = 'en-GB' } = {}) {
  const store = new Map(saved ? [['nd-lang', saved]] : []);
  const description = node({ attrs: { content: 'English description' } });
  const lang = node();
  const buttons = ['en', 'fr', 'ar'].map((l) => { const b = node(); b.dataset.lang = l; return b; });
  const events = [];
  const document = {
    title: 'English title',
    documentElement: { dataset: {}, lang: 'en', dir: 'ltr' },
    querySelectorAll(selector) {
      if (selector === '[data-fact]') return nodes.filter((n) => n.dataset.fact);
      if (selector === '[data-i18n]') return nodes.filter((n) => n.dataset.i18n);
      if (selector === '[data-i18n-attr]') return nodes.filter((n) => n.dataset.i18nAttr);
      if (selector === '.lang') return [lang];
      if (selector === '.lang button') return buttons;
      return [];
    },
    querySelector(selector) { return selector === 'meta[name="description"]' ? description : null; },
    dispatchEvent(e) { events.push(e); },
  };
  const window = {};
  const context = {
    window, document, navigator: { language },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
  };
  runInNewContext(source, context, { filename: resolve(root, 'i18n.js') });
  return { i18n: window.NDI18N, document, lang, buttons, events, store };
}

test('DEF-6: {fact.name} placeholders are filled from the facts stamped into the page', () => {
  const fact = node({ fact: 'maxComputers', text: '6' });
  const heading = node({ i18n: 'f4.t', text: '6 computers. One tablet.' });
  const { i18n } = load([fact, heading]);
  i18n.set('fr');
  assert.equal(heading.textContent, '6 ordinateurs. Une tablette.');
  i18n.set('ar');
  assert.equal(heading.textContent, '6 حواسيب. جهاز لوحي واحد.');
  // A data.js string without a translation in this dictionary falls back to its English key, with
  // the placeholder still filled (i18n-features.js adds the FR and AR text on the features page).
  assert.equal(i18n.t('Stay connected to up to {fact.maxComputers} computers.'), 'Stay connected to up to 6 computers.');
});

test('DEF-6: facts are read once, before any translation replaces the bound text', () => {
  const first = node({ fact: 'packCount', text: '50' });
  const again = node({ fact: 'packCount', text: '999' });
  const { i18n } = load([first, again]);
  assert.equal(i18n.t('{fact.packCount} packs'), '50 packs', 'the first stamped value wins');
  first.textContent = 'changed';
  assert.equal(i18n.t('{fact.packCount} packs'), '50 packs', 'later DOM changes do not alter the facts');
});

test('DEF-6: an unknown placeholder is left as written, and {var} values are substituted', () => {
  const { i18n } = load([]);
  assert.equal(i18n.t('{fact.nothing} here'), '{fact.nothing} here');
  assert.equal(i18n.t('packs.tiles', { n: 12 }), '12 tiles');
  assert.equal(i18n.t('no.such.key'), 'no.such.key');
});

test('DEF-6: English is captured from the page; language, direction and attributes follow the choice', () => {
  const fact = node({ fact: 'aiProviderCount', text: '19' });
  const item = node({ i18n: 'm7.3', text: '19 providers' });
  const img = node({ attr: 'alt=nav.home', attrs: { alt: 'Home' } });
  const { i18n, document, lang, buttons, events, store } = load([fact, item, img], { language: 'fr-FR' });
  assert.equal(lang.hidden, false, 'the language switch is shown on translated pages');
  assert.equal(i18n.lang, 'fr', 'browser language is used when nothing is saved');
  assert.equal(item.textContent, '19 fournisseurs');
  i18n.set('ar', true);
  assert.equal(document.documentElement.dir, 'rtl');
  assert.equal(store.get('nd-lang'), 'ar');
  assert.equal(events.at(-1).detail.lang, 'ar');
  buttons[0].click();
  assert.equal(item.textContent, '19 providers');
  assert.equal(document.documentElement.dir, 'ltr');
  assert.equal(img.attrs.alt, 'Home');
  i18n.set('xx');
  assert.equal(i18n.lang, 'en', 'unsupported languages fall back to English');
  i18n.extend({ fr: { 'x.new': 'Nouveau {fact.aiProviderCount}' } });
  i18n.set('fr');
  assert.equal(i18n.t('x.new'), 'Nouveau 19');
});

test('DEF-6: a saved language wins over the browser language', () => {
  const { i18n } = load([], { saved: 'ar', language: 'fr-FR' });
  assert.equal(i18n.lang, 'ar');
});
