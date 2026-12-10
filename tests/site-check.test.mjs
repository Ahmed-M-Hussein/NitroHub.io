// US-4: automated site-consistency check in CI.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { linksWithoutNoopener, relativeLinks, splitTarget, anchorsIn, developerTerms, visibleText, developerTermsInScript, parseTags, markupOnly, blankBlocks } from '../tools/lib/site-check.mjs';
import { checkSite, siteFiles, videoSources, VIDEO_TEXT } from '../tools/check-site.mjs';
import { read, packCount } from './helpers.mjs';
import { makeSite, repo } from './integration/site-copy.mjs';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const sites = [];
// The QA site copy has no assets/; link checks need them, so copy them too.
const site = () => { const s = makeSite(); sites.push(s); cpSync(join(repo, 'assets'), join(s.dir, 'assets'), { recursive: true }); return s; };
after(() => sites.forEach((s) => s.remove()));
const addToMain = (s, page, html) => s.edit(page, (h) => h.replace('</main>', `${html}</main>`));

test('Scenario: Clean pull request passes (within 10 minutes)', () => {
  const s = site();
  addToMain(s, 'features.html', `<p>Browse <a href="marketplace.html">the <span data-fact="packCount">${packCount()}</span> packs</a> or read the <a href="#faq-section">FAQ</a>. <a href="https://github.com/Ahmed-M-Hussein/NitroHub.io" rel="noopener">Source</a>.</p>`);
  const started = Date.now();
  const r = s.run('check-site.mjs');
  const seconds = (Date.now() - started) / 1000;
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /Site consistency check passed/);
  assert.ok(seconds < 600, `took ${seconds}s`);
  assert.equal(checkSite().failures.length, 0, 'the committed site passes');
});

test('Scenario: External link without noopener fails and names the file and line', () => {
  const s = site();
  const lines = s.read('features.html').split('\n');
  const at = lines.findIndex((l) => l.includes('</main>'));
  addToMain(s, 'features.html', '<a href="https://example.com">Example</a>');
  const r = s.run('check-site.mjs');
  assert.equal(r.code, 1);
  assert.match(r.err, new RegExp(`features\\.html:${at + 1}: external link https://example\\.com needs rel="noopener"`));
});

test('Scenario: Release blockers only fail in release mode', () => {
  const s = site();
  assert.equal(JSON.parse(s.read('site-facts.json')).appStoreUrl, '', 'the App Store URL fact is empty');
  const normal = s.run('check-site.mjs');
  assert.equal(normal.code, 0, normal.all);
  assert.match(normal.err, /Warning: release blocker: App Store URL missing \(OI-1\)/);
  const release = s.run('check-site.mjs', '--release');
  assert.equal(release.code, 1);
  assert.match(release.err, /release blocker: App Store URL missing \(OI-1\)/);
  assert.match(release.err, /release mode/);
});

