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

/** Counts derived from the generated catalogue. */
export function deriveFacts(catalog) {
  if (!catalog || !Array.isArray(catalog.packs)) throw new Error('catalog.json must contain a "packs" array');
  const has = (p, platform) => Array.isArray(p.platforms) && p.platforms.includes(platform);
  return {
    packCount: catalog.packs.length,
    macPackCount: catalog.packs.filter((p) => has(p, 'mac')).length,
    windowsPackCount: catalog.packs.filter((p) => has(p, 'windows')).length,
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
  if (facts.releasesUrlConfirmed !== true) out.push('Releases URL still uses the old NitroDeck repository path; rename or redirect not confirmed (OI-1)');
  return out;
}

const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;');
const unescape = (s) => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const lineAt = (text, index) => text.slice(0, index).split('\n').length;
const attr = (attrs, name) => { const m = attrs.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : undefined; };
const hasBool = (attrs, name) => new RegExp(`\\s${name}(?=[\\s/]|$)(?!=)`).test(attrs);
const display = (value) => (isEmpty(value) ? '' : String(value));

const OPEN_TAG = /<([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*?)?(\/?)>/g;
const TEXT_BINDING = /<([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*?\bdata-fact="([A-Za-z0-9_]+)"[^<>]*)>([^<]*)<\/\1>/g;

/**
 * Stamps facts into a page. Returns the new text, the facts used, unknown fact names, and
 * one change record per binding whose output differs from the input (used by --check).
 */
export function applyFacts(text, facts) {
  const used = new Set();
  const unknown = [];
  const changes = [];
  const lookup = (name, index) => {
    used.add(name);
    if (!Object.hasOwn(facts, name)) { unknown.push({ fact: name, line: lineAt(text, index) }); return undefined; }
    return facts[name];
  };

  // Pass 1: opening tags (href, hidden).
  let out = text.replace(OPEN_TAG, (whole, tag, attrs = '', selfClose, index) => {
    const names = [attr(attrs, 'data-fact'), attr(attrs, 'data-fact-href'), ...(attr(attrs, 'data-fact-require') ?? '').split(/\s+/)].filter(Boolean);
    if (!names.length) return whole;
    let next = attrs;
    let anyEmpty = false;
    for (const n of names) if (isEmpty(lookup(n, index))) anyEmpty = true;
    const hrefFact = attr(attrs, 'data-fact-href');
    if (hrefFact) {
      const value = facts[hrefFact];
      const oldHref = attr(next, 'href');
      next = next.replace(/\shref="[^"]*"/, '');
      if (!isEmpty(value)) next = next.replace(/(\sdata-fact-href="[^"]*")/, ` href="${escapeAttr(value)}"$1`);
      const newHref = isEmpty(value) ? undefined : String(value);
      if ((oldHref === undefined ? undefined : unescape(oldHref)) !== newHref) {
        changes.push({ fact: hrefFact, line: lineAt(text, index), kind: 'href', found: oldHref === undefined ? '(no href)' : unescape(oldHref), expected: newHref ?? '(no href)' });
      }
    }
    const wasHidden = hasBool(next, 'hidden');
    if (wasHidden) next = next.replace(/\shidden(?=[\s/]|$)(?!=)/, '');
    if (anyEmpty) next += ' hidden';
    if (wasHidden !== anyEmpty) changes.push({ fact: names.join(', '), line: lineAt(text, index), kind: 'hidden', found: wasHidden ? 'hidden' : 'shown', expected: anyEmpty ? 'hidden' : 'shown' });
    return `<${tag}${next}${selfClose}>`;
  });

  // Pass 2: element text. Line numbers are reported against the original text.
  const lines = [];
  text.replace(TEXT_BINDING, (whole, tag, attrs, name, inner, index) => { lines.push(lineAt(text, index)); return whole; });
  let i = 0;
  out = out.replace(TEXT_BINDING, (whole, tag, attrs, name, inner) => {
    const line = lines[i++];
    const expected = display(facts[name]);
    if (unescape(inner) !== expected) changes.push({ fact: name, line, kind: 'text', found: unescape(inner), expected });
    return `<${tag}${attrs}>${escapeText(expected)}</${tag}>`;
  });
  return { text: out, used, unknown, changes };
}

const COUNT_CLAIM = /\b(\d+)\s+(?:[A-Za-z-]+\s+)?(packs?|assistants|providers|tile types|computers|Mac-compatible)\b/gi;

/**
 * Finds number-plus-keyword claims ("43 Mac-compatible apps", "50 packs") that are not inside a
 * data-fact element. Scripts, styles and comments are ignored. Returns { line, text } records.
 */
export function findUnboundCounts(html) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const visible = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[\s\S]*?<\/style>/gi, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(TEXT_BINDING, (whole, tag, attrs, name, inner) => blank(whole).replace(/^ {4}/, 'FACT'))
    // Inline tags can sit inside a claim; any other tag ends the sentence fragment.
    .replace(/<\/?(a|span|b|strong|em|i|small|abbr|time)\b[^>]*>/gi, blank)
    .replace(/<[^>]*>/g, (tag) => '|' + blank(tag).slice(1));
  const found = [];
  for (const m of visible.matchAll(COUNT_CLAIM)) found.push({ line: lineAt(visible, m.index), text: m[0].replace(/\s+/g, ' ') });
  return found;
}
