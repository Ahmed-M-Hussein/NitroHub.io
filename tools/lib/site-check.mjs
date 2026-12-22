// Rules for the site-consistency check (US-4). Pure string functions; tools/check-site.mjs reads
// the files and combines these with the old-name, facts, layout and catalogue checks.
// Every scanner here runs in one linear pass over its input (SEC-4): no pattern can backtrack
// across the whole file on unterminated input.

const lineAt = (text, index) => text.slice(0, index).split('\n').length;
const blank = (s) => s.replace(/[^\n]/g, ' ');
const newlinesOnly = (s) => s.replace(/[^\n]/g, '');

/**
 * Blanks every block from an opening pattern (a global regex) to the next closing text, keeping
 * line numbers. A block with no closing text is left as it is, and the scan stops there, because
 * no later block can close either. Linear: each character is visited a bounded number of times.
 */
export function blankBlocks(text, open, close) {
  const lower = text.toLowerCase();
  const re = new RegExp(open.source, open.flags.includes('g') ? open.flags : `${open.flags}g`);
  let out = '';
  let pos = 0;
  for (;;) {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m) break;
    const end = lower.indexOf(close, m.index + m[0].length);
    if (end === -1) break;
    const stop = end + close.length;
    out += text.slice(pos, m.index) + blank(text.slice(m.index, stop));
    pos = stop;
  }
  return out + text.slice(pos);
}

/** HTML with scripts, styles and comments blanked out (line numbers are kept). */
export function markupOnly(html) {
  let text = blankBlocks(html, /<script\b/i, '</script>');
  text = blankBlocks(text, /<style\b/i, '</style>');
  return blankBlocks(text, /<!--/, '-->');
}

const TAG_NAME = /<(\/?)([a-zA-Z][^\s/>]*)/y;
const SPACE = /\s/;

/**
 * Start and end tags, parsed the way a browser tokenises them (DEF-1): attribute values may be
 * double-quoted, single-quoted or unquoted, and a quoted value may contain ">". Attribute names
 * are lower-cased; the first occurrence of a name wins, as in a browser. One linear pass.
 * Returns { index, end, name, closing, attrs } records; attrs is a Map of raw (undecoded) values.
 */
export function parseTags(html) {
  const out = [];
  const n = html.length;
  let i = html.indexOf('<');
  while (i !== -1) {
    TAG_NAME.lastIndex = i;
    const m = TAG_NAME.exec(html);
    if (!m) { i = html.indexOf('<', i + 1); continue; }
    const attrs = new Map();
    let p = TAG_NAME.lastIndex;
    for (;;) {
      while (p < n && (SPACE.test(html[p]) || html[p] === '/')) p++;
      if (p >= n || html[p] === '>') break;
      let s = p;
      p++; // a name may start with "=" (HTML tokeniser rule), so the first character is always taken
      while (p < n && !SPACE.test(html[p]) && html[p] !== '/' && html[p] !== '>' && html[p] !== '=') p++;
      const name = html.slice(s, p).toLowerCase();
      while (p < n && SPACE.test(html[p])) p++;
      let value = '';
      if (html[p] === '=') {
        p++;
        while (p < n && SPACE.test(html[p])) p++;
        const q = html[p];
        if (q === '"' || q === "'") {
          const e = html.indexOf(q, p + 1);
          const stop = e === -1 ? n : e;
          value = html.slice(p + 1, stop);
          p = stop + 1;
        } else {
          s = p;
          while (p < n && !SPACE.test(html[p]) && html[p] !== '>') p++;
          value = html.slice(s, p);
        }
      }
      if (!attrs.has(name)) attrs.set(name, value);
    }
    const end = Math.min(p + 1, n);
    out.push({ index: i, end, name: m[2].toLowerCase(), closing: m[1] === '/', attrs });
    i = end < n ? html.indexOf('<', end) : -1;
  }
  return out;
}

// Phrasing elements that can sit inside a word group without breaking it ("git <b>clone</b>").
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var']);

/**
 * Visible text of a page (entities left as written, line numbers kept). By default every tag
 * becomes spaces. With { joinInline: true }, inline tags are removed without a space, so
 * "git<b> clone</b>" reads "git clone" (DEF-3). With { markBlocks: true }, every other tag starts
 * with "|", so words in different blocks ("<p>git</p><p>clone</p>") never join.
 */
