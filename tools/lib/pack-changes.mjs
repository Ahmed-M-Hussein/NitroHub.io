// Pull request checks that compare the pack catalogue with the base branch.
//   US-29: only a maintainer may add, change or remove a "Tested in app" record, or approve a
//          minControlsJustification (BR-22, BR-19).
//   US-28: tools/quality-baseline.json may only shrink (ratchet).
//   US-30: a changed pack needs a higher version, a newer updated date and a change note in
//          packs/changelog.json; added and removed packs need a note too. The changelog is append-only.
//
// Inputs are plain data so the rules can be unit-tested without git:
//   base, head  Map<id, { pack: string|null, meta: object|null }> (pack text normalised to LF)

import { ID, SEMVER, isDate, isFutureDate, compareSemver, plainTextError, quote as q, plain, keyPath } from './pack-meta.mjs';

const json = (v) => JSON.stringify(v ?? null);

/** True when the "Tested in app" records differ between two meta objects. */
export function testedChanged(baseMeta, headMeta) {
  return json(baseMeta?.verification?.tested ?? []) !== json(headMeta?.verification?.tested ?? []);
}

/** US-29: maintainer-only metadata. Returns error strings. */
export function checkMaintainerOnly({ base, head, author, maintainers }) {
  const errors = [];
  const isMaintainer = Boolean(author) && maintainers.has(author);
  const who = author ? `${q(author)} is not in tools/maintainers.json` : 'the pull request author is unknown (pass --author)';
  for (const id of new Set([...base.keys(), ...head.keys()])) {
    const b = base.get(id)?.meta;
    const h = head.get(id)?.meta;
    if (!h) continue; // a removed pack takes its records with it
    if (testedChanged(b, h) && !isMaintainer) errors.push(`${id}: only a maintainer can record Tested in app (${who})`);
    if (json(b?.minControlsJustification) !== json(h.minControlsJustification) && !isMaintainer) errors.push(`${id}: only a maintainer can approve a minControlsJustification (${who})`);
  }
  return errors;
}

/** US-28: the baseline may only lose entries. Returns error strings. */
export function checkBaselineShrinks(baseBaseline, headBaseline) {
  if (!baseBaseline) return []; // the baseline is introduced by this change
  const keys = (b) => new Set(Object.entries(b?.failures ?? {}).flatMap(([rule, ids]) => ids.map((id) => `${rule} ${id}`)));
  const before = keys(baseBaseline);
  return [...keys(headBaseline)].filter((k) => !before.has(k))
    .map((k) => `tools/quality-baseline.json: new entry ${q(k)}; fix the pack instead (the baseline may only shrink)`);
}

/**
 * US-30: meta fields shown to visitors. Changing one (or the pack file) is a pack change that
 * needs a version bump, a newer updated date and a change note. Bookkeeping fields (version,
 * added, updated) and maintainer records (verification, minControlsJustification) are not.
 */
export const DISPLAY_FIELDS = ['name', 'category', 'description', 'color', 'icon', 'platforms', 'match', 'author', 'official', 'tags', 'sources', 'assumptions', 'platformNote', 'macEquivalent'];
export const CHANGE_TYPES = ['added', 'changed', 'removed'];

