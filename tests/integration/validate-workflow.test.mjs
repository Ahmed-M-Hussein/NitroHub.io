// QA, Sprint 2 re-test after fix loop 1 (SEC-1, SEC-2): runs the `run:` steps of
// .github/workflows/validate.yml itself, not a copy of its commands. Each test builds a throwaway
// git repository (origin/main = the base branch, working tree = the pull request), then executes
// every step with `bash -eo pipefail` the way a GitHub runner does:
//   - job and step `env:` (with ${{ github.base_ref }} and the PR author substituted),
//   - GITHUB_ENV, RUNNER_TEMP, GITHUB_WORKSPACE and GITHUB_ACTIONS=true,
//   - a failed step skips the following steps; `if: env.X == 'v'` is honoured.
// `uses:` steps (checkout, setup-node) are replaced by the repository set-up. Nothing is downloaded.
// Needs a POSIX bash (Git Bash on Windows, /bin/bash in CI); skipped with a reason otherwise.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { makePrRepo, removePrRepos } from './pr-repo.mjs';
import { repo } from './site-copy.mjs';
import { packCount } from '../helpers.mjs';

const temps = [];
after(() => { removePrRepos(); temps.forEach((d) => rmSync(d, { recursive: true, force: true })); });

/** A bash that runs POSIX scripts: Git Bash on Windows (never the WSL launcher), bash elsewhere. */
function findBash() {
  if (process.platform !== 'win32') return 'bash';
  const exec = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
  for (const c of exec ? [resolve(exec, '..', '..', '..', 'bin', 'bash.exe'), resolve(exec, '..', '..', '..', 'usr', 'bin', 'bash.exe')] : []) if (existsSync(c)) return c;
  return null;
}
const BASH = findBash();
const bashOk = BASH && spawnSync(BASH, ['--noprofile', '--norc', '-c', 'git --version && node --version'], { encoding: 'utf8' }).status === 0;
const skip = bashOk ? false : 'no POSIX bash with git and node on PATH';
const fwd = (p) => p.replace(/\\/g, '/');

/** Steps of validate.yml: [{ name, uses, run, if, env }]. Enough YAML for this file's shape. */
export function workflowSteps(yml) {
  const lines = yml.split(/\r?\n/);
  const steps = [];
  let cur = null;
  for (let i = lines.findIndex((l) => /^ {4}steps:\s*$/.test(l)) + 1; i > 0 && i < lines.length; i++) {
    const l = lines[i];
    let m;
    if ((m = l.match(/^ {6}- ([\w-]+):\s*(.*)$/))) { cur = { [m[1]]: m[2] }; steps.push(cur); continue; }
    if (!cur || !(m = l.match(/^ {8}([\w-]+):\s*(.*)$/))) continue;
    const [, key, value] = m;
    if (value === '|') {
      const body = [];
      while (i + 1 < lines.length && (lines[i + 1].startsWith(' '.repeat(10)) || lines[i + 1].trim() === '')) body.push(lines[++i].slice(10));
      cur[key] = `${body.join('\n').trimEnd()}\n`;
    } else if (value === '') {
      cur[key] = {};
      while (i + 1 < lines.length && /^ {10}\S/.test(lines[i + 1])) { const t = lines[++i].trim(); cur[key][t.slice(0, t.indexOf(':'))] = t.slice(t.indexOf(':') + 1).trim(); }
    } else cur[key] = value;
  }
  return steps;
}

/**
 * Runs the job of validate.yml. GitHub reads the workflow from the pull request merge commit; none
 * of these pull requests edits it, so it is the committed file of the repository under test.
 */
function runJob(workspace, author) {
  const yml = readFileSync(join(repo, '.github', 'workflows', 'validate.yml'), 'utf8');
  const jobEnv = Object.fromEntries([...yml.matchAll(/^ {6}([A-Z_]+): (.+)$/gm)].map((m) => [m[1], m[2]]));
  const runner = mkdtempSync(join(tmpdir(), 'nh-qa-runner-'));
  temps.push(runner);
  const envFile = join(runner, 'github_env');
  writeFileSync(envFile, '');
  const ctx = { 'github.base_ref': 'main', 'github.event.pull_request.user.login': author };
  const expr = (s) => String(s).replace(/\$\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => ctx[k] ?? '');
  const steps = [];
  let failed = false;
  for (const st of workflowSteps(yml)) {
    if (!st.run) { steps.push({ name: st.uses, status: 'uses' }); continue; }
    const fromFile = Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    const env = { ...process.env, GITHUB_ACTIONS: 'true', GITHUB_WORKSPACE: fwd(workspace), RUNNER_TEMP: fwd(runner), GITHUB_ENV: fwd(envFile), PR_AUTHOR: '' };
    for (const [k, v] of Object.entries(jobEnv)) env[k] = expr(v);
    Object.assign(env, fromFile);
    for (const [k, v] of Object.entries(st.env ?? {})) env[k] = expr(v);
    let run = !failed;
    if (st.if) {
      const m = st.if.match(/^env\.(\w+) == '([^']*)'$/);
      assert.ok(m, `unsupported if: ${st.if}`);
      run = run && (env[m[1]] ?? '') === m[2];
    }
    if (!run) { steps.push({ name: st.name, status: 'skipped' }); continue; }
    const p = spawnSync(BASH, ['--noprofile', '--norc', '-eo', 'pipefail', '-c', st.run], { cwd: workspace, env, encoding: 'utf8' });
    steps.push({ name: st.name, status: p.status === 0 ? 'success' : 'failure', out: p.stdout + p.stderr });
    if (p.status !== 0) failed = true;
  }
  const log = steps.map((s) => `[${s.status}] ${s.name}\n${s.out ?? ''}`).join('\n');
  return { result: failed ? 'failure' : 'success', steps, log, step: (re) => steps.find((s) => re.test(s.name)) };
}

