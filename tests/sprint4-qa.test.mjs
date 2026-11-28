// QA tests, Sprint 4 ("Wave 1 complete; wave 2 starts"): checks the developer's tests do not cover.
// - Binding hygiene in the six new packs (Pixelmator Pro, GIMP, Safari, Keynote, Xcode, Logic Pro):
//   no key combination bound twice, no repeated label, only primary/alt/shift, 8 or more meaningful
//   controls, and no combination that the operating system keeps for itself (Command-H, Command-Q,
//   Command-Tab, Alt-Tab, Alt-F4, ...), which would make a tile useless.
// - A QA-reviewed table of every binding in the six packs (vendor defaults). A change to one of them
//   must be deliberate (pack version bump plus change note), so this test fails loudly.
// - Sources are https on the app vendor's own host; the launcher name is one of the meta match names.
// - US-31: the backfill is checked against git history (not hard-coded dates), every source is the
//   reviewed URL also cited in docs/control-pack-review.md (no invented URL), and the review notes
//   are carried over.
// - US-46: the guide check fails both ways through the real command line: a stale row (pack no longer
//   in the catalogue), an extra row, platform drift and a missing row.
// - Derived counts: packs/, catalog.json, index.html, the feature guide and its pack list agree.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { meaningfulControls } from '../tools/lib/quality.mjs';
import { parsePackList } from '../tools/lib/guide-packs.mjs';
import { read, root } from './helpers.mjs';
import { makeSite } from './integration/site-copy.mjs';

const sites = [];
after(() => { for (const s of sites.splice(0)) s.remove(); });
const json = (f) => JSON.parse(read(f));
const SPRINT4 = ['pixelmatorpro', 'gimp', 'safari', 'keynote', 'xcode', 'logicpro'];
const HOST = {
  pixelmatorpro: ['support.apple.com', 'www.pixelmator.com'], gimp: ['docs.gimp.org'], safari: ['support.apple.com'],
  keynote: ['support.apple.com'], xcode: ['developer.apple.com'], logicpro: ['support.apple.com'],
};

/** Every keyed binding in a pack as { path, keys }: shortcuts, group children and control bindings. */
function bindings(items, path = '') {
  return items.flatMap((i) => {
    const here = path + i.label;
    return [
      ...(i.keys ? [{ path: here, keys: i.keys }] : []),
      ...(i.macKeys ? [{ path: here + ' (mac)', keys: i.macKeys, mac: true }] : []),
      ...(i.items ? bindings(i.items, here + ' > ') : []),
      ...Object.entries(i.controlSettings?.bindings ?? {}).filter(([, b]) => b.keys).map(([n, b]) => ({ path: `${here}.${n}`, keys: b.keys })),
    ];
  });
}
const combo = (k) => [...[...k.mods].sort(), k.key].join('+');
const labels = (items, path = '') => items.flatMap((i) => [path + i.label, ...(i.items ? labels(i.items, path + i.label + ' > ') : [])]);

// Combinations the OS takes before the app sees them (sorted-mods notation; primary = Command on Mac).
const MAC_RESERVED = new Set(['primary+tab', 'primary+shift+tab', 'primary+space', 'alt+primary+space', 'primary+h', 'alt+primary+h', 'primary+q',
  'primary+shift+q', 'primary+m', 'alt+primary+m', 'primary+grave', 'alt+primary+escape', 'alt+primary+d', 'primary+shift+3', 'primary+shift+4', 'primary+shift+5']);
const WIN_RESERVED = new Set(['alt+tab', 'alt+shift+tab', 'alt+f4', 'alt+escape', 'alt+space', 'primary+escape', 'primary+shift+escape']);