test('broken links, broken anchors and script links fail', () => {
  const s = site();
  addToMain(s, 'download.html', '<a href="nope.html">x</a><a href="features.html#no-such-id">y</a><a href="javascript:alert(1)">z</a><img src="assets/missing.png" alt="">');
  s.edit('docs/feature-guide.md', (t) => `${t}\nSee [the guide](missing.md) and [home](../index.html#start).\n\`\`\`\n[not a link](inside-code.md)\n\`\`\`\n`);
  const { failures } = checkSite({ base: s.dir });
  const text = failures.join('\n');
  assert.match(text, /download\.html:\d+: broken link "nope\.html"/);
  assert.match(text, /download\.html:\d+: broken anchor "features\.html#no-such-id"/);
  assert.match(text, /download\.html:\d+: link uses an unsafe or unknown scheme: "javascript:alert\(1\)"/);
  assert.match(text, /download\.html:\d+: broken link "assets\/missing\.png"/);
  assert.match(text, /docs\/feature-guide\.md:\d+: broken link "missing\.md"/);
  assert.doesNotMatch(text, /inside-code|index\.html#start/);
});

test('old name, developer terms, stale facts and layout drift fail', () => {
  const s = site();
  addToMain(s, 'download.html', '<h2>NitroDeck</h2><p>Run git clone and then npm install.</p><span data-fact="packCount">1</span>');
  s.edit('marketplace.html', (h) => h.replace('data-i18n="gnav.packs">Packs<', 'data-i18n="gnav.packs">Pack list<'));
  const text = checkSite({ base: s.dir }).failures.join('\n');
  assert.match(text, /download\.html:\d+: old name "NitroDeck" is not on tools\/old-name-allowlist\.json/);
  assert.match(text, /download\.html: a <h2> shows the old name/);
  assert.match(text, /download\.html:\d+: developer instruction "git clone"/);
  assert.match(text, /download\.html:\d+: developer instruction "npm install"/);
  assert.match(text, new RegExp(`data-fact "packCount" \\(text\\) shows "1", expected "${packCount()}"`));
  assert.match(text, /marketplace\.html: navigation or footer differs/);
});

test('tool errors are reported as failures, and the quality baseline is a release blocker', () => {
  const s = site();
  s.write('catalog.json', '{}');
  s.write('tools/layout.json', '{ broken');
  const r = checkSite({ base: s.dir, release: true });
  assert.match(r.failures.join('\n'), /sync-facts: catalog\.json must contain a "packs" array/);
  assert.match(r.failures.join('\n'), /sync-layout: /);
  assert.match(r.failures.join('\n'), /release blocker: tools\/quality-baseline\.json lists \d+ known pack quality failures/);
  s.write('tools/quality-baseline.json', '{"failures":{}}');
  assert.doesNotMatch(checkSite({ base: s.dir, release: true }).failures.join('\n'), /quality-baseline/);
});

test('unit: noopener rule', () => {
  const html = [
    '<a href="https://a.example">a</a>',
    "<a href='//b.example' rel='noopener noreferrer'>b</a>",
    '<a data-fact-href="appStoreUrl" hidden>c</a>',
    '<a href="local.html">d</a>',
    '<script>const a = \'<a href="https://x.example">\';</script>',
    '<a href="http://c.example" rel="nofollow">e</a>',
  ].join('\n');
  assert.deepEqual(linksWithoutNoopener(html), [{ line: 1, href: 'https://a.example' }, { line: 3, href: '(fact appStoreUrl)' }, { line: 6, href: 'http://c.example' }]);
});

test('unit: relative links, targets, anchors and developer terms', () => {
  const html = '<a href="#">x</a><a href="">e</a><a href="mailto:a@b.c">m</a><a href="tel:1">t</a><a href="nitrohub://install">n</a>\n<a href="a.html#top">a</a><link href="styles.css"><img src=\'i.png\'>';
  assert.deepEqual(relativeLinks(html).map((l) => `${l.line} ${l.target}`), ['2 a.html#top', '2 styles.css', '2 i.png']);
  assert.deepEqual(relativeLinks('[a](b.md "title") ![i](c.png)\n```\n[x](y.md)\n```', { markdown: true }).map((l) => l.target), ['b.md', 'c.png']);
  assert.deepEqual(splitTarget('a%20b.html?x=1#s%C3%A9'), { path: 'a b.html', fragment: 'sé' });
  assert.deepEqual(splitTarget('#only'), { path: '', fragment: 'only' });
  assert.deepEqual(splitTarget('bad%E0.html'), { path: 'bad%E0.html', fragment: undefined });
  assert.deepEqual([...anchorsIn('<div id="a"></div><a name=\'b\'></a><!-- <p id="c"> -->')], ['a', 'b']);
  assert.deepEqual(developerTerms('<p>Install with dotnet</p>\n<code>npm install</code><!-- git clone -->'), [{ line: 1, term: 'dotnet' }, { line: 2, term: 'npm install' }]);
  assert.equal(visibleText('<b>x</b>').trim(), 'x');
  assert.ok(siteFiles().includes('docs/feature-guide.md') && siteFiles().includes('index.html'));
});

test('the CI workflow runs the site-consistency check on pull requests', () => {
  const yml = read('.github/workflows/site.yml');
  assert.match(yml, /node tools\/check-site\.mjs/);
  assert.match(yml, /timeout-minutes: 10/);
  assert.doesNotMatch(yml, /^\s*paths:/m); // required check: runs on every PR (WQ-10)
});

// ---------------------------------------------------------------- Sprint 2 fix loop 1

test('DEF-1: unquoted values and ">" inside quoted values are parsed like a browser', () => {
  const html = [
    '<a href=https://a.example>a</a>',
    '<a title="a > b" href="https://b.example">b</a>',
    "<a data-x='>' HREF=https://c.example REL=noopener>c</a>",
    '<a href=nope.html>d</a><a title="x>y" href="z.html">e</a>',
    '<a href="https://d.example" rel=noopener>f</a>',
  ].join('\n');
  assert.deepEqual(linksWithoutNoopener(html), [{ line: 1, href: 'https://a.example' }, { line: 2, href: 'https://b.example' }]);
  assert.deepEqual(relativeLinks(html).map((l) => `${l.line} ${l.target}`), ['4 nope.html', '4 z.html']);
  assert.deepEqual([...anchorsIn('<p title="a>b" id=x></p><a NAME=y>')], ['x', 'y']);
  assert.deepEqual(parseTags('<a b="1" b="2" c>').map((t) => [...t.attrs]), [[['b', '1'], ['c', '']]], 'first attribute wins');
});

test('DEF-3: developer terms across &nbsp;, inline tags and in script-built copy', () => {
  const terms = (html) => developerTerms(html).map((d) => `${d.line} ${d.term}`);
  assert.deepEqual(terms('<p>Run git&nbsp;clone</p>'), ['1 git clone']);
  assert.deepEqual(terms('<p>Run git <b>clone</b></p>\n<p>npm<span> install</span></p>'), ['1 git clone', '2 npm install']);
  assert.deepEqual(terms('<p>Run<b>git clone</b></p>'), ['1 git clone'], 'a tag before the term is a boundary too');
  assert.deepEqual(terms('<p>git</p><p>clone</p><p>legit cloned</p>'), [], 'block tags split words; no partial words');
  const js = [
    '// npm install is fine in a comment',
    'const a = ["Faites git clone.", \'Run <b>npm</b> install\'];',
    '/* dotnet */ const b = `multi',
    'line dotnet`;',
    'const c = "git\\u00a0clone";',
  ].join('\n');
  assert.deepEqual(developerTermsInScript(js).map((d) => `${d.line} ${d.term}`), ['2 git clone', '2 npm install', '4 dotnet', '5 git clone']);
});

test('SEC-4: the scanners stay linear on unterminated input (timing bound)', () => {
  const big = 50000;
  const inputs = ['<script'.repeat(big), '<style'.repeat(big), '<!--'.repeat(big), '](' .repeat(big), '<a title="'.repeat(big), '<a b=c '.repeat(big), '```'.repeat(big) + 'x'];
  const start = performance.now();
  for (const text of inputs) {
    markupOnly(text);
    visibleText(text, { joinInline: true });
    linksWithoutNoopener(text);
    relativeLinks(text, { markdown: true });
    developerTerms(text);
    developerTermsInScript(`"${text}` + '/*'.repeat(big));
  }
  const ms = performance.now() - start;
  // The quadratic versions took 4.7 to 7.7 s for one input of this size; linear code takes well
  // under a second for all of them, even on a slow CI runner.
  assert.ok(ms < 3000, `scanners took ${Math.round(ms)} ms`);
  assert.equal(blankBlocks('a<script>x</script>b<script>y', /<script\b/i, '</script>'), 'a                  b<script>y');
});

test('DEF-5: the old-name check scans the text sources of docs/video-production, not binaries', () => {
  const s = site();
  cpSync(join(repo, 'docs', 'video-production'), s.path('docs/video-production'), { recursive: true });
  assert.equal(checkSite({ base: s.dir }).failures.length, 0, 'the committed video sources pass');
  const files = videoSources(s.dir);
  assert.ok(files.includes('docs/video-production/MotionFilm.cs') && files.includes('docs/video-production/build-film.ps1') && files.includes('docs/video-production/90-second-film.md'));
  assert.ok(files.every((f) => VIDEO_TEXT.test(f)), 'only text sources are listed');
  assert.ok(!files.some((f) => f.endsWith('.pyc')), 'compiled Python is not scanned');

  s.edit('docs/video-production/MotionFilm.cs', (t) => t.replace('ahmed-m-hussein.github.io/NitroHub.io/', 'ahmed-m-hussein.github.io/NitroDeck.io/'));
  s.edit('docs/video-production/build-film.ps1', (t) => t.replace("'NitroHub.io/'", "'NitroDeck.io/'"));
  mkdirSync(s.path('docs/video-production/__pycache__'), { recursive: true }); // untracked since 161b150, so absent in a fresh checkout
  s.write('docs/video-production/__pycache__/fake.cpython-315.pyc', 'NitroDeck binary');
  const text = checkSite({ base: s.dir }).failures.join('\n');
  assert.match(text, /docs\/video-production\/MotionFilm\.cs:\d+: old name "ahmed-m-hussein\.github\.io\/NitroDeck\.io\/" is not on tools\/old-name-allowlist\.json/);
  assert.match(text, /docs\/video-production\/build-film\.ps1:\d+: old name "NitroDeck\.io\/" is not on/);
  assert.doesNotMatch(text, /\.pyc/);
});

test('DEF-5: a site copy without docs/video-production still passes (the folder is optional)', () => {
  assert.deepEqual(videoSources(site().dir), []);
});
