// Shared helpers for repository-level tests. Pure string handling, no browser.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const read = (file) => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n');
export const pages = () => readdirSync(root).filter((f) => f.endsWith('.html')).sort();

/** Every translated value for a key across the given dictionary files (FR and AR entries). */
export function translations(key, files = ['i18n.js', 'i18n-features.js']) {
  const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`"${esc}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'g');
  return files.flatMap((f) => [...read(f).matchAll(re)].map((m) => m[1]));
}

/** Elements with data-i18n="key" whose inner HTML is simple (no nested same-tag elements). */
export function i18nElements(html) {
  const out = [];
  const re = /<([a-z0-9]+)([^>]*\sdata-i18n="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/g;
  for (const m of html.matchAll(re)) out.push({ tag: m[1], key: m[3], inner: m[4] });
  return out;
}

export const textOf = (html) => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Number of packs in the committed catalogue source (packs/*.nitrohub-pack.json). */
export const packCount = () => readdirSync(resolve(root, 'packs')).filter((f) => f.endsWith('.nitrohub-pack.json')).length;
