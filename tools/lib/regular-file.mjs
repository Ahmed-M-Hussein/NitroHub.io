// Regular files only (SEC-9). The pack gate reads packs/ and tools/quality-baseline.json from the
// pull request tree. A pull request can commit any of them as a symbolic link (or put a folder
// there), which would make the gate read a different file from the one that is published. The
// gate therefore checks every such path with lstat, which does not follow links.
import { lstatSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { plain } from './pack-meta.mjs';

/** 'file', 'directory', 'symlink', 'other' or 'missing'. Never follows a symbolic link. */
export function pathKind(path) {
  let st;
  try { st = lstatSync(path); } catch (error) {
    if (error.code === 'ENOENT') return 'missing';
    throw error;
  }
  if (st.isSymbolicLink()) return 'symlink';
  if (st.isFile()) return 'file';
  if (st.isDirectory()) return 'directory';
  return 'other';
}

/** The message for a path that is not what the gate accepts. */
export function notRegularMessage(label, kind) {
  if (kind === 'symlink') return `${label} is a symbolic link; only regular files are accepted (SEC-9)`;
  if (kind === 'directory') return `${label} is a folder; only regular files are accepted (SEC-9)`;
  return `${label} is not a regular file (SEC-9)`;
}

/**
 * Problems under <base>/packs: the folder itself must be a real folder, and every entry in it
 * must be a regular file. Returns error strings; an empty list means the folder is clean.
 */
export function packsFolderProblems(base) {
  const dir = resolve(base, 'packs');
  const kind = pathKind(dir);
  if (kind === 'missing') return [];
  if (kind !== 'directory') return [kind === 'symlink' ? 'packs/ is a symbolic link; only a real folder is accepted (SEC-9)' : 'packs/ is not a folder (SEC-9)'];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const k = pathKind(resolve(dir, name));
    if (k !== 'file') out.push(notRegularMessage(plain(`packs/${name}`), k));
  }
  return out;
}

/** Problems for one optional file: none when it is missing or a regular file. */
export function optionalFileProblems(base, path) {
  const kind = pathKind(resolve(base, path));
  return kind === 'missing' || kind === 'file' ? [] : [notRegularMessage(path, kind)];
}
