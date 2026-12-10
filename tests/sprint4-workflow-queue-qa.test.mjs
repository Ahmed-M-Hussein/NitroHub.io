// QA (Sprint 4, targeted pass): "Workflows, actions and the queue" site content and the
// catalog.yml concurrency / push behaviour. Tests that document an open defect carry
// { todo: 'WQ-n ...' }: they state the expected behaviour, are reported, and do not fail the run.
// Nothing here writes to the working tree.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { read } from './helpers.mjs';
import { makeSite, repo } from './integration/site-copy.mjs';

const cleanup = [];
after(() => { for (const f of cleanup.splice(0)) f(); });

// ---------- helpers ----------

const guide = () => read('docs/feature-guide.md');

/** GitHub heading slugs for a markdown document (code fences ignored, duplicates suffixed). */
function slugs(md) {
  const text = md.replace(/```[\s\S]*?```/g, '');
  const seen = new Map();
  const ids = new Set();
  for (const m of text.matchAll(/^#{1,6} (.+)$/gm)) {
    const base = m[1].trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
    const n = seen.get(base);
    seen.set(base, n == null ? 0 : n + 1);
    ids.add(n == null ? base : `${base}-${n + 1}`);
  }
  return ids;
}

/** Loads i18n.js (and optionally i18n-features.js) in a vm; returns t(lang, key) with no English fallback. */
function dictionaries({ features = true } = {}) {
  const document = { title: '', documentElement: { dataset: {} }, querySelectorAll: () => [], querySelector: () => null, dispatchEvent() {} };
  const window = {};
  const ctx = { window, document, navigator: { language: 'en' }, localStorage: { getItem: () => null, setItem() {} }, CustomEvent: class {} };
  runInNewContext(read('i18n.js'), ctx);
  ctx.NDI18N = window.NDI18N;
  if (features) runInNewContext(read('i18n-features.js'), ctx);
  return (lang, key) => { window.NDI18N.set(lang); return window.NDI18N.t(key); };
}

/** data-i18n and data-i18n-attr keys in an HTML page. */
function pageKeys(html) {
  const keys = new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const p of m[1].split(',')) keys.add(p.split('=')[1]);
  return keys;
}

/** Runs deckui.js against a fake DOM for every profile; returns { keys passed to tr(), nav labels }. */
function deckStrings() {
  const used = new Set();
  const mk = (tag) => ({ tag, className: '', children: [], dataset: {}, style: { setProperty() {} }, attrs: {}, textContent: '',
    append(...k) { this.children.push(...k); }, replaceChildren() { this.children = []; }, setAttribute(a, v) { this.attrs[a] = v; },
    addEventListener() {}, hasAttribute() { return false; }, classList: { add() {}, remove() {} } });
  let host = null;
  for (const profile of ['dev', 'creative', 'meeting']) {
    host = mk('div'); host.dataset.profile = profile;
    const h = host;
    const document = { createElement: mk,querySelectorAll: (s) => (s === '.deckui' ? [h] : []), addEventListener() {}, hidden: false };
    runInNewContext(read('deckui.js'), { window: { NDI18N: { t: (k) => { used.add(k); return `«${k}»`; } } }, document, matchMedia: () => ({ matches: true }), setInterval() {}, setTimeout() {} });
  }
  const nav = host.children.find((c) => c.className === 'du-nav');
  return { used, nav: nav.children.map((c) => c.textContent) };
}

const catalogYml = () => read('.github/workflows/catalog.yml');

// ---------- A. Site content ----------

