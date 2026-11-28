// US-2: single source of truth for shared site facts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyFacts, deriveFacts, resolveFacts, releaseBlockers, findUnboundCounts, isEmpty, RELEASE_FACTS } from '../tools/lib/facts.mjs';
import { syncFacts, factFiles } from '../tools/sync-facts.mjs';

const catalog = (mac, total) => ({ packs: Array.from({ length: total }, (_, i) => ({ id: `p${i}`, platforms: i < mac ? ['windows', 'mac'] : ['windows'] })) });

function site(files, facts = { maxComputers: 4 }, cat = catalog(26, 50)) {
  const dir = mkdtempSync(join(tmpdir(), 'nh-facts-'));
  writeFileSync(join(dir, 'site-facts.json'), JSON.stringify(facts));
  writeFileSync(join(dir, 'catalog.json'), JSON.stringify(cat));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return dir;
}

test('isEmpty treats null, undefined, "" and false as unset, but 0 as a value', () => {
  for (const v of [null, undefined, '', false]) assert.equal(isEmpty(v), true);
  for (const v of [0, 'x', true, 4]) assert.equal(isEmpty(v), false);
});

test('Scenario: A changed fact updates every page', () => {
  const page = '<p>Up to <span data-fact="maxComputers">4</span> computers</p>';
  const dir = site({ 'a.html': page, 'b.html': page, 'c.html': page }, { maxComputers: 4 });
  assert.equal(syncFacts({ base: dir, check: true }).ok, true);
  writeFileSync(join(dir, 'site-facts.json'), JSON.stringify({ maxComputers: 6 }));
  assert.equal(syncFacts({ base: dir, check: true }).ok, false, 'check fails before the sync');
  syncFacts({ base: dir });
  for (const f of ['a.html', 'b.html', 'c.html']) assert.match(readFileSync(join(dir, f), 'utf8'), /data-fact="maxComputers">6</);
  assert.equal(syncFacts({ base: dir, check: true }).ok, true, 'sync-facts --check passes after the sync');
});

test('Scenario: Pack counts are derived from the catalogue', () => {
  const facts = resolveFacts({}, catalog(26, 50));
  const out = applyFacts('<b data-fact="packCount">0</b> and <b data-fact="macPackCount">0</b>', facts).text;
  assert.equal(out, '<b data-fact="packCount">50</b> and <b data-fact="macPackCount">26</b>');
  assert.deepEqual(deriveFacts(catalog(3, 5)), { packCount: 5, macPackCount: 3, windowsPackCount: 5 });
});

test('derived facts cannot be typed into site-facts.json', () => {
  assert.throws(() => resolveFacts({ packCount: 50 }, catalog(1, 1)), /must not set derived facts \(packCount\)/);
  assert.throws(() => resolveFacts([], catalog(1, 1)), /JSON object/);
  assert.throws(() => deriveFacts({}), /packs/);
});

test('Scenario: Hand-edited stale value is caught, naming the file and expected value', () => {
  const dir = site({ 'features.html': '<p>\n<span data-fact="macPackCount">43</span> Mac-compatible packs</p>' });
  const result = syncFacts({ base: dir, check: true });
  assert.equal(result.ok, false);
  assert.ok(result.messages.some((m) => m.includes('features.html:2') && m.includes('"43"') && m.includes('expected "26"')), result.messages.join('\n'));
  assert.equal(readFileSync(join(dir, 'features.html'), 'utf8').includes('>43<'), true, '--check never writes');
});

test('Scenario: Unset URL fact never renders a broken link', () => {
  const html = '<a class="btn" href="https://old.example" data-fact-href="googlePlayUrl">Get it on Google Play</a>';
  const { text, changes } = applyFacts(html, { googlePlayUrl: '' });
  assert.equal(text, '<a class="btn" data-fact-href="googlePlayUrl" hidden>Get it on Google Play</a>');
  assert.ok(changes.some((c) => c.kind === 'href'));
  assert.ok(releaseBlockers({ googlePlayUrl: '' }).includes('Google Play URL missing (OI-1)'));
});

test('setting the URL later restores the link and removes hidden (round trip is idempotent)', () => {
  const hidden = '<a class="btn" data-fact-href="appStoreUrl" hidden>App Store</a>';
  const shown = applyFacts(hidden, { appStoreUrl: 'https://apps.apple.com/app/id1?a=1&b="2"' }).text;
  assert.equal(shown, '<a class="btn" href="https://apps.apple.com/app/id1?a=1&amp;b=&quot;2&quot;" data-fact-href="appStoreUrl">App Store</a>');
  const again = applyFacts(shown, { appStoreUrl: 'https://apps.apple.com/app/id1?a=1&b="2"' });
  assert.equal(again.text, shown);
  assert.equal(again.changes.length, 0);
});

