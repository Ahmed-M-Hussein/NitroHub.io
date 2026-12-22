// Catalogue quality gate with a ratcheting baseline (US-28, BR-29).
//
// Rules, each with a stable id used in tools/quality-baseline.json:
//   description-missing    no description
//   description-generic    the generic template ("Controls and shortcuts for ...")
//   description-duplicate  the same description as another pack
//   description-length     not 1 to 3 sentences
//   tags-min               fewer than 2 tags
//   version-missing        no version
//   updated-missing        no updated date
//   added-missing          no added date (Sprint 4 fix loop 1, DEF-1)
//   sources-missing        no sources field (DEF-1; pack-meta rejects an empty list)
//   assumptions-missing    no assumptions field (DEF-1; pack-meta rejects empty text)
//   min-controls           fewer than 8 meaningful top-level controls and no approved justification
//   windows-only-note      Windows-only pack without a platformNote that is not on the BR-20 Mac-keymap list
//   category-size          a category with fewer than 2 packs (subject "category:<name>")
// The category itself is checked by build-catalog (an unknown category is a hard error), and the
// verification level is always derived (US-29), so neither needs a gate rule.

export const RULES = Object.freeze({
  'description-missing': 'description missing',
  'description-generic': 'generic description (rewrite it to say what the pack controls)',
  'description-duplicate': 'description is not unique',
  'description-length': 'description must be 1 to 3 sentences',
  'tags-min': 'needs 2 or more tags',
  'version-missing': 'version missing',
  'updated-missing': 'updated date missing',
  'added-missing': 'added date missing',
  'sources-missing': 'sources missing (cite the official shortcut reference)',
  'assumptions-missing': 'assumptions missing (app version, keymap and focus)',
  'min-controls': 'below 8 meaningful controls',
  'windows-only-note': 'Windows-only pack needs a platformNote (or a planned Mac keymap, BR-20)',
  'category-size': 'category holds fewer than 2 packs',
});

/** Sentences in a description: split after ., ! or ? followed by a space or the end. */
export function sentenceCount(text) {
  return String(text).trim().split(/(?<=[.!?])\s+/).filter((s) => /[A-Za-z0-9]/.test(s)).length;
}

/** What an item does, so two tiles that do the same thing count once. */
function bindingOf(item) {
  switch (item.type) {
    case 'shortcut': return `keys:${JSON.stringify(item.keys)}|${JSON.stringify(item.macKeys ?? null)}`;
    case 'control': return `control:${item.controlKind}:${JSON.stringify(item.controlSettings?.bindings ?? item.controlSettings?.meterSource ?? null)}`;
    case 'app': return `app:${item.appName ?? item.label}`;
    case 'system': case 'slider': return `${item.type}:${item.systemAction}`;
    case 'metric': return `metric:${item.metricKind}`;
    case 'obs': return `obs:${item.obsPanel}`;
    case 'gaming': return `gaming:${item.gamingPanel}`;
    default: return null; // groups and panels without a target: judged by label only
  }
}

/**
 * Meaningful top-level controls (BR-19): each top-level item counts once, a group counts as one,
 * and an item whose label or binding repeats an earlier item does not count.
 */
export function meaningfulControls(pack) {
  const labels = new Set();
  const bindings = new Set();
  let n = 0;
  for (const item of pack?.items ?? []) {
    const label = String(item.label ?? '').trim().toLowerCase();
    const binding = bindingOf(item);
    const dup = (label && labels.has(label)) || (binding && bindings.has(binding));
    if (label) labels.add(label);
    if (binding) bindings.add(binding);
    if (!dup) n++;
  }
  return n;
}

/**
 * Evaluates the gate. `records` are { id, meta, pack } (validated by build-catalog).
 * `config` is tools/quality-config.json: { minControls, genericDescriptionPrefix, macKeymapPlanned }.
 * Returns failures as { id, rule, message }, sorted by rule then id.
 */
