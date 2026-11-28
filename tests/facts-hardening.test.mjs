// Sprint 1 carry-overs in tools/lib/facts.mjs and tools/sync-facts.mjs:
// SEC-1/DEF-4 (URL facts), SEC-2 (replacement patterns), DEF-2 (nested markup, quoting),
// DEF-3 (count-claim variants, feature guide, allowlist).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyFacts, urlFactError, validateFacts, findUnboundCounts, classifyCounts, URL_FACT_PREFIXES } from '../tools/lib/facts.mjs';
import { syncFacts } from '../tools/sync-facts.mjs';

function site(files, facts, allowlist) {
  const dir = mkdtempSync(join(tmpdir(), 'nh-facts2-'));
  writeFileSync(join(dir, 'site-facts.json'), JSON.stringify(facts));
  writeFileSync(join(dir, 'catalog.json'), JSON.stringify({ packs: [] }));
  if (allowlist) { mkdirSync(join(dir, 'tools')); writeFileSync(join(dir, 'tools', 'count-claim-allowlist.json'), JSON.stringify(allowlist)); }
  for (const [name, body] of Object.entries(files)) { mkdirSync(join(dir, name, '..'), { recursive: true }); writeFileSync(join(dir, name), body); }
  return dir;
}

test('SEC-1: URL facts must be https links to an allowed host', () => {
  assert.equal(urlFactError('https://apps.apple.com/app/id1'), null);
  assert.equal(urlFactError('https://github.com/Ahmed-M-Hussein/NitroDeck/releases'), null);
  for (const [value, re] of [
    ['javascript:alert(1)', /must use https/], ['data:text/html,x', /must use https/], ['http://github.com/x', /must use https/],
    ['htps://github.com', /must use https/], ['https://evil.example/x', /not under an allowed host and path/],
    ['https://user:pw@github.com/', /credentials/], ['not a url', /not a valid URL/], [42, /URL string/],
  ]) assert.match(urlFactError(value), re, String(value));
  assert.deepEqual(URL_FACT_PREFIXES.includes('play.google.com/'), true);
});

test('SEC-6 (Sprint 2): URL facts are limited to this project\'s host and path prefixes, without ports', () => {
  for (const ok of [
    'https://github.com/Ahmed-M-Hussein/NitroHub.io', 'https://github.com/ahmed-m-hussein/NitroDeck/releases',
    'https://ahmed-m-hussein.github.io/NitroHub.io/', 'https://apps.apple.com/app/id1', 'https://play.google.com/store/apps/details?id=x',
    'https://GitHub.com/Ahmed-M-Hussein/x',
  ]) assert.equal(urlFactError(ok), null, ok);
  for (const [value, re] of [
    ['https://github.com/someone-else/NitroHub/releases', /not under an allowed host and path/],
    ['https://github.com/Ahmed-M-Hussein-evil/x', /not under an allowed host and path/],
    ['https://github.com/Ahmed-M-Hussein/../evil/x', /not under an allowed host and path/],
    ['https://github.com/Ahmed-M-Hussein', /not under an allowed host and path/],
    ['https://github.com:8443/Ahmed-M-Hussein/x', /explicit port/],
    ['https://github.com:443/Ahmed-M-Hussein/x', /explicit port/],
    ['https://other.github.io/x', /not under an allowed host and path/],
  ]) assert.match(urlFactError(value), re, value);
});

test('SEC-1: validateFacts checks every non-empty *Url fact; sync and --check refuse and write nothing', () => {
  assert.deepEqual(validateFacts({ appStoreUrl: '', googlePlayUrl: 'https://play.google.com/store/apps/details?id=x', note: 'javascript:x' }), []);
  assert.deepEqual(validateFacts({ appStoreUrl: 'javascript:alert(1)' }), ['site-facts.json: appStoreUrl "javascript:alert(1)" must use https']);
  const page = '<a data-fact-href="appStoreUrl" hidden>App Store</a>';
  const dir = site({ 'a.html': page }, { appStoreUrl: 'javascript:alert(1)' });
  for (const check of [false, true]) {
    const r = syncFacts({ base: dir, check });
    assert.equal(r.ok, false);
    assert.match(r.messages.join(), /appStoreUrl .* must use https/);
  }
  assert.equal(readFileSync(join(dir, 'a.html'), 'utf8'), page, 'the page is untouched');
});

test('SEC-1: an href binding to a fact that is not a safe URL is hidden and reported', () => {
  const out = applyFacts('<a data-fact-href="link" href="https://github.com/x">Go</a>', { link: 'javascript:alert(1)' });
  assert.equal(out.text, '<a data-fact-href="link" hidden>Go</a>');
  assert.match(out.errors[0].message, /data-fact-href "link" "javascript:alert\(1\)" must use https/);
});