test('data-fact-require hides a whole block until the fact is set', () => {
  const html = '<section id="ios" data-fact-require="appStoreUrl"><h2>iPhone</h2></section>';
  assert.match(applyFacts(html, { appStoreUrl: '' }).text, /<section id="ios" data-fact-require="appStoreUrl" hidden>/);
  assert.equal(applyFacts(html, { appStoreUrl: 'https://x' }).text, html);
});

test('data-fact-require accepts several facts and hides the block if any is empty', () => {
  const html = '<p data-fact-require="macVersion macReleaseDate">v</p>';
  assert.match(applyFacts(html, { macVersion: '1.8.0', macReleaseDate: '' }).text, / hidden>/);
  assert.equal(applyFacts(html, { macVersion: '1.8.0', macReleaseDate: '2026-11-20' }).text, html);
});

test('empty text facts are blanked and hidden, never shown as placeholders', () => {
  const { text } = applyFacts('<p>Version <span data-fact="macVersion">TBD</span></p>', { macVersion: '' });
  assert.equal(text, '<p>Version <span data-fact="macVersion" hidden></span></p>');
});

test('fact values are HTML-escaped in text', () => {
  assert.equal(applyFacts('<i data-fact="x"></i>', { x: '<b>&' }).text, '<i data-fact="x">&lt;b&gt;&amp;</i>');
});

test('unknown fact names are reported with the line', () => {
  const { unknown } = applyFacts('<p>\n<span data-fact="nope">1</span></p>', {});
  assert.deepEqual(unknown, [{ fact: 'nope', line: 2 }]);
  const dir = site({ 'x.html': '<span data-fact="nope">1</span>' });
  const r = syncFacts({ base: dir, check: true });
  assert.equal(r.ok, false);
  assert.match(r.messages.join('\n'), /x\.html:1: unknown fact "nope"/);
});

test('sync reports normalisation-only differences in check mode', () => {
  const dir = site({ 'n.html': '<div hidden data-fact-require="appStoreUrl">x</div>' }, { appStoreUrl: '' });
  const r = syncFacts({ base: dir, check: true });
  assert.equal(r.ok, false);
  assert.match(r.messages.join('\n'), /not normalised/);
  syncFacts({ base: dir });
  assert.equal(syncFacts({ base: dir, check: true }).ok, true);
});

test('releaseBlockers lists every unset release fact and the unconfirmed releases URL', () => {
  const all = releaseBlockers({});
  assert.equal(all.length, Object.keys(RELEASE_FACTS).length + 1);
  assert.ok(all.some((b) => b.includes('old NitroDeck repository path')));
  const full = Object.fromEntries(Object.keys(RELEASE_FACTS).map((k) => [k, 'x']));
  assert.deepEqual(releaseBlockers({ ...full, macSigned: false, windowsSigned: true, releasesUrlConfirmed: true }), []);
  assert.ok(releaseBlockers({ ...full, macSigned: 'x', windowsSigned: null, releasesUrlConfirmed: true }).length === 2);
});

test('findUnboundCounts flags typed counts but ignores bound facts, scripts, comments and tag boundaries', () => {
  const html = [
    '<p>See 43 Mac-compatible apps and 50 packs.</p>',
    '<p><span data-fact="packCount">50</span> packs</p>',
    '<script>const x = "19 assistants";</script><!-- 16 tile types -->',
    '<span class="num">04</span><h3>Four computers</h3>',
    '<p>Choose from <b>19</b> assistants</p>',
  ].join('\n');
  // Sprint 2 (DEF-1, DEF-3): number words are claims too ("Four computers"), but the "04" in the
  // span is not joined to the heading that follows it.
  assert.deepEqual(findUnboundCounts(html).map(({ line, text, count }) => ({ line, text, count })), [
    { line: 1, text: '43 Mac-compatible', count: 43 },
    { line: 1, text: '50 packs', count: 50 },
    { line: 4, text: 'Four computers', count: 4 },
    { line: 5, text: '19 assistants', count: 19 },
  ]);
});

test('Scenario (US-3): a typed count claim on a page fails the facts check', () => {
  const dir = site({ 'index.html': '<p>Works with 43 Mac-compatible apps.</p>' });
  const r = syncFacts({ base: dir, check: true });
  assert.equal(r.ok, false);
  assert.match(r.messages.join('\n'), /index\.html:1: count claim not bound to a site fact: "43 Mac-compatible"/);
});

test('factFiles covers root pages and the feature guide', () => {
  const dir = site({ 'a.html': '', 'b.html': '', 'docs/feature-guide.md': '', 'docs/other.md': '' });
  assert.deepEqual(factFiles(dir).map((f) => f.replace(dir, '').replace(/\\/g, '/')), ['/a.html', '/b.html', '/docs/feature-guide.md']);
});

test('the repository pages are in sync with site-facts.json', () => {
  const r = syncFacts({ check: true });
  assert.equal(r.ok, true, r.messages.join('\n'));
});