export function evaluateQuality(records, config) {
  const min = config.minControls ?? 8;
  const generic = (config.genericDescriptionPrefix ?? 'Controls and shortcuts for').toLowerCase();
  const planned = new Set(config.macKeymapPlanned ?? []);
  const failures = [];
  const add = (id, rule, detail) => failures.push({ id, rule, message: detail ? `${RULES[rule]} (${detail})` : RULES[rule] });

  const byDescription = new Map();
  for (const r of records) {
    const d = typeof r.meta.description === 'string' ? r.meta.description.trim().toLowerCase() : '';
    if (d) byDescription.set(d, [...(byDescription.get(d) ?? []), r.id]);
  }
  const byCategory = new Map();
  for (const r of records) byCategory.set(r.meta.category, (byCategory.get(r.meta.category) ?? 0) + 1);

  for (const { id, meta: m, pack } of records) {
    const d = typeof m.description === 'string' ? m.description.trim() : '';
    if (!d) add(id, 'description-missing');
    else if (d.toLowerCase().startsWith(generic)) add(id, 'description-generic');
    else {
      const same = byDescription.get(d.toLowerCase());
      if (same.length > 1) add(id, 'description-duplicate', `same as ${same.filter((x) => x !== id).join(', ')}`);
      const s = sentenceCount(d);
      if (s < 1 || s > 3) add(id, 'description-length', `${s} sentences`);
    }
    if (!Array.isArray(m.tags) || m.tags.length < 2) add(id, 'tags-min', `${Array.isArray(m.tags) ? m.tags.length : 0} tags`);
    if (!m.version) add(id, 'version-missing');
    if (!m.updated) add(id, 'updated-missing');
    if (!m.added) add(id, 'added-missing');
    if (!Array.isArray(m.sources) || !m.sources.length) add(id, 'sources-missing');
    if (typeof m.assumptions !== 'string' || !m.assumptions.trim()) add(id, 'assumptions-missing');
    const controls = meaningfulControls(pack);
    if (controls < min && !m.minControlsJustification) add(id, 'min-controls', `${controls} of ${min}; enrich, merge or add an approved minControlsJustification`);
    const windowsOnly = Array.isArray(m.platforms) && m.platforms.length === 1 && m.platforms[0] === 'windows';
    if (windowsOnly && !m.platformNote && !planned.has(id)) add(id, 'windows-only-note');
  }
  for (const [category, count] of byCategory) if (count < 2) add(`category:${category}`, 'category-size', `${count} pack`);

  return failures.sort((a, b) => a.rule.localeCompare(b.rule) || a.id.localeCompare(b.id));
}

/** Flattens a baseline file { failures: { rule: [ids] } } into "rule id" keys. */
export function baselineKeys(baseline) {
  const keys = new Set();
  for (const [rule, ids] of Object.entries(baseline?.failures ?? {})) for (const id of ids) keys.add(`${rule}|${id}`);
  return keys;
}

/**
 * Applies the ratchet. A failure listed in the baseline is tolerated. Any other failure fails the
 * gate, and so does a baseline entry that no longer fails (it was fixed, so it must be removed).
 * With release: true, a non-empty baseline also fails (the baseline must be empty for Release 1).
 * Returns { errors, tolerated, baselineSize }.
 */
export function applyBaseline(failures, baseline, { release = false } = {}) {
  const errors = [];
  const keys = baselineKeys(baseline);
  for (const rule of Object.keys(baseline?.failures ?? {})) if (!RULES[rule]) errors.push(`tools/quality-baseline.json: unknown rule ${JSON.stringify(rule)}`);
  const failing = new Set(failures.map((f) => `${f.rule}|${f.id}`));
  const tolerated = [];
  for (const f of failures) {
    if (keys.has(`${f.rule}|${f.id}`)) tolerated.push(f);
    else errors.push(`${f.id}: ${f.message} [${f.rule}]`);
  }
  for (const key of keys) {
    const [rule, id] = key.split("|");
    if (RULES[rule] && !failing.has(key)) errors.push(`${id}: ${rule} now passes; remove fixed entry from baseline (tools/quality-baseline.json)`);
  }
  if (release && keys.size) errors.push(`tools/quality-baseline.json still lists ${keys.size} failure${keys.size === 1 ? '' : 's'}; the baseline must be empty for a release`);
  return { errors, tolerated, baselineSize: keys.size };
}

/** A baseline object that lists exactly the given failures (used once to create the file). */
export function baselineFrom(failures) {
  const out = {};
  for (const f of failures) (out[f.rule] ??= []).push(f.id);
  for (const ids of Object.values(out)) ids.sort();
  return out;
}
