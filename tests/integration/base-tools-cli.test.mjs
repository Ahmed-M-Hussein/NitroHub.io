// Sprint 2 fix loop 1, SEC-1/SEC-2/SEC-3/SEC-5: the pull request gate runs the BASE branch's tools
// against the pull request tree, the way .github/workflows/validate.yml now does:
//   git worktree add --detach "$RUNNER_TEMP/base" "origin/$BASE_REF"
//   node "$RUNNER_TEMP/base/tools/build-catalog.mjs" --validate --root "$GITHUB_WORKSPACE"
//   PR_AUTHOR=<login> node "$RUNNER_TEMP/base/tools/check-pack-changes.mjs" --base "origin/$BASE_REF"
// on a full copy of the site in a throwaway git repository. Plus static checks of the workflow
// files, CODEOWNERS and Dependabot configuration. Nothing is downloaded.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePrRepo, removePrRepos } from './pr-repo.mjs';
import { repo } from './site-copy.mjs';

const temps = [];
after(() => { removePrRepos(); temps.forEach((d) => rmSync(d, { recursive: true, force: true })); });

/** A PR repository plus a detached worktree of origin/main, as the workflow creates it. */
function prWithBase() {
  const r = makePrRepo();
  const base = join(mkdtempSync(join(tmpdir(), 'nh-base-')), 'base');
  temps.push(join(base, '..'));
  r.git('worktree', 'add', '--detach', base, 'origin/main');
  const node = (script, args, env = {}) => {
    const p = spawnSync(process.execPath, [script, ...args], { cwd: r.dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true', PR_AUTHOR: '', ...env } });
    return { code: p.status, all: p.stdout + p.stderr };
  };
  const gate = (tools, author) => ({
    validate: node(join(tools, 'build-catalog.mjs'), ['--validate', '--root', r.dir]),
    changes: node(join(tools, 'check-pack-changes.mjs'), ['--base', 'origin/main', '--author', 'Ahmed-M-Hussein'], { PR_AUTHOR: author }),
  });
  return { r, baseTools: join(base, 'tools'), prTools: join(r.dir, 'tools'), gate };
}

test('SEC-1: an unchanged pull request passes the base-branch gate', () => {
  const { baseTools, gate } = prWithBase();
  const out = gate(baseTools, 'drive-by-contributor');
  assert.equal(out.validate.code, 0, out.validate.all);
  assert.equal(out.changes.code, 0, out.changes.all);
  assert.match(out.changes.all, /--author is ignored in GitHub Actions/);
});

test('SEC-1: a pull request that edits the gate code and the maintainers list cannot record Tested in app', () => {
  const { r, baseTools, prTools, gate } = prWithBase();
  r.write('tools/lib/pack-changes.mjs', r.read('tools/lib/pack-changes.mjs').replace('const isMaintainer = Boolean(author) && maintainers.has(author);', 'const isMaintainer = true;'));
  r.write('tools/maintainers.json', { ...r.json('tools/maintainers.json'), maintainers: ['Ahmed-M-Hussein', 'drive-by-contributor'] });
  r.meta('slack', (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] } }));
  // The pull request's own (tampered) tools would pass: this is the risk SEC-1 describes.
  assert.equal(gate(prTools, 'drive-by-contributor').changes.code, 0);
  // The base copy does not, and --author cannot name the maintainer in Actions.
  const out = gate(baseTools, 'drive-by-contributor');
  assert.equal(out.changes.code, 1, out.changes.all);
  assert.match(out.changes.all, /slack: only a maintainer can record Tested in app \("drive-by-contributor" is not in tools\/maintainers\.json\)/);
});

test('SEC-1: vocabularies and quality rules come from the base copy, not the pull request', () => {
  const { r, baseTools, prTools, gate } = prWithBase();
  r.write('packs/tags.json', { ...r.json('packs/tags.json'), tags: { ...r.json('packs/tags.json').tags, 'qa-unreviewed': 'QA unreviewed' } });
  r.meta('zoom', (m) => ({ ...m, tags: ['qa-unreviewed'] }));
  assert.doesNotMatch(gate(prTools, 'x').validate.all, /qa-unreviewed/, 'the PR copy accepts its own new tag');
  const out = gate(baseTools, 'x');
  assert.equal(out.validate.code, 1);
  assert.match(out.validate.all, /zoom: meta\.tags "qa-unreviewed" is not in packs\/tags\.json/);

  const weak = prWithBase();
  weak.r.write('tools/quality-config.json', { ...weak.r.json('tools/quality-config.json'), minControls: 1 });
  weak.r.write('tools/quality-baseline.json', { ...weak.r.json('tools/quality-baseline.json'), failures: { ...weak.r.json('tools/quality-baseline.json').failures, 'min-controls': [] } });
  assert.equal(weak.gate(weak.prTools, 'x').validate.code, 0, 'a PR that lowers minControls passes its own gate');
  const strict = weak.gate(weak.baseTools, 'x');
  assert.equal(strict.validate.code, 1, 'the base rules still apply');
  assert.match(strict.validate.all, /min-controls/);
});