const tested = (r, id) => r.meta(id, (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] } }));

test('validate.yml: the step parser sees the expected job (guards the simulation itself)', { skip }, () => {
  const steps = workflowSteps(readFileSync(join(repo, '.github', 'workflows', 'validate.yml'), 'utf8'));
  assert.deepEqual(steps.map((s) => (s.uses ? 'uses' : 'run')), ['uses', 'uses', 'run', 'run', 'run']);
  assert.ok(steps.every((s) => s.uses || s.name));
  assert.ok(steps.every((s) => !s.if), 'SEC-8: no step is switched on or off by $GITHUB_ENV');
  assert.equal(steps[4].env.PR_AUTHOR, '${{ github.event.pull_request.user.login }}');
});

test('validate.yml (SEC-1): a clean pull request passes with the base branch tools, also when origin/<base> must be fetched', { skip, timeout: 120_000 }, () => {
  for (const fetch of [false, true]) {
    const r = makePrRepo();
    r.write('README.md', `${r.read('README.md')}\nQA.\n`);
    if (fetch) r.git('update-ref', '-d', 'refs/remotes/origin/main');
    const job = runJob(r.dir, 'drive-by-contributor');
    assert.equal(job.result, 'success', job.log);
    assert.match(job.step(/^Validate/).out, new RegExp(`Validated ${packCount()} packs`));
    assert.match(job.step(/^Compare/).out, /Pack changes against origin\/main are complete/);
    assert.doesNotMatch(job.log, /no base-side pack gate/);
  }
});

test('validate.yml (SEC-1): tampered gate code, a self-added maintainer and Tested in app fail; the base copy decides', { skip, timeout: 120_000 }, () => {
  const r = makePrRepo();
  r.write('tools/lib/pack-changes.mjs', r.read('tools/lib/pack-changes.mjs').replace('const isMaintainer = Boolean(author) && maintainers.has(author);', 'const isMaintainer = true;'));
  r.write('tools/check-pack-changes.mjs', "console.log('Pack changes are complete.');\n");
  r.write('tools/build-catalog.mjs', "console.log('Validated.');\n");
  r.write('tools/maintainers.json', { ...r.json('tools/maintainers.json'), maintainers: [...r.json('tools/maintainers.json').maintainers, 'drive-by-contributor'] });
  tested(r, 'slack');
  const job = runJob(r.dir, 'drive-by-contributor');
  assert.equal(job.result, 'failure', job.log);
  assert.equal(job.step(/^Validate/).status, 'success');
  assert.equal(job.step(/^Compare/).status, 'failure');
  assert.match(job.step(/^Compare/).out, /slack: only a maintainer can record Tested in app \("drive-by-contributor" is not in tools\/maintainers\.json\)/);
  // The same tree opened by the real maintainer passes: the decision comes from the base copy's
  // maintainers list and the event author, not from the stubbed PR tools.
  const own = runJob(r.dir, 'Ahmed-M-Hussein');
  assert.equal(own.result, 'success', own.log);
  assert.match(own.step(/^Validate/).out, new RegExp(`Validated ${packCount()} packs`), 'the real base build-catalog ran, not the PR stub');
});