test('SEC-2: $-patterns in a URL value are written literally, never expanded', () => {
  for (const tail of ["$'", '$`', '$&', '$1', '$$']) {
    const value = `https://github.com/Ahmed-M-Hussein/a?q=${tail}`;
    const out = applyFacts('<a data-fact-href="u" rel="noopener" onfocus="x">Go</a>', { u: value });
    const expected = value.replace(/&/g, '&amp;').replace(/'/g, '&#39;');
    assert.equal(out.text, `<a href="${expected}" data-fact-href="u" rel="noopener" onfocus="x">Go</a>`, tail);
    assert.deepEqual(applyFacts(out.text, { u: value }).changes, [], `${tail}: stable on the second run`);
  }
});

test('DEF-2: bindings with nested markup or unquoted attributes are errors, not silently skipped', () => {
  const nested = applyFacts('<p><span data-fact="n"><strong>43</strong></span></p>', { n: 26 });
  assert.deepEqual(nested.errors.map((e) => e.message), ['data-fact "n" element must contain plain text only (no nested tags)']);
  const unquoted = applyFacts('<span data-fact=n>1</span>', { n: 2 });
  assert.deepEqual(unquoted.errors.map((e) => e.message), ['fact binding attributes must be quoted']);
  const dir = site({ 'a.html': '<p>\n<span data-fact="n"><b>1</b></span></p>' }, { n: 2 });
  const r = syncFacts({ base: dir });
  assert.equal(r.ok, false);
  assert.match(r.messages.join('\n'), /a\.html:2: data-fact "n" element must contain plain text only/);
});

test('DEF-2: single-quoted bindings are stamped and checked like double-quoted ones', () => {
  const empty = applyFacts("<a data-fact-href='appStoreUrl' href='https://old.example'>App Store</a>", { appStoreUrl: '' });
  assert.equal(empty.text, "<a data-fact-href='appStoreUrl' hidden>App Store</a>");
  assert.deepEqual(empty.changes.map((c) => c.kind), ['href', 'hidden']);
  const set = applyFacts("<a data-fact-href='u'>x</a><span data-fact='n'>1</span>", { u: 'https://github.com/Ahmed-M-Hussein/', n: 3 });
  assert.equal(set.text, "<a href=\"https://github.com/Ahmed-M-Hussein/\" data-fact-href='u'>x</a><span data-fact='n'>3</span>");
  assert.deepEqual(set.errors, []);
});

test('DEF-3: count-claim variants are detected', () => {
  const texts = (html) => findUnboundCounts(html).map((c) => c.text);
  assert.deepEqual(texts('<p>43&nbsp;Mac-compatible apps</p>'), ['43 Mac-compatible']);
  assert.deepEqual(texts('<p>43&#160;packs</p><p>7 packs</p>'), ['43 packs', '7 packs']);
  assert.deepEqual(texts('<p>50+ packs</p>'), ['50+ packs']);
  assert.deepEqual(texts('<p>43 Mac compatible apps</p>'), ['43 Mac compatible']);
  assert.deepEqual(texts('<p>19 AI assistant providers</p>'), ['19 AI assistant providers']);
  assert.deepEqual(texts('<p>Control up to four Macs and PCs</p>'), ['four Macs']);
  assert.deepEqual(texts('<p>Four steps. One computer. v1.2 packs. 3.5 packs</p>'), [], 'not counts');
  const [c] = findUnboundCounts('ab&nbsp;12&nbsp;packs');
  assert.equal('ab&nbsp;12&nbsp;packs'.slice(c.index, c.index + c.digits), '12', 'offsets survive entity replacement');
});

test('DEF-3: the allowlist accepts a claim only while it matches its fact, and the sync rewrites it', () => {
  const allowlist = { entries: [{ file: 'docs/feature-guide.md', match: '{n} tile types', fact: 'tileTypeCount', reason: 'diagram' }, { file: 'docs/feature-guide.md', match: 'on two agents', reason: 'not a count' }] };
  const claims = findUnboundCounts('16 tile types\non two agents\n43 packs');
  const r = classifyCounts(claims, 'docs/feature-guide.md', allowlist, { tileTypeCount: 16 });
  assert.deepEqual([r.allowed.length, r.stale.length, r.unbound.map((c) => c.text)], [2, 0, ['43 packs']]);
  assert.equal(classifyCounts(claims, 'docs/feature-guide.md', allowlist, { tileTypeCount: 17 }).stale[0].expected, 17);
  assert.equal(classifyCounts(claims, 'other.md', allowlist, {}).unbound.length, 3, 'entries are file-scoped');
  assert.equal(classifyCounts(claims, 'x', undefined, {}).unbound.length, 3);

  const guide = '```mermaid\nmindmap\n  Deck\n    16 tile types\n```\n';
  const dir = site({ 'docs/feature-guide.md': guide }, { tileTypeCount: 17 }, allowlist);
  const check = syncFacts({ base: dir, check: true });
  assert.equal(check.ok, false);
  assert.match(check.messages.join(), /feature-guide\.md:4: data-fact "tileTypeCount" \(count claim\) shows "16 tile types", expected "17"/);
  assert.equal(syncFacts({ base: dir }).ok, true);
  assert.match(readFileSync(join(dir, 'docs', 'feature-guide.md'), 'utf8'), /^ {4}17 tile types$/m);
  assert.equal(syncFacts({ base: dir, check: true }).ok, true);
});

test('DEF-4 (Sprint 2): allowlist entries match the whole line only, so the sync never rewrites another sentence', () => {
  const allowlist = { entries: [{ file: 'docs/feature-guide.md', match: 'Up to {n} computers', fact: 'maxComputers', reason: 'diagram' }, { file: 'docs/feature-guide.md', match: 'on two agents', reason: 'not a count' }] };
  const claims = findUnboundCounts('    Up to 2 computers\nSend one file to 2 computers at once.\nRun it on two agents today.\nup to 2 computers');
  assert.deepEqual(claims.map((c) => c.template), ['Up to {n} computers', 'Send one file to {n} computers at once.', 'Run it on {n} agents today.', 'up to {n} computers']);
  const r = classifyCounts(claims, 'docs/feature-guide.md', allowlist, { maxComputers: 4 });
  assert.deepEqual(r.stale.map((c) => c.line), [1], 'only the exact line is pinned to the fact');
  assert.deepEqual(r.unbound.map((c) => c.line), [2, 3, 4], 'suffix matches and case variants are not allowlisted');
  assert.deepEqual(r.allowed, []);

  const guide = '```mermaid\nmindmap\n  Up to 2 computers\n```\nTip: you can send one file to 2 computers at once.\n';
  const dir = site({ 'docs/feature-guide.md': guide }, { maxComputers: 4 }, allowlist);
  const check = syncFacts({ base: dir, check: true });
  assert.match(check.messages.join('\n'), /feature-guide\.md:5: count claim not bound to a site fact: "2 computers"/);
  assert.equal(syncFacts({ base: dir }).ok, false, 'the sync refuses to write while a claim is unbound');
  assert.equal(readFileSync(join(dir, 'docs', 'feature-guide.md'), 'utf8'), guide, 'nothing was rewritten');
});

test('DEF-3: an unbound claim in the feature guide fails the facts check', () => {
  const dir = site({ 'docs/feature-guide.md': 'Works with 43 Mac-compatible apps.\n' }, {});
  const r = syncFacts({ base: dir, check: true });
  assert.equal(r.ok, false);
  assert.match(r.messages.join(), /docs\/feature-guide\.md:1: count claim not bound to a site fact: "43 Mac-compatible"/);
});

test('SEC-4 (Sprint 2): findUnboundCounts stays linear on unterminated input (timing bound)', () => {
  const start = performance.now();
  for (const text of ['<script'.repeat(50000), '<style'.repeat(50000), '<!--'.repeat(50000), '<'.repeat(50000), '<a x'.repeat(50000)]) findUnboundCounts(text);
  const ms = performance.now() - start;
  assert.ok(ms < 3000, `findUnboundCounts took ${Math.round(ms)} ms`);
  assert.deepEqual(findUnboundCounts('<script>3 packs</script>4 packs<script>5 packs').map((c) => c.text), ['4 packs', '5 packs'], 'an unterminated script is left as written, as before');
});

test('DEF-2 (Sprint 2): binding attribute names are matched case-insensitively', () => {
  const facts = { macPackCount: 43, appStoreUrl: 'https://apps.apple.com/app/id1', minIOS: '' };
  const r = applyFacts('<p><span DATA-FACT="macPackCount">999</span> <A Data-Fact-Href="appStoreUrl" HREF="https://old.example">x</A> <div DATA-FACT-REQUIRE="minIOS">y</div></p>', facts);
  assert.deepEqual(r.changes.map((c) => `${c.fact} ${c.kind} ${c.found} -> ${c.expected}`), [
    'appStoreUrl href https://old.example -> https://apps.apple.com/app/id1',
    'minIOS hidden shown -> hidden',
    'macPackCount text 999 -> 43',
  ]);
  assert.match(r.text, /<span DATA-FACT="macPackCount">43<\/span>/);
  assert.match(r.text, /<A href="https:\/\/apps\.apple\.com\/app\/id1" Data-Fact-Href="appStoreUrl">/);
  assert.match(r.text, /<div DATA-FACT-REQUIRE="minIOS" hidden>/);
  assert.deepEqual(applyFacts(r.text, facts).changes, [], 'idempotent');
  assert.deepEqual(applyFacts('<b DATA-FACT=macPackCount>1</b>', facts).errors.map((e) => e.message), ['fact binding attributes must be quoted']);
  assert.deepEqual(applyFacts('<b x-data-fact="macPackCount">1</b>', facts).changes, [], 'a longer attribute name is not a binding');
});
