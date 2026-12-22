// QA integration tests, Sprint 1: US-2 and US-3 acceptance criteria exercised through the real
// `node tools/sync-facts.mjs` command on a throwaway copy of the site (exit codes and output).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { makeSite, repo } from './site-copy.mjs';

const sites = [];
const site = () => { const s = makeSite(); sites.push(s); return s; };
after(() => sites.forEach((s) => s.remove()));

const catalog = JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8'));
const boundValues = (html, fact) => [...html.matchAll(new RegExp(`data-fact="${fact}"[^>]*>([^<]*)<`, 'g'))].map((m) => m[1]);

test('baseline: the committed site passes sync-facts --check (exit 0) and lists release blockers as warnings', () => {
  const s = site();
  const r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 0, r.all);
  assert.match(r.out, /Site facts are up to date\./);
  assert.match(r.err, /Release blocker: Google Play URL missing \(OI-1\)/);
});

test('US-2 Scenario: A changed fact updates every page, then --check passes', () => {
  const s = site();
  // Bind maxComputers on two more pages so the fact appears on three pages, as in the scenario.
  s.edit('features.html', (h) => h.replace('</main>', '<p>Up to <span data-fact="maxComputers">4</span> computers</p></main>'));
  s.edit('download.html', (h) => h.replace('</main>', '<p>Up to <span data-fact="maxComputers">4</span> computers</p></main>'));
  const withFact = s.pages().filter((p) => boundValues(s.read(p), 'maxComputers').length);
  assert.ok(withFact.length >= 3, `bound on ${withFact}`);
  s.facts({ maxComputers: 6 });
  assert.equal(s.run('sync-facts.mjs', '--check').code, 1, 'stale pages are detected before the sync');
  const sync = s.run('sync-facts.mjs');
  assert.equal(sync.code, 0, sync.all);
  for (const p of withFact) {
    const v = boundValues(s.read(p), 'maxComputers');
    assert.ok(v.length && v.every((x) => x === '6'), `${p} shows ${v}`);
  }
  const check = s.run('sync-facts.mjs', '--check');
  assert.equal(check.code, 0, check.all);
});

test('US-2 Scenario: Pack counts are derived from the catalogue (independent count)', () => {
  const s = site();
  const packs = catalog.packs.length;
  const mac = catalog.packs.filter((p) => (p.platforms || []).includes('mac')).length;
  // Counted a second way, from packs/ itself (Sprint 3 added packs, so no fixed number here).
  const metas = readdirSync(join(repo, 'packs')).filter((f) => f.endsWith('.meta.json'));
  assert.equal(packs, readdirSync(join(repo, 'packs')).filter((f) => f.endsWith('.nitrohub-pack.json')).length);
  assert.equal(mac, metas.filter((f) => JSON.parse(readFileSync(join(repo, 'packs', f), 'utf8')).platforms.includes('mac')).length);
  for (const f of [...s.pages(), 'docs/feature-guide.md']) {
    for (const v of boundValues(s.read(f), 'packCount')) assert.equal(v, String(packs), f);
    for (const v of boundValues(s.read(f), 'macPackCount')) assert.equal(v, String(mac), f);
  }
  // Removing two Mac packs from the catalogue changes both derived counts on the next sync.
  const smaller = { ...catalog, packs: catalog.packs.filter((p, i) => !(p.platforms || []).includes('mac') || i > 10).slice(0) };
  const dropped = catalog.packs.length - smaller.packs.length;
  assert.ok(dropped > 0);
  s.write('catalog.json', JSON.stringify(smaller));
  assert.equal(s.run('sync-facts.mjs').code, 0);
  assert.deepEqual(boundValues(s.read('docs/feature-guide.md'), 'packCount'), [String(packs - dropped)]);
  assert.deepEqual(boundValues(s.read('docs/feature-guide.md'), 'macPackCount'), [String(mac - dropped)]);
  // Typing a derived count into site-facts.json is refused.
  s.facts({ macPackCount: 43 });
  const r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /must not set derived facts \(macPackCount\)/);
});

test('US-2 Scenario: Hand-edited stale value is caught, naming the file and the expected value', () => {
  const s = site();
  s.edit('docs/feature-guide.md', (t) => t.replace(/(data-fact="macPackCount">)\d+/, '$143'));
  s.edit('features.html', (h) => h.replace('</main>', '<p><span data-fact="macPackCount">43</span> Mac packs</p></main>'));
  const r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  const mac = catalog.packs.filter((p) => (p.platforms || []).includes('mac')).length;
  assert.match(r.err, new RegExp(`features\\.html:\\d+: data-fact "macPackCount" \\(text\\) shows "43", expected "${mac}"`));
  assert.match(r.err, new RegExp(`docs/feature-guide\\.md:\\d+: data-fact "macPackCount" \\(text\\) shows "43", expected "${mac}"`));
  assert.match(r.err, /Site facts are out of date/);
  // --check never writes.
  assert.match(s.read('features.html'), /data-fact="macPackCount">43</);
});

