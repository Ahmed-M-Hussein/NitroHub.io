// QA, Sprint 2: US-4 acceptance scenarios through the real `node tools/check-site.mjs` (what
// .github/workflows/site.yml runs on every pull request), plus end-to-end checks that the Sprint 1
// carry-over fixes (SEC-1, SEC-2, SEC-5, PRE-1) hold. Tests that reproduce an open Sprint 2 defect
// assert the CORRECT behaviour and are marked `todo` with the defect id (see
// docs/04-testing/sprint-2-test-report.md); remove the flag when the defect is fixed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeSite, repo } from './site-copy.mjs';

const sites = [];
// makeSite() copies root files, tools/ and the guide; the link rule also needs assets/.
const site = () => { const s = makeSite(); sites.push(s); cpSync(join(repo, 'assets'), s.path('assets'), { recursive: true }); return s; };
after(() => sites.forEach((s) => s.remove()));
const check = (s, ...args) => s.run('check-site.mjs', ...args);
/** Inserts html just before </main> in a page and returns the 1-based line of the insertion. */
function insert(s, page, html) {
  const text = s.read(page);
  const at = text.indexOf('</main>');
  assert.ok(at > 0, `${page} has </main>`);
  s.write(page, `${text.slice(0, at)}\n${html}\n${text.slice(at)}`);
  return text.slice(0, at).split('\n').length + 1;
}
const sha = (s) => createHash('sha256').update(s).digest('hex');
const RELEASE_READY = {
  appStoreUrl: 'https://apps.apple.com/app/id1234567890', googlePlayUrl: 'https://play.google.com/store/apps/details?id=io.nitrohub',
  macVersion: '1.8.0', macReleaseDate: '2026-11-20', windowsVersion: '1.8.0', windowsReleaseDate: '2026-11-20',
  minIOS: '17', minIPadOS: '17', minAndroid: '10', minMacOS: '13', minWindows: '10', macSigned: true, windowsSigned: false,
  releasesUrl: 'https://github.com/Ahmed-M-Hussein/NitroHub/releases', releasesUrlConfirmed: true,
};

// ---------------------------------------------------------------- US-4

test('US-4 Scenario: Clean pull request passes (features.html with a valid link, anchor and bound fact), well within 10 minutes', () => {
  const s = site();
  const packCount = JSON.parse(s.read('catalog.json')).packs.length;
  insert(s, 'features.html', `<section id="qa-section"><p>Browse <span data-fact="packCount">${packCount}</span> packs in the <a href="marketplace.html">marketplace</a>, get the <a href="download.html#top">apps</a>, read <a href="#qa-section">this section</a> or the <a href="https://github.com/Ahmed-M-Hussein/NitroDeck.io" rel="noopener noreferrer">site repository</a>.</p></section>`);
  const t0 = performance.now();
  const r = check(s);
  const ms = performance.now() - t0;
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /Site consistency check passed with \d+ release-blocker warnings?\./);
  assert.ok(ms < 60_000, `took ${ms} ms`);
  // The workflow runs it on a pull request touching features.html, with a 10-minute job limit.
  const wf = readFileSync(join(repo, '.github', 'workflows', 'site.yml'), 'utf8');
  assert.match(wf, /pull_request:/);
  assert.match(wf, /'\*\*\.html'/);
  assert.match(wf, /timeout-minutes:\s*([1-9]|10)\b/);
  assert.match(wf, /run: node tools\/check-site\.mjs\s*$/m);
});

test('US-4 Scenario: External link without noopener fails and names the file and line', () => {
  const s = site();
  const line = insert(s, 'features.html', '<p><a href="https://example.com">Example</a></p>');
  const r = check(s);
  assert.equal(r.code, 1, r.all);
  assert.ok(r.err.includes(`features.html:${line}: external link https://example.com needs rel="noopener"`), r.err);
  assert.match(r.err, /Site consistency check failed: 1 problem\./);
});

