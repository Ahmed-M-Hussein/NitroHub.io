// QA, Sprint 2 re-test after fix loop 1: SEC-6 (URL facts limited to this project's host and path
// prefixes, no ports) and the site repository rename (siteRepoUrl -> NitroHub.io), through the
// real command-line tools on a throwaway copy of the site. Nothing here writes to the repository.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { makeSite, repo } from './site-copy.mjs';
import { parseTags } from '../../tools/lib/site-check.mjs';

const sites = [];
const site = () => { const s = makeSite(); sites.push(s); cpSync(join(repo, 'assets'), s.path('assets'), { recursive: true }); return s; };
after(() => sites.forEach((s) => s.remove()));
const sha = (t) => createHash('sha256').update(t).digest('hex');
const facts = JSON.parse(readFileSync(join(repo, 'site-facts.json'), 'utf8'));
const PAGES = ['index.html', 'features.html', 'marketplace.html', 'generator.html', 'download.html'];

test('SEC-6 (CLI): a URL fact outside the project prefixes, or with a port, is refused by sync-facts and check-site', () => {
  for (const value of [
    'https://github.com/someone-else/NitroHub.io',
    'https://github.com/Ahmed-M-Hussein-evil/NitroHub.io',
    'https://github.com/Ahmed-M-Hussein/../someone-else/x',
    'https://github.com:443/Ahmed-M-Hussein/NitroHub.io',
    'https://github.com:8443/Ahmed-M-Hussein/NitroHub.io',
    'https://ahmed-m-hussein.github.io.evil.example/NitroHub.io/',
    'https://www.github.com/Ahmed-M-Hussein/NitroHub.io',
  ]) {
    const s = site();
    const before = s.pages().map((p) => sha(s.read(p)));
    s.facts({ siteRepoUrl: value });
    const sync = s.run('sync-facts.mjs');
    assert.equal(sync.code, 1, `${value}: ${sync.all}`);
    assert.match(sync.all, /siteRepoUrl/, value);
    assert.match(sync.all, /explicit port|not under an allowed host and path/, value);
    assert.deepEqual(s.pages().map((p) => sha(s.read(p))), before, `${value}: no page written`);
    const check = s.run('check-site.mjs');
    assert.equal(check.code, 1, value);
    assert.match(check.err, /siteRepoUrl/, value);
  }
});

test('SEC-6 (CLI): a URL fact under the project prefix (any login case) is stamped into every footer and passes', () => {
  const s = site();
  const value = 'https://github.com/ahmed-m-hussein/NitroHub.io';
  s.facts({ siteRepoUrl: value });
  const sync = s.run('sync-facts.mjs');
  assert.equal(sync.code, 0, sync.all);
  for (const page of PAGES) assert.ok(s.read(page).includes(`href="${value}" data-fact-href="siteRepoUrl"`), page);
  assert.equal(s.run('check-site.mjs').code, 0);
});

test('Rename: every page footer and the marketplace lede link to siteRepoUrl (NitroHub.io); hard-coded repository links agree', () => {
  assert.equal(facts.siteRepoUrl, 'https://github.com/Ahmed-M-Hussein/NitroHub.io');
  for (const page of PAGES) {
    const html = readFileSync(join(repo, page), 'utf8');
    const bound = parseTags(html).filter((t) => !t.closing && t.name === 'a' && t.attrs.get('data-fact-href') === 'siteRepoUrl');
    assert.ok(bound.length >= 1, `${page} has a footer link bound to siteRepoUrl`);
    for (const t of bound) assert.equal(t.attrs.get('href'), facts.siteRepoUrl, page);
    // Every link to a repository of this project is the site repository or the configured releases URL.
    for (const t of parseTags(html).filter((x) => !x.closing && x.name === 'a')) {
      const href = t.attrs.get('href') ?? '';
      if (/github\.com\/Ahmed-M-Hussein\//i.test(href)) assert.ok(href.startsWith(facts.siteRepoUrl) || href === facts.releasesUrl, `${page}: ${href}`);
    }
  }
  assert.equal(parseTags(readFileSync(join(repo, 'marketplace.html'), 'utf8')).filter((t) => t.name === 'a' && t.attrs.get('data-fact-href') === 'siteRepoUrl').length, 2, 'footer and lede');
  assert.match(readFileSync(join(repo, 'generator.js'), 'utf8'), new RegExp(`const REPO = "${facts.siteRepoUrl.replace(/\./g, '\\.')}";`), 'generator.js upload link');
  assert.match(readFileSync(join(repo, 'README.md'), 'utf8'), /^Live: https:\/\/ahmed-m-hussein\.github\.io\/NitroHub\.io\/$/m);
});

test('Rename: putting an old NitroDeck.io site or Pages address back on a page fails check-site (allowlist entries removed)', () => {
  for (const href of ['https://github.com/Ahmed-M-Hussein/NitroDeck.io', 'https://ahmed-m-hussein.github.io/NitroDeck.io/']) {
    const s = site();
    s.edit('features.html', (h) => h.replace('</main>', `<p><a href="${href}" rel="noopener">old</a></p></main>`));
    const r = s.run('check-site.mjs');
    assert.equal(r.code, 1, `${href}: ${r.all}`);
    assert.match(r.err, /NitroDeck/, href);
  }
});
