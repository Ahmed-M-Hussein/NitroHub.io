// QA tests, Sprint 3 ("Mac apps get packs"): checks on the five wave 1 packs and the derived
// catalogue facts that the developer's tests do not cover.
// - Binding hygiene in every new pack: no key combination is bound to two controls, no label is
//   repeated, and only the portable modifiers are used (on Windows and Mac, not only Mac-only packs).
// - Vendor anchor bindings: a QA-reviewed subset of well-known default shortcuts per app. A change
//   to one of them must be deliberate (pack version bump plus change note), so this test fails loudly.
// - Sources point to the app's own vendor host. The app launcher name is one of the meta "match" names.
// - Derived counts (55 packs, 31 with Mac) agree between packs/, catalog.json, index.html and the
//   feature guide.
// - The CapCut exclusion is the only exclusion, and its id is not reused by a pack file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { CATEGORIES } from '../tools/lib/pack-meta.mjs';
import { meaningfulControls } from '../tools/lib/quality.mjs';
import { read, root, packCount } from './helpers.mjs';

const json = (f) => JSON.parse(read(f));
const WAVE1 = ['finalcutpro', 'imovie', 'aftereffects', 'lightroomclassic', 'affinityphoto'];
const HOST = { finalcutpro: 'support.apple.com', imovie: 'support.apple.com', aftereffects: 'helpx.adobe.com', lightroomclassic: 'helpx.adobe.com', affinityphoto: 'affinity.help' };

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

for (const id of WAVE1) {
  test(`QA ${id}: no key combination is bound twice, no label repeats, only primary/alt/shift modifiers`, () => {
    const pack = json(`packs/${id}.nitrohub-pack.json`);
    const all = bindings(pack.items).filter((b) => !b.mac);
    const seen = new Map();
    for (const b of all) {
      assert.ok(b.keys.mods.every((m) => ['primary', 'alt', 'shift'].includes(m)), `${id} ${b.path} uses ${b.keys.mods}`);
      const c = combo(b.keys);
      assert.ok(!seen.has(c), `${id}: ${c} is bound to both "${seen.get(c)}" and "${b.path}"`);
      seen.set(c, b.path);
    }
    const l = labels(pack.items);
    assert.equal(new Set(l).size, l.length, `${id} repeats a label: ${l.filter((x, i) => l.indexOf(x) !== i)}`);
    assert.ok(meaningfulControls(pack) >= 8);
  });

  test(`QA ${id}: sources are https on the app vendor's own host; the launcher name is a match name`, () => {
    const meta = json(`packs/${id}.meta.json`);
    for (const s of meta.sources) {
      const u = new URL(s);
      assert.equal(u.protocol, 'https:');
      assert.equal(u.hostname, HOST[id], `${id} source ${s}`);
    }
    const app = json(`packs/${id}.nitrohub-pack.json`).items.find((i) => i.type === 'app');
    assert.ok(app, `${id} has an app launcher`);
    assert.ok(meta.match.includes(app.appName), `${id} launcher "${app.appName}" is in match ${meta.match}`);
  });
}

/** QA-reviewed default shortcuts (Windows notation; primary = Ctrl on Windows, Command on Mac). */
const ANCHORS = {
  finalcutpro: {
    'Play / Pause': 'space', 'Playback > Play backward': 'j', 'Playback > Stop': 'k', 'Playback > Play forward': 'l',
    'Tools > Blade': 'b', 'Blade at playhead': 'primary+b', 'Edit into timeline > Connect': 'q', 'Edit into timeline > Insert': 'w',
    'Edit into timeline > Append': 'e', 'Edit into timeline > Overwrite': 'd', 'Trim start': 'alt+bracketleft', 'Trim end': 'alt+bracketright',
    'Add marker': 'm', 'Snapping': 'n', 'Skimming': 's', 'Retime editor': 'primary+r', 'Zoom to fit timeline': 'shift+z',
    'Timeline zoom.forward': 'primary+equal', 'Timeline zoom.backward': 'primary+minus', 'Previous / next edit.backward': 'up', 'Previous / next edit.forward': 'down',
  },
  imovie: {
    'Play / Pause': 'space', 'Split clip': 'primary+b', 'Detach audio': 'alt+primary+b', 'Add freeze frame': 'alt+f',
    'Import media': 'primary+i', 'Share as file': 'primary+e', 'Play full screen': 'primary+shift+f', 'Loop playback': 'primary+l',
  },
  aftereffects: {
    'Preview (play / stop)': 'space', 'Tools > Selection': 'v', 'Tools > Rotation': 'w', 'Tools > Pen': 'g', 'Tools > Type': 'primary+t',
    'Show layer property > Anchor point': 'a', 'Show layer property > Position': 'p', 'Show layer property > Scale': 's',
    'Show layer property > Rotation': 'r', 'Show layer property > Opacity': 't', 'New composition': 'primary+n', 'Add to render queue': 'primary+m',
    'Split layer': 'primary+shift+d', 'Pre-compose': 'primary+shift+c', 'New solid layer': 'primary+y', 'New null object': 'alt+primary+shift+y',
    'Trim and move layer > Trim in point to current time': 'alt+bracketleft', 'Trim and move layer > Trim out point to current time': 'alt+bracketright',
    'Work area > Set work area start': 'b', 'Work area > Set work area end': 'n',
    'Composition zoom.forward': 'period', 'Composition zoom.backward': 'comma',
    'Jog current time (relative frames).forward': 'pagedown', 'Jog current time (relative frames).backward': 'pageup',
  },
  lightroomclassic: {
    'Views and modules > Grid': 'g', 'Views and modules > Loupe': 'e', 'Views and modules > Compare': 'c', 'Views and modules > Survey': 'n',
    'Views and modules > Develop': 'd', 'Rating > 5 stars': '5', 'Rating > No rating': '0', 'Flag > Pick': 'p', 'Flag > Reject': 'x', 'Flag > Unflag': 'u',
    'Color label > Red': '6', 'Color label > Blue': '9', 'Crop overlay': 'r', 'Remove tool (spot removal)': 'q', 'Before and after': 'backslash',
    'Auto tone': 'primary+u', 'Black and white': 'v', 'Copy develop settings': 'primary+shift+c', 'Paste develop settings': 'primary+shift+v',
    'Virtual copy': 'primary+quote', 'Import': 'primary+shift+i', 'Export': 'primary+shift+e', 'Rotate left': 'primary+bracketleft', 'Lights out': 'l',
  },
  affinityphoto: {
    'Tools > Move': 'v', 'Tools > Paint brush': 'b', 'Tools > Crop': 'c', 'Tools > Selection brush': 'w', 'Tools > Color picker': 'i',
    'New pixel layer': 'primary+shift+n', 'Duplicate': 'primary+j', 'Merge down': 'primary+e', 'Deselect': 'primary+d',
    'Invert pixel selection': 'primary+shift+i', 'Export': 'alt+primary+shift+w', 'Hide interface': 'tab',
    'Brush size.forward': 'bracketright', 'Brush size.backward': 'bracketleft',
  },
};

