// US-1: remove visitor-facing NitroDeck references.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { findOldNameRefs, visibleOldName, allowedBy } from '../tools/lib/old-name.mjs';
import { loadFacts } from '../tools/sync-facts.mjs';
import { videoSources } from '../tools/check-site.mjs';
import { root, read, pages, translations } from './helpers.mjs';

const allowlist = JSON.parse(read('tools/old-name-allowlist.json'));
// Published site files: pages (with metadata), scripts (including the i18n dictionaries), data and styles.
const siteFiles = () => [
  ...readdirSync(root).filter((f) => /\.(html|js|json|css)$/.test(f)).sort(),
  'docs/feature-guide.md',
];

test('Scenario: No unintended old-name references remain', () => {
  const refs = siteFiles().flatMap((f) => findOldNameRefs(read(f), f, allowlist));
  const bad = refs.filter((r) => !r.entry);
  assert.deepEqual(bad.map((r) => `${r.file}:${r.line} ${r.token}`), []);
  for (const r of refs) assert.ok(r.entry.reason && r.entry.status, `${r.token} has a reason and status`);
  for (const page of pages()) assert.deepEqual(visibleOldName(read(page)), [], `${page} shows the old name in a link or heading`);
});

test('Scenario: Release link pending OI-1', () => {
  const facts = loadFacts();
  const entry = allowedBy(facts.releasesUrl, 'site-facts.json', allowlist);
  assert.ok(entry, 'the releases URL is on the allowlist');
  if (facts.releasesUrlConfirmed !== true) assert.equal(entry.status, 'pending OI-1');
  // Every link that targets a releases page is bound to the one configured URL. The Mac installer
  // is the exception: it links straight to its file through the macDownloadUrl fact.
  for (const page of pages()) {
    for (const m of read(page).matchAll(/<a\b[^>]*>/g)) {
      if (/data-fact-href="macDownloadUrl"/.test(m[0])) {
        if (!/\shidden\b/.test(m[0])) assert.ok(m[0].includes(`href="${facts.macDownloadUrl}"`), `${page}: Mac installer link uses the configured URL`);
        continue;
      }
      if (/\/releases\b/.test(m[0])) {
        assert.match(m[0], /data-fact-href="releasesUrl"/, `${page}: releases link must be bound to the releasesUrl fact`);
        if (!/\shidden\b/.test(m[0])) assert.ok(m[0].includes(`href="${facts.releasesUrl}"`), `${page}: link uses the configured URL`);
      }
    }
  }
});

test('Scenario: Old name in translated strings', () => {
  for (const file of ['i18n.js', 'i18n-features.js']) {
    const strings = [...read(file).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    assert.deepEqual(strings.filter((s) => /nitrodeck/i.test(s)), [], `${file} has no translated string with the old name`);
  }
  assert.equal(translations('start.dl').length, 2);
});

test('findOldNameRefs reports unlisted references with their line and token', () => {
  const text = 'line one\nsee https://github.com/Ahmed-M-Hussein/NitroDeck/issues, or NitroDeck.\nhttps://github.com/Ahmed-M-Hussein/NitroDeck.io/tree/main';
  const refs = findOldNameRefs(text, 'x.html', allowlist);
  assert.deepEqual(refs.map((r) => [r.line, r.token, r.entry?.status ?? null]), [
    [2, 'https://github.com/Ahmed-M-Hussein/NitroDeck/issues', null],
    [2, 'NitroDeck', null],
    [3, 'https://github.com/Ahmed-M-Hussein/NitroDeck.io/tree/main', null], // the site repository was renamed to NitroHub.io
  ]);
});

test('file-scoped allowlist entries only apply to their file', () => {
  const url = 'https://github.com/Ahmed-M-Hussein/NitroDeck.git';
  assert.equal(allowedBy(url, 'docs/feature-guide.md', allowlist)?.status, 'pending US-15');
  assert.equal(allowedBy(url, 'index.html', allowlist), null);
});

test('visibleOldName finds link text and headings, not URLs in attributes', () => {
  const html = '<a href="https://x/NitroDeck.io">site</a><h2>About <b>NitroDeck</b></h2><a href="#">NitroDeck.io</a>';
  assert.deepEqual(visibleOldName(html), [{ tag: 'h2', text: 'About NitroDeck' }, { tag: 'a', text: 'NitroDeck.io' }]);
});

test('Site repository renamed to NitroHub.io; the app releases URL stays a release blocker (OI-1)', () => {
  const facts = loadFacts();
  assert.equal(facts.siteRepoUrl, 'https://github.com/Ahmed-M-Hussein/NitroHub.io');
  for (const page of pages()) assert.doesNotMatch(read(page), /NitroDeck\.io/i, `${page} still links to the old site repository`);
  assert.equal(facts.releasesUrl, 'https://github.com/Ahmed-M-Hussein/NitroDeck/releases', 'the app releases URL is unchanged until OI-1');
  assert.notEqual(facts.releasesUrlConfirmed, true);
  assert.ok(allowlist.entries.every((e) => !/NitroDeck\.io/i.test(e.match)), 'no allowlist entry for the old site repository or Pages address');
});

test('DEF-5: the video production sources use the renamed Pages address; no old name in their text', () => {
  const files = videoSources();
  assert.ok(files.length >= 7, files.join(', '));
  const refs = files.flatMap((f) => findOldNameRefs(read(f), f, allowlist));
  assert.deepEqual(refs.map((r) => `${r.file}:${r.line} ${r.token}`), []);
  assert.match(read('docs/video-production/MotionFilm.cs'), /"ahmed-m-hussein\.github\.io\/NitroHub\.io\/"/);
  assert.match(read('docs/video-production/build-film.ps1'), /'ahmed-m-hussein\.github\.io\/'[^\n]*\n[^\n]*'NitroHub\.io\/'/);
});