for (const id of SPRINT4) {
  test(`QA ${id}: no key combination is bound twice, no label repeats, only primary/alt/shift, no OS-reserved combination, 8+ meaningful controls`, () => {
    const pack = json(`packs/${id}.nitrohub-pack.json`);
    const meta = json(`packs/${id}.meta.json`);
    assert.deepEqual(Object.keys(pack).sort(), ['format', 'items', 'title', 'version'], `${id}: no new pack fields (NFR-13)`);
    const all = bindings(pack.items);
    assert.equal(all.filter((b) => b.mac).length, 0, `${id} has no macKeys overrides`);
    const seen = new Map();
    for (const b of all) {
      assert.ok(b.keys.mods.every((m) => ['primary', 'alt', 'shift'].includes(m)), `${id} ${b.path} uses ${b.keys.mods}`);
      const c = combo(b.keys);
      assert.ok(!seen.has(c), `${id}: ${c} is bound to both "${seen.get(c)}" and "${b.path}"`);
      seen.set(c, b.path);
      if (meta.platforms.includes('mac')) assert.ok(!MAC_RESERVED.has(c), `${id} ${b.path}: ${c} is taken by macOS`);
      if (meta.platforms.includes('windows')) assert.ok(!WIN_RESERVED.has(c), `${id} ${b.path}: ${c} is taken by Windows`);
    }
    const l = labels(pack.items);
    assert.equal(new Set(l).size, l.length, `${id} repeats a label: ${l.filter((x, i) => l.indexOf(x) !== i)}`);
    // Meaningful controls without counting the app launcher still reach the gate.
    assert.ok(meaningfulControls({ items: pack.items.filter((i) => i.type !== 'app') }) >= 8, `${id} reaches 8 without its launcher`);
    assert.equal(meta.minControlsJustification, undefined, `${id} needs no justification`);
  });

  test(`QA ${id}: sources are https on the vendor's host; launcher name is a match name; one added 1.0.0 note; review row present`, () => {
    const meta = json(`packs/${id}.meta.json`);
    for (const s of meta.sources) {
      const u = new URL(s);
      assert.equal(u.protocol, 'https:');
      assert.ok(HOST[id].includes(u.hostname), `${id} source ${s}`);
    }
    const app = json(`packs/${id}.nitrohub-pack.json`).items.find((i) => i.type === 'app');
    assert.ok(meta.match.includes(app.appName), `${id} launcher "${app.appName}" is in match ${meta.match}`);
    assert.equal(meta.version, '1.0.0');
    assert.equal(meta.added, meta.updated);
    const notes = json('packs/changelog.json').entries.filter((e) => e.pack === id);
    assert.deepEqual(notes.map((e) => [e.type, e.version, e.date]), [['added', '1.0.0', meta.added]]);
    const row = json('docs/control-pack-review.json').find((r) => r.id === id);
    assert.ok(row && meta.sources.includes(row.source), `${id} review row cites a meta source`);
    assert.ok(read('docs/control-pack-review.md').includes(`| ${id} |`), `${id} row in control-pack-review.md`);
    assert.match(meta.assumptions, /focused/, `${id} states the focus requirement`);
    assert.match(meta.assumptions, /Control|Ctrl/, `${id} states the Control-key limitation or mapping`);
  });
}