test('US-4 Scenario: Release blockers only fail in release mode (empty App Store URL)', () => {
  const s = site();
  assert.equal(JSON.parse(s.read('site-facts.json')).appStoreUrl, '', 'the committed App Store URL is empty (OI-1)');
  const normal = check(s);
  assert.equal(normal.code, 0, normal.all);
  assert.match(normal.err, /Warning: release blocker: App Store URL missing \(OI-1\)/);
  const release = check(s, '--release');
  assert.equal(release.code, 1);
  assert.match(release.err, /release blocker: App Store URL missing \(OI-1\)/);
  assert.match(release.err, /\(release mode\)/);
  // Control: with every release fact set and an empty quality baseline, --release passes, so the
  // failure above comes from the release blockers only.
  s.facts(RELEASE_READY);
  s.edit('tools/quality-baseline.json', (t) => JSON.stringify({ ...JSON.parse(t), failures: {} }, null, 2));
  assert.equal(s.run('sync-facts.mjs').code, 0);
  const ready = check(s, '--release');
  assert.equal(ready.code, 0, ready.all);
  assert.doesNotMatch(ready.all, /release blocker/);
  // Only the App Store URL missing again: one blocker, a warning normally and a failure in release mode.
  s.facts({ appStoreUrl: '' });
  assert.equal(s.run('sync-facts.mjs').code, 0);
  assert.equal(check(s).code, 0);
  const one = check(s, '--release');
  assert.equal(one.code, 1);
  assert.match(one.err, /failed: 1 problem \(release mode\)/);
});

test('US-4 rules on the CLI: old name, unbound count, broken link and anchor, script link, developer term, layout drift', () => {
  const cases = [
    ['<p>NitroDeck is great</p>', /features\.html:\d+: old name "NitroDeck"/],
    ['<p>Over 77 packs for you</p>', /count claim/i],
    ['<p><a href="nope.html">x</a></p>', /features\.html:\d+: broken link "nope\.html"/],
    ['<p><a href="index.html#no-such-id">x</a></p>', /broken anchor "index\.html#no-such-id"/],
    ['<p><a href="javascript:alert(1)">x</a></p>', /unsafe or unknown scheme: "javascript:alert\(1\)"/],
    ['<p>Run npm install first</p>', /developer instruction "npm install"/],
  ];
  for (const [html, message] of cases) {
    const s = site();
    insert(s, 'features.html', html);
    const r = check(s);
    assert.equal(r.code, 1, `${html}: ${r.all}`);
    assert.match(r.err, message, html);
  }
  const s = site();
  s.edit('marketplace.html', (h) => h.replace(/(<header\b[^>]*>)/, '$1<!-- hand edit -->'));
  assert.equal(check(s).code, 1, 'layout drift fails the check');
});

// ---------------------------------------------------------------- Carry-over fixes

test('SEC-1: unsafe URL facts fail the site check and sync-facts writes nothing', () => {
  for (const value of ['javascript:alert(document.domain)', 'data:text/html,x', 'http://github.com/x', 'htps://github.com/x', 'https://evil.example/x', 'https://user:pw@github.com/x', 'https://github.com.evil.example/x']) {
    const s = site();
    const before = s.pages().map((p) => sha(s.read(p)));
    s.facts({ appStoreUrl: value });
    const sync = s.run('sync-facts.mjs');
    assert.equal(sync.code, 1, `${value}: ${sync.all}`);
    assert.deepEqual(s.pages().map((p) => sha(s.read(p))), before, `${value}: no page written`);
    const r = check(s);
    assert.equal(r.code, 1, value);
    assert.match(r.err, /appStoreUrl/);
  }
});

test('SEC-2: a URL fact with $-patterns is stamped literally, is idempotent and injects no attribute', () => {
  const s = site();
  const value = "https://github.com/Ahmed-M-Hussein/NitroDeck.io/$'$`$&$1$$";
  s.facts({ siteRepoUrl: value });
  assert.equal(s.run('sync-facts.mjs').code, 0);
  const html = s.read('marketplace.html');
  const tags = [...html.matchAll(/<a\b[^>]*data-fact-href="siteRepoUrl"[^>]*>/g)].map((m) => m[0]);
  assert.ok(tags.length >= 1);
  for (const tag of tags) {
    assert.ok(tag.includes(` href="${value.replace(/&/g, '&amp;').replace(/'/g, '&#39;')}"`), tag);
    const names = [...tag.matchAll(/\s([a-z-]+)=/g)].map((m) => m[1]).sort();
    assert.deepEqual(names, [...new Set(names)], `no duplicated attribute in ${tag}`);
    assert.ok(names.every((n) => ['class', 'href', 'data-fact-href', 'rel', 'data-i18n', 'target', 'aria-label'].includes(n)), `unexpected attribute in ${tag}`);
  }
  assert.equal(s.run('sync-facts.mjs', '--check').code, 0, 'stable on a second run');
  assert.equal(check(s).code, 0);
});

