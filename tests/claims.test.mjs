// US-3: correct contradictory platform and count claims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFacts } from '../tools/sync-facts.mjs';
import { findUnboundCounts } from '../tools/lib/facts.mjs';
import { read, pages, translations, i18nElements, textOf } from './helpers.mjs';

const AI = /\bAI\b|\bIA\b|الذكاء الاصطناعي|assistant|مساعد/i;
const facts = loadFacts();

test('Scenario: Windows AI claim matches the feature guide (EN, FR, AR)', () => {
  assert.match(read('docs/feature-guide.md'), /Windows has no managed AI runner/);
  const home = read('index.html');
  const win = i18nElements(home).find((e) => e.key === 'os.win');
  assert.doesNotMatch(textOf(win.inner), AI);
  const fr = translations('os.win');
  assert.equal(fr.length, 2);
  for (const t of fr) assert.doesNotMatch(t, AI);
  // The companion section shows the Windows app; it must not present an AI setup screen or text.
  assert.doesNotMatch(home, /agent-windows-ai\.jpg|data-i18n="comp\.(t2|d2)"/);
  const companion = home.match(/<section id="companion">[\s\S]*?<\/section>/)[0];
  for (const el of i18nElements(companion)) {
    if (el.key === 'os.mac') continue; // The Mac line may mention managed AI; it is Mac-only.
    assert.doesNotMatch(textOf(el.inner), AI, `${el.key} must not claim AI setup on the Windows companion`);
    for (const t of translations(el.key)) assert.doesNotMatch(t, AI, `${el.key} translation`);
  }
});

test('Scenario: Supported devices include phones', () => {
  const expected = String(facts.supportedDevices).split(/,\s*/);
  assert.deepEqual([...expected].sort(), ['Android phone', 'Android tablet', 'Mac', 'Windows PC', 'iPad', 'iPhone'].sort());
  const line = i18nElements(read('index.html')).find((e) => e.key === 'hero.platforms');
  assert.deepEqual(textOf(line.inner).split(' · ').sort(), [...expected].sort());
  for (const t of translations('hero.platforms')) {
    const parts = t.split(' · ');
    assert.equal(parts.length, 6, `"${t}" lists six devices`);
    for (const d of ['iPhone', 'iPad', 'Mac', 'Windows']) assert.ok(parts.some((p) => p.includes(d)), `"${t}" lists ${d}`);
    assert.equal(parts.filter((p) => p.includes('Android')).length, 2, `"${t}" lists Android phone and tablet`);
  }
  const lede = i18nElements(read('index.html')).find((e) => e.key === 'hero.lede');
  assert.match(textOf(lede.inner), /iPhone, iPad, Android phone or tablet/);
  for (const t of translations('hero.lede')) assert.match(t, /iPhone/);
});

test('Scenario: Count claim without a fact binding is rejected (no unbound counts on any page)', () => {
  for (const page of pages()) assert.deepEqual(findUnboundCounts(read(page)), [], page);
});

test('the feature guide uses the derived Mac pack count, not "43 Mac-compatible apps"', () => {
  const guide = read('docs/feature-guide.md');
  assert.doesNotMatch(guide, /43 Mac-compatible/);
  assert.ok(guide.includes(`<span data-fact="macPackCount">${facts.macPackCount}</span>`));
  assert.ok(guide.includes(`<span data-fact="packCount">${facts.packCount}</span>`));
});

test('the README only describes pages that exist', () => {
  const readme = read('README.md');
  assert.doesNotMatch(readme, /playgrounds|end-to-end tour|integrations and an/i);
  for (const m of readme.matchAll(/`([a-z-]+\.html)`/g)) assert.ok(pages().includes(m[1]), `${m[1]} exists`);
});
