// Shared site facts (US-2). One source (site-facts.json plus values derived from catalog.json)
// is stamped into static pages, so pages read correctly without JavaScript.
//
// Bindings understood in HTML and Markdown files:
//   <span data-fact="name">value</span>   the element text is the fact value
//   <a data-fact-href="name">            the href is the fact value
//   <div data-fact-require="a b">        the element is shown only when every listed fact is set
// When a bound fact is empty, the element gets the `hidden` attribute (and an href binding loses
// its href), so the site never shows placeholder text or a broken link. Re-running the sync after
// the value is set removes `hidden` again.

import { markupOnly } from './site-check.mjs';

/** Facts computed from catalog.json. They must never be typed into site-facts.json. */
export const DERIVED_FACTS = ['packCount', 'macPackCount', 'windowsPackCount'];

/** Facts that must be set before a release. Empty values are reported as release blockers. */
export const RELEASE_FACTS = {
  appStoreUrl: 'App Store URL missing (OI-1)',
  googlePlayUrl: 'Google Play URL missing (OI-1)',
  macVersion: 'Mac companion version missing (D1)',
  macReleaseDate: 'Mac companion release date missing (D1)',
  windowsVersion: 'Windows companion version missing (D1)',
  windowsReleaseDate: 'Windows companion release date missing (D1)',
  minIOS: 'Minimum iOS version missing (OI-2)',
  minIPadOS: 'Minimum iPadOS version missing (OI-2)',
  minAndroid: 'Minimum Android version missing (OI-2)',
  minMacOS: 'Minimum macOS version missing (OI-2)',
  minWindows: 'Minimum Windows version missing (OI-2)',
  macSigned: 'Mac companion signing status missing (OI-2)',
  windowsSigned: 'Windows companion signing status missing (OI-2)',
};

/** True when a fact has no usable value. 0 is a value; null, undefined and "" are not. */
export function isEmpty(value) {
  return value === null || value === undefined || value === '' || value === false;
}

/**
 * Counts derived from the generated catalogue. Only official packs count, so the stated numbers
 * match the guide's pack table and a community pack PR changes no page (WQ-8).
 */
export function deriveFacts(catalog) {
  if (!catalog || !Array.isArray(catalog.packs)) throw new Error('catalog.json must contain a "packs" array');
  const has = (p, platform) => Array.isArray(p.platforms) && p.platforms.includes(platform);
  const official = catalog.packs.filter((p) => p.official !== false);
  return {
    packCount: official.length,
    macPackCount: official.filter((p) => has(p, 'mac')).length,
    windowsPackCount: official.filter((p) => has(p, 'windows')).length,
  };
}

/** Merges typed facts with derived facts. Typing a derived fact is an error. */
export function resolveFacts(siteFacts, catalog) {
  if (!siteFacts || typeof siteFacts !== 'object' || Array.isArray(siteFacts)) throw new Error('site-facts.json must be a JSON object');
  const typed = DERIVED_FACTS.filter((k) => Object.hasOwn(siteFacts, k));
  if (typed.length) throw new Error(`site-facts.json must not set derived facts (${typed.join(', ')}); they come from catalog.json`);
  return { ...siteFacts, ...deriveFacts(catalog) };
}

/** Release blockers for the resolved facts, as human-readable strings. */
export function releaseBlockers(facts) {
  const out = [];
  for (const [key, label] of Object.entries(RELEASE_FACTS)) {
    if (key === 'macSigned' || key === 'windowsSigned') { if (facts[key] !== true && facts[key] !== false) out.push(label); continue; }
    if (isEmpty(facts[key])) out.push(label);
  }
  if (facts.releasesUrlConfirmed !== true) out.push('Releases URL still uses the old NitroDeck repository path, which is not publicly reachable (the app repository is not public); where installers are hosted is pending the stakeholder decision (OI-1)');
  return out;
}