export function visibleText(html, { joinInline = false, markBlocks = false } = {}) {
  const text = markupOnly(html);
  let out = '';
  let pos = 0;
  for (const t of parseTags(text)) {
    if (t.index < pos) continue;
    const tag = text.slice(t.index, t.end);
    const inline = INLINE.has(t.name);
    const replaced = inline && joinInline ? newlinesOnly(tag) : !inline && markBlocks ? `|${blank(tag.slice(1))}` : blank(tag);
    out += text.slice(pos, t.index) + replaced;
    pos = t.end;
  }
  out += text.slice(pos);
  // Doctype and other "<!" declarations; [^<>] keeps this linear.
  return out.replace(/<![^<>]*>?/g, blank);
}

const EXTERNAL = /^(?:https?:)?\/\//i;

/**
 * External links without rel="noopener" (NFR-4). A link counts as external when its href is
 * http(s) or protocol-relative, or when it is bound to a URL fact (data-fact-href), which is
 * always external even while hidden. Quoted, unquoted and ">"-containing values are handled
 * (DEF-1). Returns { line, href } records.
 */
export function linksWithoutNoopener(html) {
  const out = [];
  const text = markupOnly(html);
  for (const t of parseTags(text)) {
    if (t.closing || t.name !== 'a') continue;
    const href = t.attrs.get('href')?.trim();
    const bound = t.attrs.get('data-fact-href');
    if (!(href && EXTERNAL.test(href)) && !bound) continue;
    const rel = (t.attrs.get('rel') ?? '').toLowerCase().split(/\s+/);
    if (!rel.includes('noopener')) out.push({ line: lineAt(text, t.index), href: href || `(fact ${bound})` });
  }
  return out;
}

/** ids (and legacy name anchors) defined in a page. */
export function anchorsIn(html) {
  const ids = new Set();
  for (const t of parseTags(markupOnly(html))) {
    if (t.closing) continue;
    for (const name of ['id', 'name']) if (t.attrs.has(name)) ids.add(t.attrs.get(name));
  }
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
  for (const t of parseTags(source)) {
    if (t.closing) continue;
    for (const name of ['href', 'src']) {
      const value = t.attrs.get(name);
      if (value !== undefined) found.push({ index: t.index, target: value.trim() });
    }
  }
  if (markdown) {
    const prose = blankBlocks(text, /```/, '```');
    // The target excludes "(" and ")" and whitespace, so every attempt ends at the next bracket
    // or space and the scan stays linear on unterminated input (SEC-4).
    for (const m of prose.matchAll(/\]\(([^()\s]+)(?:\s+"[^"\n]*")?\)/g)) found.push({ index: m.index, target: m[1] });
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
export const DEVELOPER_TERMS = [/\bgit\s+clone\b/i, /\bdotnet\b/i, /\bnpm\s+install\b/i];

const NBSP = /&nbsp;|&#160;|&#x0*a0;/gi;

/**
 * Developer terms in the visible text of a page. Non-breaking spaces count as spaces and inline
 * tags do not split a term (DEF-3). Returns { line, term } records.
 */
export function developerTerms(html) {
  const seen = new Set();
  const out = [];
  for (const joinInline of [false, true]) {
    const text = visibleText(html, { joinInline, markBlocks: true }).replace(NBSP, ' ');
    for (const re of DEVELOPER_TERMS) {
      for (const m of text.matchAll(new RegExp(re.source, 'gi'))) {
        const hit = { line: lineAt(text, m.index), term: m[0].replace(/\s+/g, ' ') };
        const key = `${hit.line} ${hit.term.toLowerCase()}`;
        if (!seen.has(key)) { seen.add(key); out.push(hit); }
      }
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

// Comments and string literals in a script. Every alternative either closes or runs to the end
// of its line (or of the file), so each match consumes its input and the scan is linear (SEC-4).
const JS_TOKENS = /\/\/[^\n]*|\/\*(?:[^*]|\*(?!\/))*(?:\*\/)?|"(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?|`(?:[^`\\]|\\[\s\S])*`?/g;
const unescapeJs = (s) => s
  .replace(/\\u\{?0*a0\}?|\\xa0/gi, ' ')
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\n/g, ' ')
  .replace(/\\([\s\S])/g, '$1');

/**
 * Developer terms in visitor text that a script builds (DEF-3): the string literals of data.js,
 * i18n.js and i18n-features.js. Literals may hold HTML, so each one is read like page text.
 * Comments are skipped. Returns { line, term } records.
 */
export function developerTermsInScript(js) {
  const out = [];
  for (const m of js.matchAll(JS_TOKENS)) {
    if (m[0].startsWith('//') || m[0].startsWith('/*')) continue;
    const body = unescapeJs(m[0].slice(1, m[0].endsWith(m[0][0]) && m[0].length > 1 ? -1 : undefined));
    const start = lineAt(js, m.index);
    for (const d of developerTerms(body)) out.push({ line: start + d.line - 1, term: d.term });
  }
  return out;
}