for (const [id, want] of Object.entries(ANCHORS)) {
  test(`QA ${id}: anchor bindings match the vendor's well-known defaults (${Object.keys(want).length} checked)`, () => {
    const got = new Map(bindings(json(`packs/${id}.nitrohub-pack.json`).items).filter((b) => !b.mac).map((b) => [b.path, combo(b.keys)]));
    for (const [path, keys] of Object.entries(want)) assert.equal(got.get(path), keys, `${id} "${path}"`);
  });
}

test('QA derived counts: packs/, catalog.json, index.html and the feature guide agree (55 packs, 31 with Mac at the end of Sprint 3; derived from packs/ since Sprint 4)', () => {
  const packs = json('catalog.json').packs;
  const mac = packs.filter((p) => p.platforms.includes('mac')).length;
  assert.equal(packs.length, packCount());
  // Sprint 4: later pack stories add packs, so the expected counts come from the meta files.
  const metas = readdirSync(resolve(root, 'packs')).filter((f) => f.endsWith('.meta.json')).map((f) => json(`packs/${f}`));
  assert.equal(packs.length, metas.length);
  assert.ok(packs.length >= 55);
  assert.equal(mac, metas.filter((m) => m.platforms.includes('mac')).length);
  const fact = (file, name) => [...read(file).matchAll(new RegExp(`data-fact="${name}">([^<]*)<`, 'g'))].map((m) => m[1]);
  for (const file of ['index.html', 'docs/feature-guide.md']) {
    const n = fact(file, 'packCount');
    assert.ok(n.length >= 1, `${file} shows the pack count`);
    assert.deepEqual([...new Set(n)], [String(packs.length)], `${file} packCount`);
  }
  assert.deepEqual([...new Set(fact('docs/feature-guide.md', 'macPackCount'))], [String(mac)]);
  // No page still hard-codes the Sprint 2 snapshot.
  for (const file of ['index.html', 'features.html', 'marketplace.html', 'download.html']) {
    assert.doesNotMatch(read(file), /\b50 (official )?packs\b|\b26 (of them )?with Mac\b/, file);
  }
});

test('QA categories: every one of the 13 categories has 2 or more packs and every pack uses one of them', () => {
  const packs = json('catalog.json').packs;
  const by = new Map(CATEGORIES.map((c) => [c, 0]));
  for (const p of packs) {
    assert.ok(by.has(p.category), `${p.id} category "${p.category}"`);
    by.set(p.category, by.get(p.category) + 1);
  }
  for (const [c, n] of by) assert.ok(n >= 2, `${c} has ${n}`);
  // Sprint 3 snapshot (5 and 6); Sprint 4 adds Pixelmator Pro and GIMP to Design and photo.
  assert.ok(by.get('Video editing') >= 5);
  assert.ok(by.get('Design and photo') >= 6);
});

test('QA CapCut exclusion: the only excluded app, its id is reserved (no pack or meta file), and it is not in the catalogue', () => {
  const excluded = json('packs/changelog.json').excluded;
  assert.deepEqual(excluded.map((e) => e.pack), ['capcut']);
  assert.ok(!existsSync(resolve(root, 'packs/capcut.nitrohub-pack.json')));
  assert.ok(!existsSync(resolve(root, 'packs/capcut.meta.json')));
  assert.ok(!json('catalog.json').packs.some((p) => p.id === 'capcut' || /capcut/i.test(p.name)));
  assert.match(excluded[0].reason, /BR-19/);
  // Local calendar date plus one day of slack, so a UTC offset never makes today look like the future.
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE');
  assert.ok(excluded[0].date <= tomorrow, 'exclusion is not dated in the future');
});
