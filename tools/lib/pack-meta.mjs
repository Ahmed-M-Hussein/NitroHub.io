// Pack marketplace metadata (packs/<id>.meta.json), US-27 and US-29.
//
// The optional fields (tags, version, dates, verification, sources, assumptions, notes) live only
// in the site-side meta file and in catalog.json. Pack files (*.nitrohub-pack.json) and
// pack-schema.js are not changed, so released agents never see them (OI-9, NFR-13, BR-32).
// Every field is optional; a meta file with only the original fields stays valid.

/**
 * The 13 marketplace categories (US-33, BR-18, D-10; OI-4 accepted). "Community" is gone (D-11).
 * The marketplace builds its category chips from catalog.json, so this list is the only copy the
 * gate uses; generator.js mirrors it for personal packs.
 */
export const CATEGORIES = Object.freeze(['AI assistants', 'Audio and music', 'Browsers', 'Communication', 'Design and photo', 'Development', 'Game development and 3D', 'Gaming', 'Notes and tasks', 'Office and documents', 'Streaming and media', 'System tools', 'Video editing']);

/** Fields every meta file had before Sprint 2. */
export const BASE_FIELDS = ['name', 'category', 'description', 'color', 'icon', 'platforms', 'match', 'author', 'official'];

/** Optional fields added by US-27 (BR-32). Order is the order they appear in catalog.json. */
export const OPTIONAL_FIELDS = ['tags', 'version', 'added', 'updated', 'sources', 'assumptions', 'platformNote', 'macEquivalent', 'minControlsJustification', 'verification'];

/** Verification levels (BR-22). "untested" exists in the BRD but is never used in the marketplace (OI-7). */
export const LEVELS = Object.freeze({ untested: 'untested', schemaValidated: 'schema-validated', testedInApp: 'tested-in-app' });

export const PLATFORMS = ['windows', 'mac'];
export const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const TAG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const APP_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/;
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

export const LIMITS = Object.freeze({ assumptions: 500, platformNote: 200, justification: 500, sources: 10, tags: 8, tested: 20 });

/** True for a real calendar date written as YYYY-MM-DD. */
export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// SEC-12: error messages print untrusted keys and values through these helpers, so a newline or
// control character in a pull request's JSON is escaped and cannot start a new log line (for
// example a GitHub Actions "::error::" workflow command).

/** An untrusted value, JSON-quoted ("a\nb" stays on one line). */
export const quote = (v) => JSON.stringify(v) ?? String(v);
/** An id, version or path printed bare when it is a plain token, JSON-quoted otherwise. */
export const plain = (v) => (typeof v === 'string' && /^[A-Za-z0-9._/-]{1,200}$/.test(v) ? v : quote(v));
/** "<at>.<key>" for a plain key, "<at>[<JSON-quoted key>]" otherwise. */
export const keyPath = (at, key) => (/^[A-Za-z_$][A-Za-z0-9_$-]{0,63}$/.test(key) ? `${at}.${key}` : `${at}[${JSON.stringify(key)}]`);
/**
 * Last line of defence for command-line output: escapes every control character (and the Unicode
 * line and paragraph separators) in one message, so it always prints as a single log line.
 */
export const oneLine = (s) => String(s).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Days a date may lie ahead of the checking machine's UTC date (time zones, DEF-1). */
export const FUTURE_TOLERANCE_DAYS = 1;

/**
 * True for a valid YYYY-MM-DD date later than today (UTC) plus FUTURE_TOLERANCE_DAYS. An "added",
 * "updated" or exclusion date records something that already happened, so it cannot be in the
 * future (DEF-1). `now` is injectable for tests.
 */
export function isFutureDate(value, now = new Date()) {
  if (!isDate(value)) return false;
  const limit = new Date(now.getTime() + FUTURE_TOLERANCE_DAYS * 86_400_000).toISOString().slice(0, 10);
  return value > limit;
}