/** QA-reviewed default shortcuts: every binding of the six packs (primary = Ctrl on Windows, Command on Mac). */
const ANCHORS = {
  pixelmatorpro: {
    'Tools > Arrange (move)': 'v', 'Tools > Rectangular selection': 'm', 'Tools > Lasso selection': 'l', 'Tools > Paint': 'b', 'Tools > Erase': 'e',
    'Tools > Pen': 'p', 'Tools > Type': 't', 'Tools > Crop': 'c', 'Tools > Zoom': 'z', Undo: 'primary+z', Redo: 'primary+shift+z',
    'New empty layer': 'primary+shift+n', 'Group layers': 'primary+g', 'Select all': 'primary+a', Deselect: 'primary+d',
    'Invert selection': 'primary+shift+i', Save: 'primary+s', 'Brush size.backward': 'bracketleft', 'Brush size.forward': 'bracketright',
    'Canvas zoom.backward': 'primary+minus', 'Canvas zoom.forward': 'primary+equal',
  },
  gimp: {
    'Selection tools > Rectangle select': 'r', 'Selection tools > Ellipse select': 'e', 'Selection tools > Free select': 'f', 'Selection tools > Fuzzy select': 'u',
    'Paint tools > Paintbrush': 'p', 'Paint tools > Pencil': 'n', 'Paint tools > Eraser': 'shift+e', 'Paint tools > Clone': 'c', 'Paint tools > Heal': 'h',
    'Paint tools > Color picker': 'o', 'Transform tools > Move': 'm', 'Transform tools > Crop': 'shift+c', 'Transform tools > Rotate': 'shift+r',
    'Transform tools > Scale': 'shift+s', 'Transform tools > Text': 't', 'Transform tools > Zoom tool': 'z', Undo: 'primary+z', Redo: 'primary+y',
    'New layer': 'primary+shift+n', 'Duplicate layer': 'primary+shift+d', 'Select none': 'primary+shift+a', 'Invert selection': 'primary+i',
    'Swap colors': 'x', 'Default colors': 'd', 'Export as': 'primary+shift+e', 'Fit image in window': 'primary+shift+j', 'Show or hide docks': 'tab',
    'Brush size.backward': 'bracketleft', 'Brush size.forward': 'bracketright', 'Canvas zoom.backward': 'minus', 'Canvas zoom.forward': 'shift+equal',
  },
  safari: {
    'New tab': 'primary+t', 'Close tab': 'primary+w', 'Reopen last closed tab': 'primary+shift+t', 'New private window': 'primary+shift+n',
    'Reload page': 'primary+r', 'Smart Search field': 'primary+l', 'Find on page': 'primary+f', 'Add bookmark': 'primary+d',
    'Show tab overview': 'primary+shift+backslash', Reader: 'primary+shift+r', 'Pages > History': 'primary+y', 'Pages > Downloads': 'alt+primary+l',
    'Pages > Sidebar': 'primary+shift+l', 'Pages > Homepage': 'primary+shift+h', 'Pages > Actual size': 'primary+0',
    'Page history.backward': 'primary+bracketleft', 'Page history.forward': 'primary+bracketright',
    'Tab navigation.backward': 'primary+shift+bracketleft', 'Tab navigation.forward': 'primary+shift+bracketright',
    'View zoom.backward': 'primary+minus', 'View zoom.forward': 'primary+equal',
  },
  keynote: {
    'Play slideshow': 'alt+primary+p', 'New slide': 'primary+shift+n', Duplicate: 'primary+d', Undo: 'primary+z', Redo: 'primary+shift+z',
    'Text style > Bold': 'primary+b', 'Text style > Italic': 'primary+i', 'Text style > Underline': 'primary+u', 'Copy style': 'alt+primary+c',
    'Paste style': 'alt+primary+v', 'Group objects': 'alt+primary+g', 'Add comment': 'primary+shift+k', Find: 'primary+f', Save: 'primary+s',
    'During the slideshow > First slide': 'home', 'During the slideshow > Last slide': 'end', 'During the slideshow > Black screen': 'b',
    'During the slideshow > White screen': 'w', 'During the slideshow > End slideshow': 'escape',
    'Slide navigation (slideshow).backward': 'left', 'Slide navigation (slideshow).forward': 'right',
  },
  xcode: {
    Build: 'primary+b', Run: 'primary+r', Test: 'primary+u', Stop: 'primary+period', 'Clean build folder': 'primary+shift+k',
    'Open quickly': 'primary+shift+o', 'Find in project': 'primary+shift+f', 'Comment selection': 'primary+slash',
    'Toggle breakpoint at line': 'primary+backslash', 'Debugger > Step over': 'f6', 'Debugger > Step into': 'f7', 'Debugger > Step out': 'f8',
    'Debugger > Activate breakpoints': 'primary+y', 'Areas > Navigator': 'primary+0', 'Areas > Inspectors': 'alt+primary+0',
    'Areas > Debug area': 'primary+shift+y', 'Fold / unfold code.backward': 'alt+primary+left', 'Fold / unfold code.forward': 'alt+primary+right', Save: 'primary+s',
  },
  logicpro: {
    'Play / Stop': 'space', Record: 'r', 'Go to beginning': 'enter', Cycle: 'c', Metronome: 'k', 'Capture as recording': 'shift+r',
    'Split at playhead': 'primary+t', 'Join regions': 'primary+j', Quantize: 'q', 'New tracks': 'alt+primary+n', 'Bounce project': 'primary+b',
    'Windows > Mixer': 'x', 'Windows > Library': 'y', 'Windows > Inspector': 'i', 'Windows > Editors': 'e', 'Windows > Piano Roll': 'p',
    'Windows > Automation': 'a', Undo: 'primary+z', Redo: 'primary+shift+z', 'Move playhead by bar.backward': 'comma', 'Move playhead by bar.forward': 'period',
    'Horizontal zoom.backward': 'primary+left', 'Horizontal zoom.forward': 'primary+right',
  },
};

for (const [id, want] of Object.entries(ANCHORS)) {
  test(`QA ${id}: every binding matches the QA-reviewed vendor default (${Object.keys(want).length} checked, none unreviewed)`, () => {
    const got = new Map(bindings(json(`packs/${id}.nitrohub-pack.json`).items).map((b) => [b.path, combo(b.keys)]));
    assert.deepEqual([...got.keys()].sort(), Object.keys(want).sort(), `${id}: a binding was added or removed without QA review`);
    for (const [path, keys] of Object.entries(want)) assert.equal(got.get(path), keys, `${id} "${path}"`);
  });
}

test('QA US-45: GIMP Mac mapping is consistent with its assumption (Ctrl as primary, no Control, no Mac override, Option unused)', () => {
  const all = bindings(json('packs/gimp.nitrohub-pack.json').items);
  assert.ok(all.every((b) => !b.keys.mods.includes('alt')), 'GIMP sends no Alt/Option, so the Alt to Option mapping is not relied on');
  assert.ok(all.filter((b) => b.keys.mods.includes('primary')).length >= 8);
  assert.match(json('packs/gimp.meta.json').assumptions, /maps Ctrl to Command/);
});