test('WQ-A1: the guide TOC entry "Workflows, actions and the queue" resolves to its section heading', () => {
  const g = guide();
  assert.match(g, /^7\. \[Workflows, actions and the queue\]\(#workflows-actions-and-the-queue\)$/m);
  assert.match(g, /^## Workflows, actions and the queue$/m);
  assert.ok(slugs(g).has('workflows-actions-and-the-queue'));
});

test('WQ-A2: every in-page anchor link in the feature guide resolves to a heading', () => {
  const g = guide();
  const ids = slugs(g);
  const broken = [...g.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]).filter((a) => !ids.has(a));
  assert.deepEqual(broken, []);
});

test('WQ-A3: the Queue page, Mac Preferences row, walkthrough step 9 and telemetry note agree on the queue', () => {
  const g = guide();
  assert.match(g, /^\| Queue \| Workflow queue, schedules and run history\. \|$/m);
  assert.match(g, /^\| Mac Preferences \| Mac agent \| [^|]*\bWorkflows, Queue\b[^|]*\|$/m);
  assert.match(g, /^9\. \*\*Build a workflow\.\*\* .*list variable sourced from Git branches.*condition.*Queue.*schedule/m);
  assert.match(g, /global process, terminal, queue, calendar and screenshot telemetry is withheld/);
  // Terms used in step 9 exist in the Workflows table.
  const section = g.split('## Workflows, actions and the queue')[1].split('\n## ')[0];
  for (const term of ['Conditions', 'Typed variables', '`gitBranches`', 'Queue', 'Scheduling', 'Run history']) assert.ok(section.includes(term), term);
  // The architecture diagram and the mock-up name the same five tablet pages.
  assert.match(g, /Home, Process, Queue,<br\/>Meetings, Settings/);
});

test('WQ-A4: the mock-up navigation (deckui.js) lists the guide\'s tablet pages, each through tr()', () => {
  const { used, nav } = deckStrings();
  assert.deepEqual(nav, ['«Home»', '«Process»', '«Queue»', '«Meetings»', '«Settings»']);
  for (const k of ['Home', 'Process', 'Queue', 'Meetings', 'Settings', '2 jobs']) assert.ok(used.has(k), k);
  const g = guide();
  for (const page of ['Home', 'Process', 'Queue', 'Meetings', 'Settings']) assert.match(g, new RegExp(`^\\| ${page} \\| `, 'm'), page);
});

test('WQ-A5: the deck nav labels and the "Queue" / "2 jobs" chip have French and Arabic translations', () => {
  const t = dictionaries({ features: false });
  for (const k of ['Home', 'Process', 'Queue', 'Meetings', 'Settings', '2 jobs']) {
    for (const lang of ['fr', 'ar']) assert.notEqual(t(lang, k), k, `${lang}: ${k}`);
  }
});

test('WQ-A6: every deck string except brand/technical names is translated in Arabic (no untranslated English)', () => {
  const t = dictionaries({ features: false });
  const { used } = deckStrings();
  const brandOrTech = new Set(['Lint', 'Git pull', 'CPU', 'Spotify', 'main', 'Web', 'PNG', 'deck.front']);
  const missing = [...used].filter((k) => !brandOrTech.has(k) && !/^\d/.test(k) && t('ar', k) === k);
  assert.deepEqual(missing, []);
});

test('WQ-A7: features.html, index.html and data.js have no missing FR or AR keys', () => {
  const tf = dictionaries();
  const ti = dictionaries({ features: false });
  const miss = [];
  for (const k of pageKeys(read('features.html'))) for (const l of ['fr', 'ar']) if (tf(l, k) === k) miss.push(`features.html ${l} ${k}`);
  for (const k of pageKeys(read('index.html'))) for (const l of ['fr', 'ar']) if (ti(l, k) === k) miss.push(`index.html ${l} ${k}`);
  const ctx = { window: {} };
  runInNewContext(read('data.js'), ctx);
  const strings = new Set(['All']);
  for (const rows of Object.values(ctx.window.ND)) for (const row of rows) for (const s of row) strings.add(s);
  for (const s of strings) for (const l of ['fr', 'ar']) if (tf(l, s) === s) miss.push(`data.js ${l} ${s}`);
  assert.deepEqual(miss, []);
});

test('WQ-A8: the data.js Automation entries describe workflows, queue, schedules and progress, and are translated', () => {
  const ctx = { window: {} };
  runInNewContext(read('data.js'), ctx);
  const auto = ctx.window.ND.features.filter((f) => f[0] === 'Automation');
  assert.equal(auto.length, 2);
  assert.match(auto[0][2], /workflows.*queue.*schedule.*progress/i);
  const t = dictionaries();
  assert.match(t('fr', auto[0][2]), /workflows.*file.*planifiez.*progression/i);
  assert.match(t('ar', auto[0][2]), /سير عمل.*الطابور.*جدول/);
  assert.equal(t('fr', 'Automation'), 'Automatisation');
  assert.equal(t('ar', 'Automation'), 'الأتمتة');
});

test('WQ-A9: one word for "queue" per language across homepage, features page and mock-up', () => {
  const t = dictionaries();
  const ti = dictionaries({ features: false });
  // FR: "file d'attente" / "en file"; AR: "الطابور".
  for (const k of ['m5.3', 'comp.nd', 'b4.s', 'f2.alt', 'f2.p']) {
    assert.match(ti('fr', k), /file/i, `fr ${k}`);
    assert.match(ti('ar', k), /الطابور/, `ar ${k}`);
  }
  assert.match(t('fr', 'x.c2p'), /en file/);
  assert.match(t('ar', 'x.c2p'), /الطابور/);
  assert.equal(ti('fr', 'Queue'), "File d'attente");
  assert.equal(ti('ar', 'Queue'), 'الطابور');
});

test('WQ-A10: the image the homepage uses for the queue exists', () => {
  assert.match(read('index.html'), /src="assets\/media\/shot-queue\.jpg"/);
  assert.doesNotThrow(() => read('assets/media/shot-queue.jpg'));
});

test('WQ-6: the guide\'s "explorable feature map" claim points at the page that has the map', () => {
  const line = guide().split('\n').find((l) => l.includes('explorable feature map'));
  const [, target, fragment] = line.match(/\]\(\.\.\/([^)#]+)(?:#([^)]+))?\)/);
  assert.equal(target, 'index.html');
  assert.equal(fragment, 'map');
  assert.match(read(target), /id="map"/);
});

// ---------- B. CI: catalog.yml concurrency and push ----------

test('WQ-B1: catalog.yml serializes rebuilds (group "catalog", cancel-in-progress false) and checks out main', () => {
  const y = catalogYml();
  assert.match(y, /^concurrency:\n {2}group: catalog\n {2}cancel-in-progress: false$/m);
  assert.match(y, /- uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}ref: main\n {10}persist-credentials: false/);
  assert.match(y, /^permissions:\n {2}contents: write\n\n/m);
  assert.match(y, /^ {4}timeout-minutes: 10$/m);
  assert.match(y, /^on:\n {2}push:\n {4}branches: \[main\]/m);
});

test('WQ-B2: validate.yml and site.yml do not share or cancel the catalog concurrency group and stay read-only', () => {
  for (const f of ['validate.yml', 'site.yml']) {
    const y = read(`.github/workflows/${f}`);
    assert.doesNotMatch(y, /concurrency:/, f);
    assert.match(y, /^permissions:\n {2}contents: read$/m, f);
    assert.match(y, /^on:\n {2}pull_request:/m, f);
    const code = y.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    assert.doesNotMatch(code, /pull_request_target|git push/, f);
  }
});

test('WQ-3: catalog.yml trigger paths cover every local module build-catalog.mjs imports (directly or through tools/lib)', () => {
  const paths = catalogYml().match(/paths: \[([^\]]+)\]/)[1].split(',').map((s) => s.trim().replace(/'/g, ''));
  // GitHub path filters: ** matches across folders, * within one folder.
  const globs = paths.map((g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`));
  const covered = (f) => globs.some((g) => g.test(f));
  // Every local module reachable from build-catalog.mjs, plus the schema it imports.
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const dir = file.split('/').slice(0, -1).join('/');
    for (const m of read(file).matchAll(/(?:from|import) '(\.{1,2}\/[^']+)'/g)) walk(join(dir, m[1]).replace(/\\/g, '/'));
  };
  walk('tools/build-catalog.mjs');
  assert.ok(seen.has('tools/lib/regular-file.mjs') && seen.has('pack-schema.js'), [...seen].join(', '));
  assert.deepEqual([...seen].filter((f) => !covered(f)), []);
  // The data and rules it reads.
  for (const f of ['packs/tags.json', 'packs/source-domains.json', 'packs/changelog.json', 'packs/zoom.meta.json', 'tools/quality-config.json', 'tools/maintainers.json', 'tools/quality-baseline.json']) assert.ok(covered(f), f);
  assert.equal(covered('docs/feature-guide.md'), false);
});

/** Runs a script as GitHub's default run shell does (bash -eo pipefail). */
const runStep = (script, cwd) => spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], { cwd, encoding: 'utf8', env: { ...process.env, GITHUB_TOKEN: 'dummy' } });

/** Extracts the "Commit catalog.json if it changed" run script from catalog.yml. */
function pushScript() {
  const y = catalogYml().replace(/\r\n/g, '\n');
  const block = y.split('- name: Commit catalog.json if it changed')[1].split('run: |\n')[1];
  return block.split('\n').filter((l) => l.startsWith('          ') || l === '').map((l) => l.slice(10)).join('\n');
}

/** Bare "origin" with main, plus a runner clone checked out at the tip (as actions/checkout ref: main). */
function raceFixture({ shallow = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'nh-wq-'));
  cleanup.push(() => rmSync(dir, { recursive: true, force: true }));
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const origin = join(dir, 'origin.git'); const seed = join(dir, 'seed'); const runner = join(dir, 'runner'); const other = join(dir, 'other');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'clone', '-q', origin, seed);
  writeFileSync(join(seed, 'catalog.json'), '{"packs":[]}\n');
  writeFileSync(join(seed, 'README.md'), 'x\n');
  // A stand-in for tools/build-catalog.mjs (used when catalog.json conflicts and is rebuilt).
  mkdirSync(join(seed, 'tools'));
  writeFileSync(join(seed, 'tools', 'build-catalog.mjs'), "import { writeFileSync } from 'node:fs';\nwriteFileSync('catalog.json', '{\"packs\":[\"rebuilt\"]}\\n');\n");
  git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'base'); git(seed, 'push', '-q', 'origin', 'HEAD:main');
  // actions/checkout fetches with depth 1 by default; { shallow: true } reproduces that (re-test, fix loop 2).
  if (shallow) git(dir, 'clone', '-q', '--depth', '1', pathToFileURL(origin).href, runner);
  else git(dir, 'clone', '-q', origin, runner);
  git(dir, 'clone', '-q', origin, other);
  return { dir, origin, runner, other, git };
}

test('WQ-B3: the catalog push step commits and pushes when nothing else moved main', () => {
  const { runner, origin, git } = raceFixture();
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  const r = runStep(pushScript(), runner);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(git(origin, 'log', '-1', '--format=%s', 'main'), 'Rebuild catalog.json');
});

test('WQ-1: a commit landing on main while the rebuild runs does not make the catalog push fail', () => {
  const { runner, other, origin, git } = raceFixture();
  // The runner has checked out main and rebuilt catalog.json ...
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  // ... meanwhile a docs-only merge (outside the catalog paths filter, so no follow-up rebuild) lands on main.
  writeFileSync(join(other, 'README.md'), 'docs change\n');
  git(other, 'commit', '-q', '-am', 'docs'); git(other, 'push', '-q', 'origin', 'HEAD:main');
  const r = runStep(pushScript(), runner);
  assert.equal(r.status, 0, `push step failed:\n${r.stderr}`);
  assert.equal(git(origin, 'show', 'main:catalog.json'), '{"packs":[1]}');
  // The rebuild commit sits on top of the docs commit, which is kept.
  assert.equal(git(origin, 'log', '--format=%s', '-2', 'main'), 'Rebuild catalog.json\ndocs');
  assert.match(r.stdout, /Push rejected \(attempt 1 of 5\)/);
});

test('WQ-1: when catalog.json also changed on main, the step rebuilds it from the new tip instead of failing', () => {
  const { runner, other, origin, git } = raceFixture();
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  // Another commit on main changed catalog.json too, so the rebase conflicts.
  writeFileSync(join(other, 'catalog.json'), '{"packs":[2]}\n');
  git(other, 'commit', '-q', '-am', 'other'); git(other, 'push', '-q', 'origin', 'HEAD:main');
  const r = runStep(pushScript(), runner);
  assert.equal(r.status, 0, `push step failed:\n${r.stderr}`);
  assert.equal(git(origin, 'show', 'main:catalog.json'), '{"packs":["rebuilt"]}');
  assert.equal(git(origin, 'log', '--format=%s', '-2', 'main'), 'Rebuild catalog.json\nother');
  assert.equal(git(runner, 'status', '--porcelain'), '', 'no rebase left in progress');
});

test('WQ-1: the push retry loop is bounded and the token is only ever a masked header', () => {
  const script = pushScript();
  assert.match(script, /^for attempt in 1 2 3 4 5; do$/m);
  assert.match(script, /^ {2}if git -c "\$header" push origin HEAD:main; then exit 0; fi$/m);
  assert.match(script, /^ {2}git -c "\$header" fetch -q origin main$/m);
  assert.match(script, /^exit 1$/m);
  assert.ok(script.indexOf('::add-mask::') < script.indexOf('push origin'));
});

test('WQ-2: the catalog.yml header comment describes GitHub concurrency accurately', () => {
  const header = catalogYml().split('\non:')[0];
  assert.doesNotMatch(header, /never cancelled/);
  assert.doesNotMatch(header, /cannot race on git push/);
  assert.match(header, /at most one PENDING run per group/);
  assert.match(header, /older pending run is superseded/);
  assert.match(header, /checks out the tip of main/);
  assert.match(header, /fetches, rebases onto origin\/main and retries/);
  // WQ-4: the header names the branch-protection bypass the push depends on.
  assert.match(header, /github-actions app must be allowed to bypass/);
});

/**
 * A pack pull request in a site copy that has packs/: a new pack (a copy of Ableton Live) is added
 * and catalog.json is left alone, as CONTRIBUTING says. The guide row is added by addRow().
 */
function packPr({ official = true } = {}) {
  const site = makeSite({ packs: true });
  cpSync(join(repo, 'assets'), join(site.dir, 'assets'), { recursive: true }); // pages link to images
  cleanup.push(() => site.remove());
  const catalogBefore = site.read('catalog.json');
  site.write('packs/aaanewpack.nitrohub-pack.json', site.read('packs/ableton.nitrohub-pack.json'));
  const meta = JSON.parse(site.read('packs/ableton.meta.json'));
  site.write('packs/aaanewpack.meta.json', JSON.stringify({ ...meta, name: 'AAA New Pack', official }, null, 2) + '\n');
  return { site, catalogBefore, count: JSON.parse(catalogBefore).packs.length };
}
const addRow = (site) => site.edit('docs/feature-guide.md', (s) => s.replace('| Ableton Live | Windows, Mac |', '| AAA New Pack | Windows, Mac |\n| Ableton Live | Windows, Mac |'));

test('WQ-5: a pack PR that follows CONTRIBUTING (guide row added, counts synced, catalog.json left to the bot) passes site.yml\'s check-site', () => {
  const contributing = read('CONTRIBUTING.md');
  assert.match(contributing, /You do not need to update `catalog.json`/);
  // The two CONTRIBUTING rules agree: the guide check reads packs/, never catalog.json.
  assert.match(contributing, /compares that table with the official packs in `packs\/`/);
  assert.match(contributing, /It does not read `catalog.json`, which is only rebuilt after the merge/);
  assert.doesNotMatch(contributing, /compares that table with `catalog.json`/);
  const { site, catalogBefore, count } = packPr();
  addRow(site);
  const sync = site.run('sync-facts.mjs');
  assert.equal(sync.code, 0, sync.all);
  assert.ok(site.read('docs/feature-guide.md').includes(`<span data-fact="packCount">${count + 1}</span>`), 'the counts follow packs/');
  const r = site.run('check-site.mjs');
  assert.equal(r.code, 0, r.all);
  assert.equal(site.read('catalog.json'), catalogBefore, 'catalog.json is left to catalog.yml');
});

test('WQ-5: a pack PR that forgets the guide row or the counts fails check-site on the PR itself, naming the fix', () => {
  const { site, count } = packPr();
  let r = site.run('check-site.mjs');
  assert.equal(r.code, 1);
  assert.match(r.err, /docs\/feature-guide\.md: pack list is missing "AAA New Pack" \(aaanewpack\) from packs\/; add the row: \| AAA New Pack \| Windows, Mac \|/);
  addRow(site);
  r = site.run('check-site.mjs');
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.err, /pack list/);
  assert.match(r.err, new RegExp(`data-fact "packCount" \\(text\\) shows "${count}", expected "${count + 1}"`));
});

test('WQ-5: after the merge, catalog.yml\'s rebuild of catalog.json leaves check-site green for the next PR', async () => {
  const { catalogText, sourceCatalog } = await import('../tools/build-catalog.mjs');
  const { site } = packPr();
  addRow(site);
  assert.equal(site.run('sync-facts.mjs').code, 0);
  // What catalog.yml commits after the merge: catalog.json rebuilt from the merged packs/.
  site.write('catalog.json', catalogText(sourceCatalog(site.dir).packs));
  assert.match(site.read('catalog.json'), /"name": "AAA New Pack"/);
  const r = site.run('check-site.mjs');
  assert.equal(r.code, 0, r.all);
});

test('WQ-5 + WQ-7: a community pack PR (official: false) needs no guide row', () => {
  const { site } = packPr({ official: false });
  assert.equal(site.run('sync-facts.mjs').code, 0);
  const r = site.run('check-site.mjs');
  assert.equal(r.code, 0, r.all);
});

test('WQ-7: the guide pack-list check only requires official packs (a merged community pack does not break check-site)', async () => {
  const { checkGuidePackList } = await import('../tools/lib/guide-packs.mjs');
  const catalog = JSON.parse(read('catalog.json'));
  const community = { ...catalog.packs[0], id: 'community-x', name: 'Community X', official: false };
  const errors = checkGuidePackList(read('docs/feature-guide.md'), { ...catalog, packs: [...catalog.packs, community] });
  assert.deepEqual(errors, []);
});

// ---------- Re-test after fix loop 2 (regression checks and new defects WQ-8, WQ-9) ----------

const runStepWith = (script, cwd, token) => spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], { cwd, encoding: 'utf8', env: { ...process.env, GITHUB_TOKEN: token } });
const rejectAll = (origin) => { const hook = join(origin, 'hooks', 'pre-receive'); writeFileSync(hook, '#!/bin/sh\necho "protected branch" >&2\nexit 1\n'); spawnSync('chmod', ['+x', hook]); };

test('WQ-1 re-test: the retry works from a shallow (depth 1) checkout, as actions/checkout makes', () => {
  const { runner, other, origin, git } = raceFixture({ shallow: true });
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  for (const n of [1, 2]) { writeFileSync(join(other, 'README.md'), `docs ${n}\n`); git(other, 'commit', '-q', '-am', `docs${n}`); }
  git(other, 'push', '-q', 'origin', 'HEAD:main');
  const r = runStep(pushScript(), runner);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(git(origin, 'log', '--format=%s', '-3', 'main'), 'Rebuild catalog.json\ndocs2\ndocs1');
});

test('WQ-1 re-test: a push that is always refused stops at once, exits 1, and never prints the raw token or stores it', () => {
  const { runner, origin, git } = raceFixture();
  rejectAll(origin);
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  const token = 'ghs_QAreTestToken0123456789';
  const r = runStepWith(pushScript(), runner, token);
  assert.equal(r.status, 1);
  assert.equal((r.stderr.match(/\[remote rejected\]/g) ?? []).length, 1, 'pushed once');
  assert.match(r.stdout, /::error::Push refused although main has not moved/);
  assert.equal((r.stdout + r.stderr).includes(token), false, 'raw token printed');
  // The base64 header value appears only in the ::add-mask:: command, which the runner hides.
  const b64 = Buffer.from(`x-access-token:${token}`).toString('base64');
  assert.deepEqual((r.stdout + r.stderr).split('\n').filter((l) => l.includes(b64)), [`::add-mask::${b64}`]);
  assert.equal(spawnSync('git', ['config', '--local', '--list'], { cwd: runner, encoding: 'utf8' }).stdout.includes(b64), false, 'token in .git/config');
  assert.equal(git(origin, 'log', '-1', '--format=%s', 'main'), 'base', 'origin unchanged');
});

test('WQ-9: a permanent push refusal (protected branch, auth) is not reported as "main moved" and is not retried with a "re-run" hint', () => {
  const { runner, origin } = raceFixture();
  rejectAll(origin);
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  const r = runStep(pushScript(), runner);
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stdout, /main moved/);
  assert.doesNotMatch(r.stdout, /re-run this workflow/);
});

test('WQ-9: when main moves before every push, the step stops after 5 attempts without a last rebase', () => {
  const { runner, other, git } = raceFixture();
  // A client-side hook lands a new commit on main just before each push from the runner.
  const hook = join(runner, '.git', 'hooks', 'pre-push');
  const dir = other.replaceAll('\\', '/');
  writeFileSync(hook, '#!/bin/sh\nunset GIT_DIR GIT_WORK_TREE GIT_CONFIG_PARAMETERS\ncd "' + dir + '" && git commit -q --allow-empty -m moved && git push -q origin HEAD:main\n');
  spawnSync('chmod', ['+x', hook]);
  writeFileSync(join(runner, 'catalog.json'), '{"packs":[1]}\n');
  const r = runStep(pushScript(), runner);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal((r.stdout.match(/Push rejected \(attempt \d of 5\)/g) ?? []).length, 5);
  assert.equal((r.stdout.match(/Rebasing onto origin\/main/g) ?? []).length, 4);
  assert.match(r.stdout, /::error::Could not push the catalog\.json rebuild after 5 attempts/);
  assert.notEqual(git(other, 'log', '-1', '--format=%s'), 'Rebuild catalog.json');
});

test('WQ-5 re-test: renaming an official pack or changing its platforms in packs/ fails check-site on the PR, and the checks write nothing', () => {
  const site = makeSite({ packs: true });
  cpSync(join(repo, 'assets'), join(site.dir, 'assets'), { recursive: true });
  cleanup.push(() => site.remove());
  const snapshot = () => ['catalog.json', 'docs/feature-guide.md', 'index.html', 'packs/keynote.meta.json'].map((f) => site.read(f)).join('\0');
  assert.equal(site.run('check-site.mjs').code, 0);
  const meta = JSON.parse(site.read('packs/keynote.meta.json'));
  site.write('packs/keynote.meta.json', JSON.stringify({ ...meta, name: 'Apple Keynote' }, null, 2) + '\n');
  const before = snapshot();
  let r = site.run('check-site.mjs');
  assert.equal(r.code, 1);
  assert.match(r.err, /pack list names "Keynote", which is not an official pack in packs\//);
  assert.match(r.err, /pack list is missing "Apple Keynote" \(keynote\) from packs\/; add the row: \| Apple Keynote \| Mac \|/);
  assert.equal(site.run('sync-facts.mjs', '--check').code, 0);
  assert.equal(snapshot(), before, 'check-site and sync-facts --check wrote nothing');
  site.write('packs/keynote.meta.json', JSON.stringify({ ...meta, platforms: ['mac', 'windows'] }, null, 2) + '\n');
  r = site.run('check-site.mjs');
  assert.equal(r.code, 1);
  assert.match(r.err, /pack list shows "Keynote" on Mac, packs\/ has Windows, Mac/);
});

test('WQ-8: a community pack PR that follows CONTRIBUTING ("Community packs need neither") passes check-site, and the guide\'s "official packs" count matches its table', () => {
  const { site } = packPr({ official: false });
  // No guide row and no sync-facts run, as CONTRIBUTING.md:180 says.
  const r = site.run('check-site.mjs');
  assert.equal(r.code, 0, r.all);
  // And once the counts are synced, "<n> official packs" in the guide equals the table's official rows.
  site.run('sync-facts.mjs');
  const g = site.read('docs/feature-guide.md');
  const stated = Number(g.match(/<span data-fact="packCount">(\d+)<\/span> official packs/)[1]);
  const rows = g.split('<!-- pack-list:start -->')[1].split('<!-- pack-list:end -->')[0].split('\n').filter((l) => /^\| (?!Pack \||---)/.test(l)).length;
  assert.equal(stated, rows);
});