/**
 * Where a URL fact may point (SEC-1, Sprint 2 SEC-6): a host plus a path prefix. Store, release,
 * repository and live-site links of this project only, so a fact cannot point to another GitHub
 * user's repository or releases. Adding a prefix here is a code change that gets reviewed, not a
 * data change. Paths are compared case-insensitively (GitHub logins are case-insensitive).
 */
export const URL_FACT_PREFIXES = ['github.com/Ahmed-M-Hussein/', 'apps.apple.com/', 'play.google.com/', 'ahmed-m-hussein.github.io/'];

/**
 * Why a URL fact value is unsafe, or null when it is a valid https link under an allowed prefix.
 * Credentials and explicit ports are rejected. The path is checked after URL normalisation, so
 * "/Ahmed-M-Hussein/../other" does not pass.
 */
export function urlFactError(value, prefixes = URL_FACT_PREFIXES) {
  if (typeof value !== 'string') return 'must be a URL string';
  let url;
  try { url = new URL(value); } catch { return `${JSON.stringify(value)} is not a valid URL`; }
  if (url.protocol !== 'https:') return `${JSON.stringify(value)} must use https`;
  if (url.username || url.password) return `${JSON.stringify(value)} must not contain credentials`;
  if (url.port || /^https:\/\/[^/?#]*:\d*(?:[/?#]|$)/i.test(value)) return `${JSON.stringify(value)} must not use an explicit port`;
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();
  const ok = prefixes.some((p) => {
    const slash = p.indexOf('/');
    return host === p.slice(0, slash).toLowerCase() && path.startsWith(p.slice(slash).toLowerCase());
  });
  return ok ? null : `${JSON.stringify(value)} is not under an allowed host and path (allowed: ${prefixes.join(', ')})`;
}

/**
 * Validates the resolved facts (SEC-1, DEF-4): every non-empty fact whose name ends in "Url"
 * must be an https URL on an allowed host. Returns error strings.
 */
export function validateFacts(facts) {
  const errors = [];
  for (const [name, value] of Object.entries(facts)) {
    if (!/Url$/.test(name) || isEmpty(value)) continue;
    const e = urlFactError(value);
    if (e) errors.push(`site-facts.json: ${name} ${e}`);
  }
  return errors;
}

const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const unescape = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const lineAt = (text, index) => text.slice(0, index).split('\n').length;
// Attribute values may be double- or single-quoted (DEF-2). Attribute names are matched
// case-insensitively, as a browser reads them, so DATA-FACT is a binding too (Sprint 2 DEF-2).
const QUOTED = `(?:"([^"]*)"|'([^']*)')`;
const attr = (attrs, name) => { const m = attrs.match(new RegExp(`\\s${name}\\s*=\\s*${QUOTED}`, 'i')); return m ? (m[1] ?? m[2]) : undefined; };
const hasBool = (attrs, name) => new RegExp(`\\s${name}(?=[\\s/]|$)(?!\\s*=)`, 'i').test(attrs);
const display = (value) => (isEmpty(value) ? '' : String(value));

const OPEN_TAG = /<([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*?)?(\/?)>/g;
const TEXT_BINDING = /<([a-zA-Z][a-zA-Z0-9-]*)(\s(?:[^<>]*?\s)?data-fact\s*=\s*(["'])([A-Za-z0-9_]+)\3[^<>]*)>([^<]*)<\/\1>/gi;
const UNQUOTED_BINDING = /\sdata-fact(?:-href|-require)?\s*=\s*(?!["'])/i;

/**
 * Stamps facts into a page. Returns the new text, the facts used, unknown fact names, binding
 * errors, and one change record per binding whose output differs from the input (used by --check).
 * Binding errors (DEF-2, SEC-1): a data-fact element that holds nested markup, an unquoted binding
 * attribute, or an href fact that is not a safe URL. Such bindings are never silently skipped.
 */
export function applyFacts(text, facts) {
  const used = new Set();
  const unknown = [];
  const errors = [];
  const changes = [];
  const lookup = (name, index) => {
    used.add(name);
    if (!Object.hasOwn(facts, name)) { unknown.push({ fact: name, line: lineAt(text, index) }); return undefined; }
    return facts[name];
  };
  const textAt = new RegExp(TEXT_BINDING.source, 'yi');

  // Pass 1: opening tags (href, hidden).
  let out = text.replace(OPEN_TAG, (whole, tag, attrs = '', selfClose, index) => {
    if (UNQUOTED_BINDING.test(attrs)) errors.push({ line: lineAt(text, index), message: 'fact binding attributes must be quoted' });
    const textFact = attr(attrs, 'data-fact');
    if (textFact) {
      textAt.lastIndex = index;
      if (!textAt.test(text)) errors.push({ fact: textFact, line: lineAt(text, index), message: `data-fact ${JSON.stringify(textFact)} element must contain plain text only (no nested tags)` });
    }
    const names = [textFact, attr(attrs, 'data-fact-href'), ...(attr(attrs, 'data-fact-require') ?? '').split(/\s+/)].filter(Boolean);
    if (!names.length) return whole;
    let next = attrs;
    let anyEmpty = false;
    for (const n of names) if (isEmpty(lookup(n, index))) anyEmpty = true;
    const hrefFact = attr(attrs, 'data-fact-href');
    if (hrefFact) {
      let value = facts[hrefFact];
      if (!isEmpty(value)) {
        const e = urlFactError(value);
        if (e) { errors.push({ fact: hrefFact, line: lineAt(text, index), message: `data-fact-href ${JSON.stringify(hrefFact)} ${e}` }); value = ''; anyEmpty = true; }
      }
      const oldHref = attr(next, 'href');
      next = next.replace(new RegExp(`\\shref\\s*=\\s*${QUOTED}`, 'i'), '');
      // A replacer function, so "$&", "$'" or "$`" in a value are never expanded (SEC-2).
      if (!isEmpty(value)) next = next.replace(new RegExp(`(\\sdata-fact-href\\s*=\\s*${QUOTED})`, 'i'), (binding) => ` href="${escapeAttr(value)}"${binding}`);
      const newHref = isEmpty(value) ? undefined : String(value);
      if ((oldHref === undefined ? undefined : unescape(oldHref)) !== newHref) {
        changes.push({ fact: hrefFact, line: lineAt(text, index), kind: 'href', found: oldHref === undefined ? '(no href)' : unescape(oldHref), expected: newHref ?? '(no href)' });
      }
    }
    const wasHidden = hasBool(next, 'hidden');
    if (wasHidden) next = next.replace(/\shidden(?=[\s/]|$)(?!\s*=)/i, '');
    if (anyEmpty) next += ' hidden';
    if (wasHidden !== anyEmpty) changes.push({ fact: names.join(', '), line: lineAt(text, index), kind: 'hidden', found: wasHidden ? 'hidden' : 'shown', expected: anyEmpty ? 'hidden' : 'shown' });
    return `<${tag}${next}${selfClose}>`;
  });

  // Pass 2: element text. Line numbers are reported against the original text.
  const lines = [];
  text.replace(TEXT_BINDING, (whole, tag, attrs, q, name, inner, index) => { lines.push(lineAt(text, index)); return whole; });
  let i = 0;
  out = out.replace(TEXT_BINDING, (whole, tag, attrs, q, name, inner) => {
    const line = lines[i++];
    const expected = display(facts[name]);
    if (unescape(inner) !== expected) changes.push({ fact: name, line, kind: 'text', found: unescape(inner), expected });
    return `<${tag}${attrs}>${escapeText(expected)}</${tag}>`;
  });
  return { text: out, used, unknown, errors, changes };
}

// Number words that can stand for a count ("up to four computers"). "one" is left out on purpose.
const WORD_VALUE = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const COUNT_CLAIM = new RegExp(`(?<![\\w.])(\\d+|${Object.keys(WORD_VALUE).join('|')})\\+?\\s+((?:[A-Za-z-]+\\s+){0,2}?(packs?|assistants|providers|tile types|computers|agents|Macs|Mac[- ]compatible))\\b`, 'gi');

/**
 * Finds number-plus-keyword claims ("43 Mac-compatible apps", "50+ packs", "up to four computers")
 * that are not inside a data-fact element, in HTML or Markdown. Scripts, styles and comments are
 * ignored; non-breaking spaces count as spaces (DEF-3).
 * Returns { line, index, text, count, digits, lineText, template } records: count is the number,
 * and index and digits locate the number in the input (offsets are preserved), so an allowlisted
 * claim can be rewritten. lineText is the trimmed source line that holds the claim; template is the
 * same line with the number replaced by "{n}" (DEF-4: allowlist entries match whole lines).
 */
export function findUnboundCounts(html) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const withSpaces = html
    .replace(/&nbsp;|&#160;|&#x0*a0;| /gi, (m) => ' '.repeat(m.length)); // keeps offsets
  // Scripts, styles and comments are blanked in one linear pass, and the tag patterns stop at the
  // next "<", so no pattern rescans the rest of the file on unterminated input (SEC-4).
  const visible = markupOnly(withSpaces)
    .replace(TEXT_BINDING, (whole) => blank(whole).replace(/^ {4}/, 'FACT'))
    // Inline tags can sit inside a claim; any other tag ends the sentence fragment.
    .replace(/<\/?(a|span|b|strong|em|i|small|abbr|time)\b[^<>]*>/gi, blank)
    .replace(/<[^<>]*>/g, (tag) => '|' + blank(tag).slice(1));
  const found = [];
  for (const m of visible.matchAll(COUNT_CLAIM)) {
    const n = m[1].toLowerCase();
    const start = html.lastIndexOf('\n', m.index - 1) + 1;
    const nl = html.indexOf('\n', m.index);
    const raw = html.slice(start, nl === -1 ? html.length : nl);
    const col = m.index - start;
    found.push({
      line: lineAt(visible, m.index), index: m.index, text: m[0].replace(/\s+/g, ' '), count: /^\d+$/.test(n) ? Number(n) : WORD_VALUE[n], digits: m[1].length,
      lineText: raw.trim(), template: `${raw.slice(0, col)}{n}${raw.slice(col + m[1].length)}`.trim(),
    });
  }
  return found;
}

/**
 * Applies the count-claim allowlist (tools/count-claim-allowlist.json). A claim that cannot hold
 * markup (for example inside a Mermaid diagram) is allowed only when an entry for its file matches
 * its whole source line exactly (trimmed, case-sensitive). DEF-4: matching the end of the wording
 * let an entry cover unrelated sentences, which the sync then rewrote.
 *   - An entry with a "fact" writes the number as "{n}" ("Up to {n} computers"), so the line still
 *     matches when the number drifts. The claim passes only while its number equals the fact, and
 *     the sync rewrites only that number on that line.
 *   - An entry without a fact is the exact line, number included: wording that is not a count
 *     claim (its reason says why).
 * Returns { allowed, stale, unbound }; stale records carry the expected value.
 */
export function classifyCounts(claims, file, allowlist, facts) {
  const out = { allowed: [], stale: [], unbound: [] };
  const matches = (e, c) => e.file === file && typeof e.match === 'string' && (e.fact ? c.template === e.match : c.lineText === e.match);
  for (const c of claims) {
    const entry = (allowlist?.entries ?? []).find((e) => matches(e, c));
    if (!entry) out.unbound.push(c);
    else if (!entry.fact || Number(facts[entry.fact]) === c.count) out.allowed.push({ ...c, entry });
    else out.stale.push({ ...c, entry, expected: facts[entry.fact] });
  }
  return out;
}
