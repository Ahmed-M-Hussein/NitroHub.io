// Finds "NitroDeck" references and matches them against the documented allowlist (US-1).
// The US-4 site-consistency check reuses this module.

const OLD = /nitrodeck/gi;
const URL_CHAR = /[A-Za-z0-9._~:/?#@!$&*+,;=%-]/;

/** The URL or word around position i (the old name may sit inside a longer URL). */
function tokenAt(text, start, end) {
  let a = start, b = end;
  while (a > 0 && URL_CHAR.test(text[a - 1])) a--;
  while (b < text.length && URL_CHAR.test(text[b])) b++;
  return text.slice(a, b).replace(/^[.,;:]+|[.,;:]+$/g, '');
}

/** The allowlist entry that covers a token in a file, or null. */
export function allowedBy(token, file, allowlist) {
  const lower = token.toLowerCase();
  return allowlist.entries.find((e) => lower.includes(e.match.toLowerCase()) && (!e.file || e.file === file)) ?? null;
}

/** Every old-name reference in a file: { file, line, token, entry } where entry is null if not allowed. */
export function findOldNameRefs(text, file, allowlist) {
  const out = [];
  for (const m of text.matchAll(OLD)) {
    const token = tokenAt(text, m.index, m.index + m[0].length);
    out.push({ file, line: text.slice(0, m.index).split('\n').length, token, entry: allowedBy(token, file, allowlist) });
  }
  return out;
}

/** Visible link texts and headings in an HTML page that contain the old name. */
export function visibleOldName(html) {
  const out = [];
  for (const m of html.matchAll(/<(a|h[1-6]|title|button|summary)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = m[2].replace(/<[^>]*>/g, '');
    if (/nitrodeck/i.test(text)) out.push({ tag: m[1].toLowerCase(), text: text.trim() });
  }
  return out;
}