/** Compares two x.y.z versions. Returns -1, 0 or 1. */
export function compareSemver(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return 0;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const unknownKeys = (obj, allowed) => Object.keys(obj).filter((k) => !allowed.includes(k));

/**
 * Plain-text check for free-text metadata. The text is shown to visitors, so it must not carry
 * markup, URLs, file paths or control characters (BR-32: "no scripts, paths, URLs or credentials").
 * Returns an error string or null.
 */
export function plainTextError(value, max) {
  if (typeof value !== 'string' || !value.trim()) return 'must be non-empty text';
  if (value.length > max) return `must be at most ${max} characters`;
  if (/[\u0000-\u001f\u007f]/.test(value)) return 'must not contain control characters';
  if (/[<>]/.test(value)) return 'must not contain markup (< or >)';
  if (/\b[a-z][a-z0-9+.-]*:\/\//i.test(value) || /\b(?:javascript|data|vbscript|file):/i.test(value) || /\bwww\./i.test(value)) return 'must not contain URLs (use sources)';
  if (/\\|(?:^|\s)(?:~\/|\.{1,2}\/|\/[A-Za-z])|\b[A-Za-z]:[\\/]/.test(value)) return 'must not contain file paths';
  return null;
}

/**
 * Checks a vendor source URL: https only, no credentials or custom port, and the host (plus an
 * optional path prefix) must be on the vendor allowlist in packs/source-domains.json.
 * Allowlist entries are an exact host ("support.microsoft.com") or a host with a path prefix
 * ("github.com/obsproject/"). Returns an error string or null.
 */
export function sourceUrlError(value, allowlist) {
  if (typeof value !== 'string') return 'must be a URL string';
  let url;
  try { url = new URL(value); } catch { return `${quote(value)} is not a valid URL`; }
  if (url.protocol !== 'https:') return `${quote(value)} must use https`;
  if (url.username || url.password) return `${quote(value)} must not contain credentials`;
  if (url.port) return `${quote(value)} must not use a custom port`;
  const host = url.hostname.toLowerCase();
  const ok = allowlist.some((entry) => {
    const slash = entry.indexOf('/');
    if (slash === -1) return host === entry.toLowerCase();
    return host === entry.slice(0, slash).toLowerCase() && url.pathname.startsWith(entry.slice(slash));
  });
  return ok ? null : `${quote(value)} is not on the vendor source allowlist (packs/source-domains.json)`;
}

/** The verification level the catalogue publishes. It is never raised without a tested record. */
export function verificationLevel(meta) {
  const tested = meta?.verification?.tested;
  return Array.isArray(tested) && tested.length > 0 ? LEVELS.testedInApp : LEVELS.schemaValidated;
}

/**
 * Validates one meta file. `ctx` provides the vocabularies:
 *   tags         Set of allowed tag slugs (packs/tags.json)
 *   sources      vendor allowlist entries (packs/source-domains.json)
 *   maintainers  Set of GitHub logins that may approve a justification (tools/maintainers.json)
 *   macPacks     Set of pack ids that support Mac (for macEquivalent)
 *   now          optional Date used as "today" for the future-date check (defaults to the clock)
 * Returns a list of "<id>: meta.<field> ..." error strings (empty when valid).
 */
export function validateMeta(id, m, ctx) {
  const errors = [];
  const who = plain(id);
  const fail = (field, msg) => errors.push(`${who}: meta.${field} ${msg}`);
  if (!isObject(m)) return [`${who}: meta file must be a JSON object`];

  const unknown = unknownKeys(m, [...BASE_FIELDS, ...OPTIONAL_FIELDS]);
  for (const k of unknown) errors.push(`${keyPath(`${who}: meta`, k)} is not a known meta field`);

  if (!CATEGORIES.includes(m.category)) fail('category', `must be one of: ${CATEGORIES.join(', ')}`);
  if (typeof m.name !== 'string' || !m.name || m.name.length > 60) fail('name', 'required (max 60)');
  if (typeof m.description !== 'string' || m.description.length > 200) fail('description', 'required (max 200)');
  if (!/^#[0-9A-Fa-f]{6}$/.test(m.color ?? '')) fail('color', 'must be #RRGGBB');
  const platformsOk = Array.isArray(m.platforms) && m.platforms.length > 0 && m.platforms.every((p) => PLATFORMS.includes(p));
  if (!platformsOk) fail('platforms', 'must be a non-empty list of windows/mac');
  if (typeof m.author !== 'string' || !m.author) fail('author', 'required');

  if (m.tags !== undefined) {
    if (!Array.isArray(m.tags)) fail('tags', 'must be a list of tag slugs');
    else {
      if (m.tags.length > LIMITS.tags) fail('tags', `must have at most ${LIMITS.tags} tags`);
      if (new Set(m.tags).size !== m.tags.length) fail('tags', 'must not repeat a tag');
      for (const t of m.tags) {
        if (typeof t !== 'string' || !TAG.test(t)) fail('tags', `${quote(t)} is not a tag slug (lowercase letters, digits and hyphens)`);
        else if (!ctx.tags.has(t)) fail('tags', `${quote(t)} is not in packs/tags.json`);
      }
    }
  }
  if (m.version !== undefined && (typeof m.version !== 'string' || !SEMVER.test(m.version))) fail('version', 'must be a semantic version x.y.z');
  for (const field of ['added', 'updated']) {
    if (m[field] !== undefined && !isDate(m[field])) fail(field, 'must be a date YYYY-MM-DD');
    else if (isFutureDate(m[field], ctx.now)) fail(field, 'must not be in the future');
  }
  if (isDate(m.added) && isDate(m.updated) && m.updated < m.added) fail('updated', 'must not be before added');

  if (m.sources !== undefined) {
    if (!Array.isArray(m.sources) || !m.sources.length) fail('sources', 'must be a non-empty list of https URLs');
    else {
      if (m.sources.length > LIMITS.sources) fail('sources', `must have at most ${LIMITS.sources} URLs`);
      for (const s of m.sources) { const e = sourceUrlError(s, ctx.sources); if (e) fail('sources', e); }
    }
  }
  if (m.assumptions !== undefined) { const e = plainTextError(m.assumptions, LIMITS.assumptions); if (e) fail('assumptions', e); }
  if (m.platformNote !== undefined) { const e = plainTextError(m.platformNote, LIMITS.platformNote); if (e) fail('platformNote', e); }
  if (m.macEquivalent !== undefined) {
    if (typeof m.macEquivalent !== 'string' || !ID.test(m.macEquivalent)) fail('macEquivalent', 'must be a pack id');
    else if (m.macEquivalent === id) fail('macEquivalent', 'must name a different pack');
    else if (!ctx.macPacks.has(m.macEquivalent)) fail('macEquivalent', `${quote(m.macEquivalent)} is not a published pack with Mac support`);
  }
  if (m.minControlsJustification !== undefined) {
    const j = m.minControlsJustification;
    if (!isObject(j)) fail('minControlsJustification', 'must be an object with reason, approvedBy and date');
    else {
      for (const k of unknownKeys(j, ['reason', 'approvedBy', 'date'])) fail(keyPath('minControlsJustification', k), 'is not a known field');
      const e = plainTextError(j.reason, LIMITS.justification);
      if (e) fail('minControlsJustification.reason', e);
      if (typeof j.approvedBy !== 'string' || !LOGIN.test(j.approvedBy)) fail('minControlsJustification.approvedBy', 'must be a GitHub login');
      else if (!ctx.maintainers.has(j.approvedBy)) fail('minControlsJustification.approvedBy', `${quote(j.approvedBy)} is not in tools/maintainers.json`);
      if (!isDate(j.date)) fail('minControlsJustification.date', 'must be a date YYYY-MM-DD');
    }
  }
  if (m.verification !== undefined) validateVerification(m, platformsOk, fail);
  return errors;
}

function validateVerification(m, platformsOk, fail) {
  const v = m.verification;
  if (!isObject(v)) { fail('verification', 'must be an object'); return; }
  for (const k of unknownKeys(v, ['level', 'tested'])) fail(keyPath('verification', k), 'is not a known field');
  if (v.tested !== undefined) {
    if (!Array.isArray(v.tested)) fail('verification.tested', 'must be a list');
    else {
      if (v.tested.length > LIMITS.tested) fail('verification.tested', `must have at most ${LIMITS.tested} records`);
      v.tested.forEach((t, i) => {
        const f = `verification.tested[${i}]`;
        if (!isObject(t)) { fail(f, 'must be an object with platform, date and appVersion'); return; }
        for (const k of unknownKeys(t, ['platform', 'date', 'appVersion'])) fail(keyPath(f, k), 'is not a known field');
        if (!PLATFORMS.includes(t.platform)) fail(`${f}.platform`, 'must be windows or mac');
        else if (platformsOk && !m.platforms.includes(t.platform)) fail(`${f}.platform`, `${quote(t.platform)} is not one of the pack's platforms`);
        if (!isDate(t.date)) fail(`${f}.date`, 'must be a date YYYY-MM-DD');
        if (typeof t.appVersion !== 'string' || !APP_VERSION.test(t.appVersion)) fail(`${f}.appVersion`, 'must be an app version such as 1.8.0');
      });
    }
  }
  if (v.level !== undefined) {
    const derived = verificationLevel(m);
    if (v.level === LEVELS.untested) fail('verification.level', '"untested" is not used for marketplace packs (OI-7)');
    else if (!Object.values(LEVELS).includes(v.level)) fail('verification.level', `must be ${LEVELS.schemaValidated} or ${LEVELS.testedInApp}`);
    else if (v.level !== derived) fail('verification.level', `${quote(v.level)} does not match the records; the level is derived (${derived}). Remove "level" or add a tested record`);
  }
}

/** The optional metadata as published in catalog.json (validated input only). */
export function catalogFields(m) {
  const out = {};
  for (const field of OPTIONAL_FIELDS) {
    if (field === 'verification') continue;
    if (m[field] !== undefined) out[field] = m[field];
  }
  const tested = m.verification?.tested ?? [];
  out.verification = tested.length ? { level: verificationLevel(m), tested } : { level: verificationLevel(m) };
  return out;
}