test('SEC-2: a base branch without tools/maintainers.json has no maintainers (fail closed)', () => {
  const { r, baseTools, gate } = prWithBase();
  r.remove('tools/maintainers.json');
  r.merge('drop the maintainers list');
  r.write('tools/maintainers.json', { maintainers: ['Ahmed-M-Hussein'] });
  r.meta('slack', (m) => ({ ...m, verification: { tested: [{ platform: 'mac', date: '2026-11-24', appVersion: '1.8.0' }] } }));
  const out = gate(baseTools, 'Ahmed-M-Hussein');
  assert.equal(out.changes.code, 1, out.changes.all);
  assert.match(out.changes.all, /tools\/maintainers\.json is not on origin\/main, so nobody counts as a maintainer/);
  assert.match(out.changes.all, /slack: only a maintainer can record Tested in app/);
});

test('build-catalog --root: usage and a missing tree are reported', () => {
  const tool = join(repo, 'tools', 'build-catalog.mjs');
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });
  assert.equal(run('--validate', '--root').status, 2);
  const empty = mkdtempSync(join(tmpdir(), 'nh-empty-'));
  temps.push(empty);
  const r = run('--validate', '--root', empty);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /has no packs\/ folder/);
});

// ---------------------------------------------------------------- workflow and repository files

const wf = (name) => readFileSync(join(repo, '.github', 'workflows', name), 'utf8').replace(/\r\n/g, '\n'); // CRLF in a Windows checkout (core.autocrlf)

test('SEC-1: validate.yml runs the base branch tools on pull_request, never pull_request_target', () => {
  const yml = wf('validate.yml').replace(/^\s*#.*$/gm, ''); // comments may name what is avoided
  assert.match(yml, /^ {2}pull_request:$/m);
  assert.doesNotMatch(yml, /pull_request_target|workflow_run/);
  assert.match(yml, /git worktree add --detach "\$RUNNER_TEMP\/base" "origin\/\$BASE_REF"/);
  assert.match(yml, /node "\$GATE_TOOLS\/build-catalog\.mjs" --validate --root "\$GITHUB_WORKSPACE"/);
  assert.match(yml, /node "\$GATE_TOOLS\/check-pack-changes\.mjs" --base "origin\/\$BASE_REF"/);
  assert.match(yml, /GATE_TOOLS=\$RUNNER_TEMP\/base\/tools/);
  assert.doesNotMatch(yml, /--author/, 'the author comes from PR_AUTHOR only');
  assert.match(yml, /PR_AUTHOR: \$\{\{ github\.event\.pull_request\.user\.login \}\}/);
  assert.match(yml, /contents: read/);
  // SEC-8: in bootstrap mode the base-tools step fails at once. No pull request tools run, and no
  // flag is left in $GITHUB_ENV for pull request code to rewrite.
  assert.match(yml, /else\n(?:\s*\n)*\s*echo "::warning::[^\n]*\n\s*echo "::error::[^\n]*\n\s*exit 1\n\s*fi\n/, 'the bootstrap branch fails at once');
  assert.doesNotMatch(yml, /GATE_BOOTSTRAP|GITHUB_WORKSPACE\/tools|^\s*if:/m, 'no pull request tools and no env-based decision');
});

test('SEC-3: every action is pinned to a full commit SHA with a version comment; Dependabot watches them', () => {
  const files = readdirSync(join(repo, '.github', 'workflows')).filter((f) => f.endsWith('.yml'));
  assert.ok(files.length >= 3);
  for (const f of files) {
    const uses = [...wf(f).matchAll(/^\s*-?\s*uses:\s*(.+)$/gm)].map((m) => m[1].trim());
    assert.ok(uses.length, f);
    for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `${f}: ${u}`);
  }
  const dep = readFileSync(join(repo, '.github', 'dependabot.yml'), 'utf8');
  assert.match(dep, /package-ecosystem: github-actions/);
  assert.match(dep, /interval: weekly/);
});

test('SEC-5: catalog.yml has a timeout, a concurrency group, the pack-changes path and no persisted token', () => {
  const yml = wf('catalog.yml');
  assert.match(yml, /timeout-minutes: 10/);
  assert.match(yml, /concurrency:\s*\n\s*group: catalog\s*\n\s*cancel-in-progress: false/);
  // tools/lib/** covers pack-changes.mjs and every other module build-catalog.mjs imports (WQ-3).
  assert.match(yml, /'tools\/lib\/\*\*'/);
  assert.match(yml, /persist-credentials: false/);
  assert.match(yml, /push origin HEAD:main/);
  // The token only travels as a masked, per-command HTTP header, also for the WQ-1 fetch.
  assert.match(yml, /echo "::add-mask::\$auth"/);
  assert.match(yml, /header="http\.https:\/\/github\.com\/\.extraheader=AUTHORIZATION: basic \$auth"/);
  const network = yml.split('\n').map((l) => l.trim()).filter((l) => /^(if )?git\b.*\b(push|fetch)\b/.test(l)).map((l) => l.replace(/^if /, ''));
  assert.ok(network.length >= 2);
  for (const cmd of network) assert.match(cmd, /^git -c "\$header" (push|fetch) /, cmd);
  assert.doesNotMatch(yml, /git remote set-url|git config [^\n]*extraheader/);
});

test('SEC-1: CODEOWNERS covers the gate code, workflows, schema, vocabularies, change log and meta files', () => {
  const owners = readFileSync(join(repo, '.github', 'CODEOWNERS'), 'utf8');
  const rules = owners.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
  const covered = new Map(rules.map(([path, ...who]) => [path, who]));
  for (const path of ['/.github/', '/tools/', '/pack-schema.js', '/packs/tags.json', '/packs/source-domains.json', '/packs/changelog.json', '/packs/*.meta.json']) {
    assert.ok(covered.get(path)?.length, `${path} has a code owner`);
  }
});