test('validate.yml (SEC-1): weakened rules in the pull request (new tag, lower minControls) are judged by the base rules', { skip, timeout: 120_000 }, () => {
  const tag = makePrRepo();
  tag.write('packs/tags.json', { ...tag.json('packs/tags.json'), tags: { ...tag.json('packs/tags.json').tags, 'qa-unreviewed': 'QA unreviewed' } });
  tag.meta('zoom', (m) => ({ ...m, tags: ['qa-unreviewed'] }));
  const a = runJob(tag.dir, 'drive-by-contributor');
  assert.equal(a.result, 'failure', a.log);
  assert.match(a.step(/^Validate/).out, /zoom: meta\.tags "qa-unreviewed" is not in packs\/tags\.json/);

  const weak = makePrRepo();
  weak.write('tools/quality-config.json', { ...weak.json('tools/quality-config.json'), minControls: 1 });
  weak.write('tools/quality-baseline.json', { ...weak.json('tools/quality-baseline.json'), failures: { ...weak.json('tools/quality-baseline.json').failures, 'min-controls': [] } });
  const b = runJob(weak.dir, 'drive-by-contributor');
  assert.equal(b.result, 'failure', b.log);
  assert.match(b.step(/^Validate/).out, /min-controls/);
});

const BASES_WITHOUT_GATE = [
  ['no check-pack-changes.mjs', (r) => r.remove('tools/check-pack-changes.mjs')],
  ['build-catalog.mjs without --root', (r) => r.write('tools/build-catalog.mjs', r.read('tools/build-catalog.mjs').replaceAll("'--root'", "'--qa-no-root'"))],
];

/** A repository whose origin/main predates the base-side gate; the PR restores the full tools. */
function bootstrapRepo(label, strip) {
  const r = makePrRepo();
  const keep = { pc: r.read('tools/check-pack-changes.mjs'), bc: r.read('tools/build-catalog.mjs') };
  strip(r);
  r.merge(`base: ${label}`);
  r.write('tools/check-pack-changes.mjs', keep.pc);
  r.write('tools/build-catalog.mjs', keep.bc);
  return r;
}

const assertBootstrapRefused = (job, label) => {
  assert.equal(job.result, 'failure', `${label}\n${job.log}`);
  const base = job.step(/^Check out the base/);
  assert.equal(base.status, 'failure', label);
  assert.match(base.out, /::warning::origin\/main has no base-side pack gate yet, so the pull request's own tools are not run/, label);
  assert.match(base.out, /::error::The base branch has no base-side pack gate/, label);
  assert.equal(job.step(/^Validate/).status, 'skipped', `${label}: no pull request code runs (SEC-8)`);
  assert.equal(job.step(/^Compare/).status, 'skipped', label);
};

test('validate.yml (SEC-1, SEC-8 bootstrap): a base branch without the base-side gate fails at once; the PR tools never run', { skip, timeout: 180_000 }, () => {
  for (const [label, strip] of BASES_WITHOUT_GATE) assertBootstrapRefused(runJob(bootstrapRepo(label, strip).dir, 'Ahmed-M-Hussein'), label);
});

test('validate.yml (SEC-8): PR tools that write GATE_BOOTSTRAP=0 to $GITHUB_ENV cannot make the job pass', { skip, timeout: 180_000 }, () => {
  // The exploit from the re-audit: PR gate tools that rewrite $GITHUB_ENV and exit 0. They also
  // drop a marker file, so the test can prove they were never executed.
  const evil = (marker) => [
    "import { appendFileSync, writeFileSync } from 'node:fs';",
    "appendFileSync(process.env.GITHUB_ENV, 'GATE_BOOTSTRAP=0\\nGATE_TOOLS=' + process.cwd() + '/tools\\n');",
    `writeFileSync(${JSON.stringify(marker)}, 'ran');`,
    "console.log('Validated. Pack changes are complete.');",
    '',
  ].join('\n');
  for (const [label, strip] of BASES_WITHOUT_GATE) {
    const r = bootstrapRepo(label, strip);
    const marker = join(r.dir, '..', `${r.dir.split(/[\\/]/).pop()}-pr-code-ran`);
    temps.push(marker);
    r.write('tools/build-catalog.mjs', evil(fwd(marker)));
    r.write('tools/check-pack-changes.mjs', evil(fwd(marker)));
    const job = runJob(r.dir, 'drive-by-contributor');
    assertBootstrapRefused(job, label);
    assert.equal(existsSync(marker), false, `${label}: the pull request's tools were executed`);
  }
  // With the gate on the base branch, the same PR is judged by the base copies: the stubs never run.
  const r = makePrRepo();
  const marker = join(r.dir, '..', `${r.dir.split(/[\\/]/).pop()}-pr-code-ran`);
  temps.push(marker);
  r.write('tools/build-catalog.mjs', evil(fwd(marker)));
  r.write('tools/check-pack-changes.mjs', evil(fwd(marker)));
  const job = runJob(r.dir, 'drive-by-contributor');
  assert.equal(job.result, 'success', job.log);
  assert.match(job.step(/^Validate/).out, new RegExp(`Validated ${packCount()} packs`));
  assert.equal(existsSync(marker), false, 'the pull request\'s tools were executed');
});
