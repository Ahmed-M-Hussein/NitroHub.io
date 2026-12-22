// QA, Sprint 1: reproductions of the defects in docs/04-testing/sprint-1-test-report.md. Each test asserts
// the CORRECT behaviour. They were marked `todo` until fixed; all six were fixed in Sprint 2, so they
// now run as regression tests.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeSite } from './site-copy.mjs';
import { applyFacts, findUnboundCounts } from '../../tools/lib/facts.mjs';

const sites = [];
const site = () => { const s = makeSite(); sites.push(s); return s; };
after(() => sites.forEach((s) => s.remove()));
const visible = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('DEF-1: changing maxComputers updates every "up to four computers" claim (EN pages and FR/AR strings)', () => {
  const s = site();
  s.facts({ maxComputers: 6 });
  assert.equal(s.run('sync-facts.mjs').code, 0);
  for (const p of ['index.html', 'features.html']) assert.doesNotMatch(visible(s.read(p)), /\b(up to four|four (computers|Macs)|Four computers)\b/i, `${p} still says four`);
  for (const f of ['i18n.js', 'i18n-features.js']) assert.doesNotMatch(s.read(f), /jusqu'à quatre|أربعة حواسيب/, `${f} still says four`);
});

test('DEF-2: --check catches a stale value in a binding that contains nested markup', () => {
  const s = site();
  s.edit('features.html', (h) => h.replace('</main>', '<p>Apple: <span data-fact="macPackCount"><strong>43</strong></span></p></main>'));
  const r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1, `--check passed with a stale "43": ${r.all}`);
});

test('DEF-2: --check catches a binding written with single-quoted attributes', () => {
  const out = applyFacts("<a data-fact-href='appStoreUrl' href='https://old.example'>App Store</a>", { appStoreUrl: '' });
  assert.ok(out.changes.length > 0 || out.text.includes('hidden'), `unchanged: ${out.text}`);
});

test('DEF-3: unbound count claims are found in common variants and in the feature guide', () => {
  for (const claim of ['43&nbsp;Mac-compatible apps', '50+ packs', '43 Mac compatible apps', '19 AI assistant providers']) {
    assert.notDeepEqual(findUnboundCounts(`<p>${claim}</p>`), [], claim);
  }
  const s = site();
  s.edit('docs/feature-guide.md', (t) => t + '\nWorks with 43 Mac-compatible apps.\n');
  assert.equal(s.run('sync-facts.mjs', '--check').code, 1, 'an unbound count in the feature guide fails the check');
});

test('DEF-4: a URL fact with a non-http(s) scheme is rejected', () => {
  const s = site();
  s.facts({ appStoreUrl: 'javascript:alert(1)' });
  const r = s.run('sync-facts.mjs');
  assert.notEqual(r.code, 0, 'the sync accepts a javascript: URL');
  assert.doesNotMatch(s.read('download.html'), /href="javascript:/);
});

test('DEF-5: the features page mobile app card names phones as well as tablets', () => {
  const s = site();
  const data = s.read('data.js');
  assert.doesNotMatch(data, /\["iPad & Android", "Your personal control surface", "Use your tablet/);
});