test('US-2 Scenario: Unset URL fact never renders a broken link (set, then cleared)', () => {
  const s = site();
  s.facts({ googlePlayUrl: 'https://play.google.com/store/apps/details?id=hub&x=1' });
  assert.equal(s.run('sync-facts.mjs').code, 0);
  const shown = s.read('download.html').match(/<article[^>]*id="android"[\s\S]*?<\/article>/)[0];
  assert.doesNotMatch(shown.match(/<a\b[^>]*data-fact-href="googlePlayUrl"[^>]*>/)[0], /\shidden/);
  assert.match(shown, /href="https:\/\/play\.google\.com\/store\/apps\/details\?id=hub&amp;x=1"/);
  s.facts({ googlePlayUrl: '' });
  const r = s.run('sync-facts.mjs');
  assert.equal(r.code, 0, r.all);
  assert.match(r.err, /Release blocker: Google Play URL missing/);
  const hidden = s.read('download.html').match(/<article[^>]*id="android"[\s\S]*?<\/article>/)[0];
  assert.match(hidden.match(/<a\b[^>]*data-fact-href="googlePlayUrl"[^>]*>/)[0], /\shidden/);
  assert.doesNotMatch(hidden, /play\.google\.com\/store/);
  for (const p of s.pages()) assert.doesNotMatch(s.read(p), /<a\b[^>]*data-fact-href="googlePlayUrl"[^>]*\shref=/, p);
});

test('US-3 Scenario: Count claim without a fact binding is rejected by the check', () => {
  const s = site();
  s.edit('features.html', (h) => h.replace('</main>', '<p>Works with 43 Mac-compatible apps.</p></main>'));
  const r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /features\.html:\d+: count claim not bound to a site fact: "43 Mac-compatible"/);
});

test('idempotency: layout sync followed by facts sync leaves the committed pages unchanged', () => {
  const s = site();
  const before = Object.fromEntries(s.pages().map((p) => [p, s.read(p)]));
  assert.equal(s.run('sync-layout.mjs').code, 0);
  assert.equal(s.run('sync-facts.mjs').code, 0);
  assert.equal(s.run('sync-layout.mjs').code, 0);
  for (const p of s.pages()) assert.equal(s.read(p), before[p], `${p} changed`);
});

test('exploratory: invalid input is reported with a clear message and exit code 1', () => {
  const s = site();
  s.write('site-facts.json', '{ "maxComputers": 4, ');
  let r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /^sync-facts: /m);
  s.write('site-facts.json', '[]');
  r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /must be a JSON object/);
  const t = site();
  t.edit('features.html', (h) => h.replace('</main>', '<p><span data-fact="noSuchFact">x</span></p></main>'));
  r = t.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /features\.html:\d+: unknown fact "noSuchFact"/);
  const u = site();
  u.write('catalog.json', '{"packs": 3}');
  r = u.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 1);
  assert.match(r.err, /"packs" array/);
});

test('exploratory: concurrency (two syncs at once on the same site produce a consistent result)', async () => {
  const { spawn } = await import('node:child_process');
  const s = site();
  s.facts({ maxComputers: 5, macVersion: '2.0.0', macReleaseDate: '2026-12-01' });
  const runOnce = () => new Promise((ok) => { const c = spawn(process.execPath, [s.path('tools/sync-facts.mjs')], { cwd: s.dir }); c.on('exit', ok); });
  const codes = await Promise.all([runOnce(), runOnce(), runOnce()]);
  assert.deepEqual(codes, [0, 0, 0]);
  const r = s.run('sync-facts.mjs', '--check');
  assert.equal(r.code, 0, r.all);
  assert.match(s.read('download.html'), /data-fact="macVersion">2\.0\.0</);
});

test('exploratory: boundary values (0 is shown, special characters are escaped)', () => {
  const s = site();
  s.facts({ maxComputers: 0, macVersion: '1.8.0 <beta> & "rc"', macReleaseDate: '2026-11-20' });
  assert.equal(s.run('sync-facts.mjs').code, 0);
  assert.deepEqual([...new Set(boundValues(s.read('index.html'), 'maxComputers'))], ['0']);
  assert.match(s.read('download.html'), /data-fact="macVersion">1\.8\.0 &lt;beta&gt; &amp; "rc"</);
  assert.equal(s.run('sync-facts.mjs', '--check').code, 0, 'escaped output is stable');
});