test('SEC-5 and NFR-4: every external <a> on every committed page has rel="noopener" (independent scan, any quoting)', () => {
  const pages = readdirSync(repo).filter((f) => f.endsWith('.html'));
  let external = 0;
  for (const page of pages) {
    const html = readFileSync(join(repo, page), 'utf8').replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of html.matchAll(/<a\s(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
      const tag = m[0];
      const href = tag.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const value = href ? (href[1] ?? href[2] ?? href[3]) : '';
      if (!/^(?:https?:)?\/\//i.test(value) && !/data-fact-href/i.test(tag)) continue;
      external++;
      const rel = tag.match(/\srel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      assert.ok(rel && /(^|\s)noopener(\s|$)/i.test(rel[1] ?? rel[2] ?? rel[3]), `${page}: ${tag}`);
    }
  }
  assert.ok(external >= 4, `found ${external} external links`);
});

test('PRE-1: packs and catalog.json are checked out with LF and every catalogue hash matches the committed blob', () => {
  const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'buffer' });
  const files = ['catalog.json', ...readdirSync(join(repo, 'packs')).filter((f) => f.endsWith('.json')).map((f) => `packs/${f}`)];
  const attrs = git('check-attr', 'eol', '--', ...files);
  if (attrs.status !== 0) return; // not a git checkout
  for (const line of attrs.stdout.toString().trim().split('\n')) assert.match(line, /: eol: lf$/, line);
  for (const f of files) assert.ok(!readFileSync(join(repo, f)).includes(13), `${f} has no CR in the working tree`);
  const catalog = JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8'));
  for (const p of catalog.packs) {
    const blob = git('show', `HEAD:${p.file}`);
    if (blob.status !== 0) continue; // uncommitted local change
    assert.equal(createHash('sha256').update(blob.stdout).digest('hex'), p.sha256, `${p.id}: committed blob hash`);
    assert.equal(createHash('sha256').update(readFileSync(join(repo, p.file))).digest('hex'), p.sha256, `${p.id}: working tree hash`);
  }
  // Against Sprint 1 (local clones only): the attribute change altered no pack hash.
  const s1 = git('show', '218206d:catalog.json');
  if (s1.status === 0) {
    const old = new Map(JSON.parse(s1.stdout.toString()).packs.map((p) => [p.id, p.sha256]));
    for (const p of catalog.packs) assert.equal(p.sha256, old.get(p.id), `${p.id}: same hash as Sprint 1`);
  }
});

// ---------------------------------------------------------------- Open Sprint 2 defects

test('DEF-1: an external link with an unquoted href, or after an attribute containing ">", still needs rel="noopener"', { todo: 'DEF-1 (Low, US-4): unquoted attribute values and ">" inside attribute values bypass the noopener and link rules' }, () => {
  for (const html of ['<p><a href=https://example.com>Example</a></p>', '<p><a title="a > b" href="https://example.com">Example</a></p>', '<p><a href=nope.html>Broken</a></p>']) {
    const s = site();
    insert(s, 'features.html', html);
    assert.equal(check(s).code, 1, `passed with ${html}`);
  }
});

test('DEF-2: a fact binding written with an upper-case attribute name is not silently skipped', { todo: 'DEF-2 (Low, US-2/US-4): DATA-FACT / DATA-FACT-HREF bindings are ignored by sync-facts --check' }, () => {
  const s = site();
  insert(s, 'features.html', '<p>Mac packs: <span DATA-FACT="macPackCount">999</span></p>');
  const r = check(s);
  assert.equal(r.code, 1, `stale 999 passed: ${r.all}`);
});

test('DEF-3: developer instructions are rejected in visitor text built by scripts and across inline markup', { todo: 'DEF-3 (Low, US-4): data.js / i18n dictionaries and "git&nbsp;clone" or "git <b>clone</b>" are not checked' }, () => {
  for (const [file, edit] of [
    ['features.html', (h) => h.replace('</main>', '<p>Run git&nbsp;clone to start</p></main>')],
    ['features.html', (h) => h.replace('</main>', '<p>Run git <b>clone</b> to start</p></main>')],
    ['data.js', (t) => t.replace('Use your phone or tablet to launch actions', 'Run npm install, then use your phone or tablet to launch actions')],
  ]) {
    const s = site();
    s.edit(file, edit);
    assert.equal(check(s).code, 1, `${file}: developer term passed`);
  }
});

test('DEF-4: the count-claim allowlist only covers the Mermaid nodes it was written for, so the sync never rewrites another sentence', { todo: 'DEF-4 (Low, US-4/DEF-3): allowlist entries match any claim in the file that ends with the keyword; sync-facts rewrites "2 computers" to "4 computers"' }, () => {
  const s = site();
  s.edit('docs/feature-guide.md', (t) => `${t}\nTip: you can send one file to 2 computers at once.\n`);
  s.run('sync-facts.mjs');
  assert.match(s.read('docs/feature-guide.md'), /send one file to 2 computers at once/, 'the sync changed the meaning of an unrelated sentence');
});
