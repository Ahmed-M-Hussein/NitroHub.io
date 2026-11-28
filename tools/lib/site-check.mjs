// Rules for the site-consistency check (US-4). Pure string functions; tools/check-site.mjs reads
// the files and combines these with the old-name, facts, layout and catalogue checks.

const lineAt = (text, index) => text.slice(0, index).split('\n').length;
const blank = (s) => s.replace(/[^\n]/g, ' ');
const QUOTED = `(?:"([^"]*)"|'([^']*)')`;
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*${QUOTED}`, 'i')); return m ? (m[1] ?? m[2]) : undefined; };

/** HTML with scripts, styles and comments blanked out (line numbers are kept). */
export function markupOnly(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, blank)
    .replace(/<style\b[\s\S]*?<\/style>/gi, blank)
    .replace(/<!--[\s\S]*?-->/g, blank);
}

/** Visible text of a page (tags replaced by spaces, entities left as written). */
export const visibleText = (html) => markupOnly(html).replace(/<[^>]*>/g, blank);

const EXTERNAL = /^(?:https?:)?\/\//i;

/**
 * External links without rel="noopener" (NFR-4). A link counts as external when its href is
 * http(s) or protocol-relative, or when it is bound to a URL fact (data-fact-href), which is
 * always external even while hidden. Returns { line, href } records.
 */
export function linksWithoutNoopener(html) {
  const out = [];
  const text = markupOnly(html);
  for (const m of text.matchAll(/<a\b[^>]*>/gi)) {
    const href = attr(m[0], 'href');
    const bound = attr(m[0], 'data-fact-href');
    if (!(href && EXTERNAL.test(href)) && !bound) continue;
    const rel = (attr(m[0], 'rel') ?? '').toLowerCase().split(/\s+/);
    if (!rel.includes('noopener')) out.push({ line: lineAt(text, m.index), href: href ?? `(fact ${bound})` });
  }
  return out;
}

/** ids (and legacy name anchors) defined in a page. */
export function anchorsIn(html) {
  const ids = new Set();
  for (const m of markupOnly(html).matchAll(/\s(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) ids.add(m[1] ?? m[2]);
  return ids;
}

/**
 * Relative links in HTML (href and src) or Markdown (](target)). Returns { line, target } records
 * for links that stay on this site. Bare "#" (a script-driven placeholder) and absolute URLs are
 * skipped; "javascript:" and other script schemes are returned so the caller can reject them.
 */
export function relativeLinks(text, { markdown = false } = {}) {
  const out = [];
  const source = markdown ? text : markupOnly(text);
  const found = [];
  for (const m of source.matchAll(/<[a-z][^<>]*>/gi)) {
    for (const name of ['href', 'src']) {
      const value = attr(m[0], name);
      if (value !== undefined) found.push({ index: m.index, target: value.trim() });
    }
  }
  if (markdown) {
    const prose = text.replace(/```[\s\S]*?```/g, blank);
    for (const m of prose.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) found.push({ index: m.index, target: m[1] });
  }
  for (const f of found) {
    if (f.target === '#' || f.target === '' || EXTERNAL.test(f.target) || /^(?:mailto|tel|nitrohub):/i.test(f.target)) continue;
    out.push({ line: lineAt(source, f.index), target: f.target });
  }
  return out;
}

/** Splits "page.html?x#frag" into { path, fragment } and decodes both. */
export function splitTarget(target) {
  const [beforeHash, ...rest] = target.split('#');
  const path = beforeHash.split('?')[0];
  const safe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  return { path: safe(path), fragment: rest.length ? safe(rest.join('#')) : undefined };
}

/** Developer instructions that must not appear on visitor pages (D-15, BR-6). */
export const DEVELOPER_TERMS = [/\bgit clone\b/i, /\bdotnet\b/i, /\bnpm install\b/i];

/** Developer terms in the visible text of a page. Returns { line, term } records. */
export function developerTerms(html) {
  const text = visibleText(html);
  const out = [];
  for (const re of DEVELOPER_TERMS) {
    for (const m of text.matchAll(new RegExp(re.source, 'gi'))) out.push({ line: lineAt(text, m.index), term: m[0] });
  }
  return out.sort((a, b) => a.line - b.line);
}
