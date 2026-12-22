// Pack compatibility check before each catalogue release (US-32, BR-32, NFR-13, R-9).
//
// Before a catalogue release, the maintainer imports the changed packs in the latest released
// NitroHub apps (Mac agent, Windows agent, iOS app, Android app) and records the results in a
// compatibility record (docs/06-release/pack-compat-<release>.json). The checklist is
// docs/pack-release-checklist.md. These rules decide whether the record lets the release go:
//   - every added pack and every pack whose pack file changed needs a result on all four targets
//   - a "fail" on any target holds the release until the pack is reverted or fixed
//   - a "pending" or missing result holds the release (the check has not been run)
// Packs whose meta file changed but whose pack file did not may be listed as a sample.
//
// Inputs are plain data so the rules can be unit-tested without git:
//   base, head  Map<id, { pack: string|null, meta: object|null }> (as in pack-changes.mjs)

import { ID, SEMVER, isDate, plainTextError, quote, plain, keyPath } from './pack-meta.mjs';
import { DISPLAY_FIELDS } from './pack-changes.mjs';

/** The four released apps every changed pack is imported in (NFR-13). */
export const TARGETS = Object.freeze({ mac: 'Mac agent', windows: 'Windows agent', ios: 'iOS app', android: 'Android app' });
export const RESULTS = Object.freeze(['pass', 'fail', 'pending']);
const APP_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/;
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const RECORD_FIELDS = ['about', 'release', 'base', 'date', 'checkedBy', 'apps', 'results'];
const RESULT_FIELDS = ['pack', 'version', ...Object.keys(TARGETS), 'note'];

const json = (v) => JSON.stringify(v ?? null);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Packs that changed between the released catalogue (base) and the release candidate (head).
 * Returns [{ id, change, version, needsImport }], sorted by id. change is "added", "changed"
 * (pack file), "metadata" (meta only) or "removed". needsImport is true for added and changed.
 */
export function releaseChanges(base, head) {
  const out = [];
  for (const id of [...new Set([...base.keys(), ...head.keys()])].sort()) {
    const b = base.get(id);
    const h = head.get(id);
    const inBase = Boolean(b?.pack);
    const inHead = Boolean(h?.pack);
    let change = null;
    if (!inBase && inHead) change = 'added';
    else if (inBase && !inHead) change = 'removed';
    else if (inBase && inHead && b.pack !== h.pack) change = 'changed';
    else if (inBase && inHead && DISPLAY_FIELDS.some((f) => json(b.meta?.[f]) !== json(h.meta?.[f]))) change = 'metadata';
    if (change) out.push({ id, change, version: h?.meta?.version ?? b?.meta?.version ?? null, needsImport: change === 'added' || change === 'changed' });
  }
  return out;
}

/**
 * Checks a compatibility record against the release changes.
 * Returns { errors, held, pending, passed } where:
 *   errors   the record is malformed or incomplete (the release cannot go)
 *   held     "<pack>: failed to import in <target>" (the release is held; revert or fix the pack)
 *   pending  "<pack>: <target> not checked yet"
 *   passed   ids whose four results are "pass"
 * The release may go only when errors, held and pending are all empty.
 */