/** Validates packs/changelog.json. Returns error strings. `now` is "today" for date checks. */
export function validateChangelog(cl, now = new Date()) {
  const errors = [];
  if (!cl || typeof cl !== 'object' || !Array.isArray(cl.entries)) return ['packs/changelog.json must be an object with an "entries" list'];
  const seen = new Set();
  cl.entries.forEach((e, i) => {
    const at = `packs/changelog.json entries[${i}]`;
    if (!e || typeof e !== 'object' || Array.isArray(e)) { errors.push(`${at} must be an object`); return; }
    for (const k of Object.keys(e)) if (!['pack', 'version', 'date', 'type', 'note'].includes(k)) errors.push(`${keyPath(at, k)} is not a known field`);
    if (typeof e.pack !== 'string' || !ID.test(e.pack)) errors.push(`${at}.pack must be a pack id`);
    if (typeof e.version !== 'string' || !SEMVER.test(e.version)) errors.push(`${at}.version must be a semantic version x.y.z`);
    if (!isDate(e.date)) errors.push(`${at}.date must be a date YYYY-MM-DD`);
    if (!CHANGE_TYPES.includes(e.type)) errors.push(`${at}.type must be added, changed or removed`);
    const textError = plainTextError(e.note, 300);
    if (textError) errors.push(`${at}.note ${textError}`);
    const key = `${plain(e.pack)} ${plain(e.version)} ${plain(e.type)}`;
    if (seen.has(key)) errors.push(`${at} repeats ${key}`);
    seen.add(key);
  });
  errors.push(...validateExclusions(cl.excluded, now));
  return errors;
}

/**
 * BR-21: an app on a pack list that is not published is "excluded with a documented reason".
 * packs/changelog.json "excluded" lists them: { app, pack, story, date, reason }. Optional.
 * build-catalog also checks that an excluded pack id is not published at the same time.
 */
export const EXCLUSION_FIELDS = ['app', 'pack', 'story', 'date', 'reason'];
export function validateExclusions(list, now = new Date()) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) return ['packs/changelog.json "excluded" must be a list'];
  const errors = [];
  const seen = new Set();
  list.forEach((x, i) => {
    const at = `packs/changelog.json excluded[${i}]`;
    if (!x || typeof x !== 'object' || Array.isArray(x)) { errors.push(`${at} must be an object`); return; }
    for (const k of Object.keys(x)) if (!EXCLUSION_FIELDS.includes(k)) errors.push(`${keyPath(at, k)} is not a known field`);
    const appError = plainTextError(x.app, 60);
    if (appError) errors.push(`${at}.app ${appError}`);
    if (typeof x.pack !== 'string' || !ID.test(x.pack)) errors.push(`${at}.pack must be the pack id the app would use`);
    else if (seen.has(x.pack)) errors.push(`${at} repeats ${x.pack}`);
    seen.add(x.pack);
    if (typeof x.story !== 'string' || !/^US-\d+$/.test(x.story)) errors.push(`${at}.story must be a story id such as US-43`);
    if (!isDate(x.date)) errors.push(`${at}.date must be a date YYYY-MM-DD`);
    else if (isFutureDate(x.date, now)) errors.push(`${at}.date must not be in the future`);
    const reasonError = plainTextError(x.reason, 500);
    if (reasonError) errors.push(`${at}.reason ${reasonError}`);
  });
  return errors;
}

const entriesOf = (cl) => (Array.isArray(cl?.entries) ? cl.entries : []);

const excludedOf = (cl) => (Array.isArray(cl?.excluded) ? cl.excluded : []);

/**
 * US-30: published history cannot be rewritten. SEC-11: the BR-21 "excluded" list is append-only
 * too. An exclusion may only disappear in the pull request that publishes that pack (an app is
 * either published or excluded, never both); it can never be edited. `published` holds the pack
 * ids this change adds.
 */
export function checkChangelogAppendOnly(baseChangelog, headChangelog, published = new Set()) {
  const head = new Set(entriesOf(headChangelog).map(json));
  const errors = entriesOf(baseChangelog).filter((e) => !head.has(json(e)))
    .map((e) => `packs/changelog.json: entry for ${plain(e?.pack)} ${plain(e?.version)} was changed or removed; the changelog is append-only`);
  const headExcluded = new Set(excludedOf(headChangelog).map(json));
  const headExcludedIds = new Set(excludedOf(headChangelog).map((x) => x?.pack));
  for (const x of excludedOf(baseChangelog)) {
    if (headExcluded.has(json(x))) continue;
    if (!headExcludedIds.has(x?.pack) && published.has(x?.pack)) continue;
    errors.push(`packs/changelog.json: excluded entry for ${q(x?.pack)} was changed or removed; the excluded list is append-only (an entry may only be removed by the pull request that publishes that pack)`);
  }
  return errors;
}

