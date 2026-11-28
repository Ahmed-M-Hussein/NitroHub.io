// Pull request checks that compare the pack catalogue with the base branch.
//   US-29: only a maintainer may add, change or remove a "Tested in app" record, or approve a
//          minControlsJustification (BR-22, BR-19).
//   US-28: tools/quality-baseline.json may only shrink (ratchet).
//
// Inputs are plain data so the rules can be unit-tested without git:
//   base, head  Map<id, { pack: string|null, meta: object|null }> (pack text normalised to LF)

const json = (v) => JSON.stringify(v ?? null);

/** True when the "Tested in app" records differ between two meta objects. */
export function testedChanged(baseMeta, headMeta) {
  return json(baseMeta?.verification?.tested ?? []) !== json(headMeta?.verification?.tested ?? []);
}

/** US-29: maintainer-only metadata. Returns error strings. */
export function checkMaintainerOnly({ base, head, author, maintainers }) {
  const errors = [];
  const isMaintainer = Boolean(author) && maintainers.has(author);
  const who = author ? `"${author}" is not in tools/maintainers.json` : 'the pull request author is unknown (pass --author)';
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
    .map((k) => `tools/quality-baseline.json: new entry "${k}"; fix the pack instead (the baseline may only shrink)`);
}

/** Runs every pull request rule. */
export function checkPackChanges(input) {
  return [
    ...checkMaintainerOnly(input),
    ...checkBaselineShrinks(input.baseBaseline, input.headBaseline),
  ];
}