export function checkCompatRecord(record, changes) {
  const errors = [];
  const held = [];
  const pending = [];
  const passed = [];
  if (!isObject(record)) return { errors: ['the compatibility record must be a JSON object'], held, pending, passed };
  for (const k of Object.keys(record)) if (!RECORD_FIELDS.includes(k)) errors.push(`${keyPath('record', k)} is not a known field`);
  if (typeof record.release !== 'string' || !record.release.trim()) errors.push('record.release must name the catalogue release');
  if (!Array.isArray(record.results)) return { errors: [...errors, 'record.results must be a list'], held, pending, passed };

  const byId = new Map(changes.map((c) => [c.id, c]));
  const seen = new Set();
  let anyChecked = false;
  record.results.forEach((r, i) => {
    const at = `record.results[${i}]`;
    if (!isObject(r)) { errors.push(`${at} must be an object`); return; }
    for (const k of Object.keys(r)) if (!RESULT_FIELDS.includes(k)) errors.push(`${keyPath(at, k)} is not a known field`);
    if (typeof r.pack !== 'string' || !ID.test(r.pack)) { errors.push(`${at}.pack must be a pack id`); return; }
    if (seen.has(r.pack)) errors.push(`${at} repeats ${r.pack}`);
    seen.add(r.pack);
    const c = byId.get(r.pack);
    if (!c || c.change === 'removed') { errors.push(`${r.pack}: not added or changed in this release; remove it from the record`); return; }
    if (c.version && r.version !== c.version) errors.push(`${r.pack}: record is for version ${r.version === undefined ? '(none)' : plain(r.version)}, the release has ${c.version}`);
    if (r.version !== undefined && (typeof r.version !== 'string' || !SEMVER.test(r.version))) errors.push(`${at}.version must be a semantic version x.y.z`);
    if (r.note !== undefined) { const e = plainTextError(r.note, 300); if (e) errors.push(`${at}.note ${e}`); }
    let ok = true;
    for (const [t, label] of Object.entries(TARGETS)) {
      const v = r[t];
      if (!RESULTS.includes(v)) { errors.push(`${r.pack}: ${t} result must be pass, fail or pending`); ok = false; continue; }
      if (v !== 'pending') anyChecked = true;
      if (v === 'fail') { held.push(`${r.pack}: failed to import in the ${label}`); ok = false; }
      if (v === 'pending') { pending.push(`${r.pack}: ${label} not checked yet`); ok = false; }
    }
    if (ok) passed.push(r.pack);
  });
  for (const c of changes) if (c.needsImport && !seen.has(c.id)) errors.push(`${c.id}: ${c.change} pack has no import result (add it to record.results)`);

  // Who checked, when, and in which app versions: required once any result is recorded.
  if (anyChecked || (record.results.length && !pending.length)) {
    if (!isDate(record.date)) errors.push('record.date must be the check date YYYY-MM-DD');
    if (typeof record.checkedBy !== 'string' || !LOGIN.test(record.checkedBy)) errors.push('record.checkedBy must be the GitHub login of the maintainer who ran the check');
    if (!isObject(record.apps)) errors.push('record.apps must list the released app versions tested');
    else for (const [t, label] of Object.entries(TARGETS)) if (typeof record.apps[t] !== 'string' || !APP_VERSION.test(record.apps[t])) errors.push(`record.apps.${t} must be the ${label} version tested (for example 1.8.0)`);
  }
  if (isObject(record.apps)) for (const k of Object.keys(record.apps)) if (!TARGETS[k]) errors.push(`${keyPath('record.apps', k)} is not a known app`);
  return { errors, held, pending, passed };
}

/** A table cell: plain tokens as they are, anything else JSON-quoted with pipes escaped (SEC-12). */
const cell = (v) => (v === undefined || v === null ? '' : typeof v === 'string' && /^[A-Za-z0-9 ._()-]{0,100}$/.test(v) ? v : quote(v).replace(/\|/g, '\\|'));

/** A Markdown table of the record for the catalogue release note. */
export function compatMarkdown(record, changes) {
  const apps = isObject(record?.apps) ? record.apps : {};
  const head = ['Pack', 'Version', 'Change', ...Object.entries(TARGETS).map(([t, label]) => `${label}${apps[t] ? ` ${cell(apps[t])}` : ''}`)];
  const byId = new Map(changes.map((c) => [c.id, c]));
  const lines = [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`];
  for (const r of Array.isArray(record?.results) ? record.results : []) {
    if (!isObject(r)) continue;
    lines.push(`| ${[r.pack, r.version, byId.get(r.pack)?.change, ...Object.keys(TARGETS).map((t) => r[t])].map(cell).join(' | ')} |`);
  }
  const who = record?.checkedBy ? `Checked by ${cell(record.checkedBy)}${record.date ? ` on ${cell(record.date)}` : ''}.` : 'Not checked yet.';
  return `${lines.join('\n')}\n\n${who}\n`;
}