/** Pack ids that are in head but not in base (published by this change). */
export const addedPacks = (base, head) => new Set([...head.keys()].filter((id) => head.get(id)?.pack && !base.get(id)?.pack));

const displayChanged = (b, h) => DISPLAY_FIELDS.some((f) => json(b?.[f]) !== json(h?.[f]));

/** US-30: version bumps, dates and change notes for added, changed and removed packs. */
export function checkVersioning({ base, head, baseChangelog, headChangelog }) {
  const errors = [];
  const before = new Set(entriesOf(baseChangelog).map(json));
  const fresh = entriesOf(headChangelog).filter((e) => !before.has(json(e)));
  const note = (id, type, version) => fresh.some((e) => e.pack === id && e.type === type && (version === undefined || e.version === version));
  const needNote = (id, type, version) => `${id}: add a changelog entry of type "${type}" to packs/changelog.json (pack "${id}"${version ? `, version ${q(version)}` : ''}, date, note)`;

  for (const id of [...new Set([...base.keys(), ...head.keys()])].sort()) {
    const b = base.get(id);
    const h = head.get(id);
    const inBase = Boolean(b?.pack);
    const inHead = Boolean(h?.pack);
    if (!inBase && !inHead) continue;
    if (!inBase) {
      const v = h.meta?.version;
      if (!v) errors.push(`${id}: a new pack needs a version`);
      if (!h.meta?.added) errors.push(`${id}: a new pack needs an added date`);
      if (v && !note(id, 'added', v)) errors.push(needNote(id, 'added', v));
      continue;
    }
    if (!inHead) {
      if (!note(id, 'removed')) errors.push(needNote(id, 'removed'));
      continue;
    }
    const bv = b.meta?.version;
    const hv = h.meta?.version;
    const changed = b.pack !== h.pack || displayChanged(b.meta, h.meta);
    if (bv && !hv) { errors.push(`${id}: version must not be removed`); continue; }
    if (!bv) {
      // Enrolment (US-31 backfill): the first version may be recorded without a change note,
      // unless the pack file itself changed.
      if (b.pack !== h.pack) {
        if (!hv) errors.push(`${id}: the pack file changed; add a version`);
        else if (!note(id, 'changed', hv)) errors.push(needNote(id, 'changed', hv));
        if (!h.meta?.updated) errors.push(`${id}: the pack file changed; add an updated date`);
      }
      continue;
    }
    const cmp = compareSemver(hv, bv);
    if (cmp < 0) { errors.push(`${id}: version must not decrease (${plain(bv)} to ${plain(hv)})`); continue; }
    if (changed && cmp === 0) errors.push(`${id}: version must increase (still ${plain(hv)})`);
    if (cmp > 0 || changed) {
      if (!h.meta?.updated || (b.meta?.updated && h.meta.updated <= b.meta.updated)) errors.push(`${id}: updated date must be newer than ${b.meta?.updated === undefined ? 'before' : plain(b.meta.updated)}`);
      if (cmp > 0 && !note(id, 'changed', hv)) errors.push(needNote(id, 'changed', hv));
    }
  }
  return errors;
}

/** Runs every pull request rule. */
export function checkPackChanges(input) {
  return [
    ...checkMaintainerOnly(input),
    ...checkBaselineShrinks(input.baseBaseline, input.headBaseline),
    ...(input.headChangelog ? validateChangelog(input.headChangelog) : []),
    ...checkChangelogAppendOnly(input.baseChangelog, input.headChangelog, addedPacks(input.base ?? new Map(), input.head ?? new Map())),
    ...checkVersioning(input),
  ];
}