test('QA US-31: the 50 backfilled packs carry dates from git history, the reviewed source cited in the review page, and the review notes', () => {
  const original = execFileSync('git', ['ls-tree', '--name-only', 'c5e54a3', 'packs/'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter((f) => f.endsWith('.meta.json')).map((f) => f.slice('packs/'.length, -'.meta.json'.length));
  assert.equal(original.length, 50);
  const review = new Map(json('docs/control-pack-review.json').map((r) => [r.id, r]));
  const md = read('docs/control-pack-review.md');
  const notes = json('packs/changelog.json').entries;
  for (const id of original) {
    const m = json(`packs/${id}.meta.json`);
    const dates = execFileSync('git', ['log', '--follow', '--format=%ad', '--date=short', '--', `packs/${id}.nitrohub-pack.json`], { cwd: root, encoding: 'utf8' }).trim().split('\n');
    assert.equal(m.added, dates.at(-1), `${id} added = first commit of the pack file`);
    assert.equal(m.updated, dates[0], `${id} updated = last commit that changed the pack file`);
    const r = review.get(id);
    assert.deepEqual(m.sources, [r.source], `${id} source is the reviewed URL`);
    assert.ok(md.includes(`](${r.source})`), `${id} source is cited in control-pack-review.md (not invented)`);
    assert.ok(m.assumptions.startsWith(r.notes), `${id} assumptions carry the review notes`);
    assert.equal(notes.filter((e) => e.pack === id).length, 0, `${id}: enrolment only, no change note`);
  }
});

test('QA US-46 (CLI): the guide check fails both ways: stale row, extra row, platform drift and missing row are each named', () => {
  const cases = [
    ['stale row (Keynote removed from catalog.json)', (s) => s.edit('catalog.json', (t) => { const c = JSON.parse(t); c.packs = c.packs.filter((p) => p.id !== 'keynote'); return JSON.stringify(c, null, 2) + '\n'; }),
      /pack list names "Keynote", which is not an official pack in catalog\.json/],
    ['extra row', (s) => s.edit('docs/feature-guide.md', (t) => t.replace('| GIMP | Windows, Mac |', '| GIMP | Windows, Mac |\n| Paint.NET | Windows |')),
      /pack list names "Paint\.NET", which is not an official pack/],
    ['platform drift', (s) => s.edit('docs/feature-guide.md', (t) => t.replace('| Safari | Mac |', '| Safari | Windows, Mac |')),
      /pack list shows "Safari" on Windows, Mac, catalog\.json has Mac/],
    ['missing row', (s) => s.edit('docs/feature-guide.md', (t) => t.replace(/\| Xcode \| Mac \|\r?\n/, '')),
      /pack list is missing "Xcode" \(xcode\) from catalog\.json; add the row: \| Xcode \| Mac \|/],
  ];
  for (const [name, change, want] of cases) {
    const site = makeSite();
    sites.push(site);
    change(site);
    const r = site.run('check-site.mjs');
    assert.equal(r.code, 1, name);
    assert.match(r.err, want, name);
  }
});

test('QA derived counts: 61 packs and 37 with Mac agree across packs/, catalog.json, index.html, the guide facts and the guide pack list', () => {
  const metas = readdirSync(resolve(root, 'packs')).filter((f) => f.endsWith('.meta.json')).map((f) => json(`packs/${f}`));
  const packs = json('catalog.json').packs;
  const mac = packs.filter((p) => p.platforms.includes('mac')).length;
  assert.equal(packs.length, 61);
  assert.equal(mac, 37);
  assert.equal(metas.length, 61);
  assert.equal(metas.filter((m) => m.platforms.includes('mac')).length, 37);
  const fact = (file, name) => [...new Set([...read(file).matchAll(new RegExp(`data-fact="${name}">([^<]*)<`, 'g'))].map((m) => m[1]))];
  assert.deepEqual(fact('index.html', 'packCount'), ['61']);
  assert.deepEqual(fact('docs/feature-guide.md', 'packCount'), ['61']);
  assert.deepEqual(fact('docs/feature-guide.md', 'macPackCount'), ['37']);
  const rows = parsePackList(read('docs/feature-guide.md')).rows;
  assert.equal(rows.length, 61);
  assert.equal(rows.filter((r) => r.platforms.includes('Mac')).length, 37);
  // FR and AR use the stamped fact, not a typed number.
  const i18n = read('i18n.js');
  assert.equal((i18n.match(/"packs\.sub": "\{fact\.packCount\}/g) ?? []).length, 2);
  for (const file of ['index.html', 'features.html', 'marketplace.html', 'download.html', 'i18n.js', 'i18n-features.js']) {
    assert.doesNotMatch(read(file), /\b(50|55|57) (official )?packs\b|\b(26|31|33) (of them )?with Mac\b/, file);
  }
});
