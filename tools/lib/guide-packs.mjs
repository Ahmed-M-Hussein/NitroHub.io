// Feature guide pack list (US-46, BR-21, BR-13, NFR-10).
//
// docs/feature-guide.md carries a marked table of the official packs between two HTML comments:
//   <!-- pack-list:start -->
//   | Pack | Platforms |
//   |---|---|
//   | Safari | Mac |
//   <!-- pack-list:end -->
// The site-consistency check (tools/check-site.mjs) compares it with the official packs (not
// official: false, WQ-7) that the pack sources in packs/ produce (WQ-5): both must list the same
// packs (by name) with the same platforms, so the guide's pack list and Mac count cannot drift
// from the marketplace. Every pull request that adds, removes or renames a pack, or changes its
// platforms, updates this table in the same change.

export const START = '<!-- pack-list:start -->';
export const END = '<!-- pack-list:end -->';
const LABEL = { windows: 'Windows', mac: 'Mac' };
const ORDER = ['windows', 'mac'];

/** "Windows, Mac" for ['mac', 'windows']: the platforms in a fixed order. */
export const platformText = (platforms) => ORDER.filter((p) => platforms.includes(p)).map((p) => LABEL[p]).join(', ');

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

/**
 * Reads the marked pack list. Returns { found, rows: [{ name, platforms, line }], errors }.
 * platforms is the normalised text ("Windows, Mac"); line is 1-based in the guide.
 */
export function parsePackList(text) {
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => l.trim() === START);
  const end = lines.findIndex((l, i) => i > start && l.trim() === END);
  if (start === -1 || end === -1) return { found: false, rows: [], errors: [`has no marked pack list (${START} ... ${END})`] };
  const rows = [];
  const errors = [];
  for (let i = start + 1; i < end; i++) {
    const line = lines[i];
    if (!line.trim().startsWith('|')) { if (line.trim()) errors.push(`${i + 1}: pack list line is not a table row`); continue; }
    const [name, platforms, ...rest] = cells(line);
    if (/^-+$/.test(name) || name === 'Pack') continue; // header and separator
    if (!name || platforms === undefined || rest.length) { errors.push(`${i + 1}: pack list row must have two cells (Pack | Platforms)`); continue; }
    const words = platforms.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
    if (!words.length || !words.every((w) => LABEL[w])) { errors.push(`${i + 1}: platforms for "${name}" must be Windows, Mac or both`); continue; }
    rows.push({ name, platforms: platformText(words), line: i + 1 });
  }
  return { found: true, rows, errors };
}

/**
 * The official packs of a catalogue. Only these must appear in the guide table (CONTRIBUTING:
 * "every official pack"); a pack with official: false is a community pack (WQ-7).
 */
export const officialPacks = (catalog) => (catalog?.packs ?? []).filter((p) => p.official !== false);

/**
 * Compares the guide's pack list with a catalogue. Returns error strings that name each pack:
 * an official pack missing from the guide, a guide row with no official pack, a repeated row,
 * and different platforms (which would make the Mac count differ). source names where the
 * catalogue came from in the messages.
 */
export function comparePackList(rows, catalog, { source = 'catalog.json' } = {}) {
  const errors = [];
  const packs = new Map(officialPacks(catalog).map((p) => [p.name, p]));
  const seen = new Map();
  for (const r of rows) {
    if (seen.has(r.name)) { errors.push(`${r.line}: pack list repeats "${r.name}" (also line ${seen.get(r.name)})`); continue; }
    seen.set(r.name, r.line);
    const p = packs.get(r.name);
    if (!p) { errors.push(`${r.line}: pack list names "${r.name}", which is not an official pack in ${source}`); continue; }
    const want = platformText(p.platforms ?? []);
    if (r.platforms !== want) errors.push(`${r.line}: pack list shows "${r.name}" on ${r.platforms}, ${source} has ${want}`);
  }
  for (const [name, p] of packs) {
    if (!seen.has(name)) errors.push(`pack list is missing "${name}" (${p.id}) from ${source}; add the row: | ${name} | ${platformText(p.platforms ?? [])} |`);
  }
  return errors;
}

/** The marked table for a catalogue, sorted by name (used to write or repair the guide). */
export function renderPackList(catalog) {
  const rows = [...officialPacks(catalog)].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
    .map((p) => `| ${p.name} | ${platformText(p.platforms ?? [])} |`);
  return [START, '| Pack | Platforms |', '|---|---|', ...rows, END].join('\n');
}

/** Runs the check on the guide text. Returns error strings ("<line>: ..." or plain). */
export function checkGuidePackList(text, catalog, options) {
  const { found, rows, errors } = parsePackList(text);
  if (!found) return errors;
  return [...errors, ...comparePackList(rows, catalog, options)];
}
