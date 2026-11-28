# Pack release checklist (US-32)

Run this before every catalogue release, that is, before merging a branch that adds or changes packs into `main` (merging to `main` publishes the catalogue). It confirms that the changed packs still import in the NitroHub apps people actually have installed (BR-32, NFR-13, risk R-9).

Pack files keep the current portable format v2, and the optional metadata stays in `packs/<id>.meta.json` (OI-9). So this check is a confirmation, not a blocker by design. If OI-9 later moves metadata fields into pack files, repeat the check for every pack that carries them.

## Who and when

- **Who:** the maintainer. Only the maintainer has the released apps and a paired deck.
- **When:** after the catalogue is final (CI green, `catalog.json` rebuilt) and before the merge to `main`.
- **Which apps:** the latest **released** version of each:
  - Mac agent
  - Windows agent
  - iOS app
  - Android app

## Steps

1. **List the packs to import.** Every added pack and every pack whose pack file changed since the last released catalogue needs an import result. Packs whose meta file changed but not the pack file do not need one; you can list one as a sample.

   ```bash
   node tools/check-pack-compat.mjs --base <last release tag or commit> --record docs/06-release/pack-compat-<release>.json
   ```

   The first line of the output names the packs to import.
2. **Create the record** `docs/06-release/pack-compat-<release>.json` from the template below, with one entry per pack to import. Start every result as `pending`.
3. **Import each pack in each app.** Use the pack file from the release branch (`packs/<id>.nitrohub-pack.json`):
   - In the Mac agent and the Windows agent, import the file and confirm it shows all its controls without an error.
   - In the iOS app and the Android app, import the same file (or install it through the marketplace link of a preview build) and confirm it opens without an error.
   - Record `pass` or `fail` per app. Add a short `note` for every failure (the error text).
4. **Fill in who, when and which versions:** `date`, `checkedBy` (your GitHub login) and the four app versions in `apps`.
5. **Run the check again.** Exit code 0 means the release may go. Any `fail` or `pending` result, or a missing pack, holds the release (exit code 1).
6. **If a pack fails to import, the catalogue release is held.** Revert the pack or fix it, then import the fixed version again and update its result. Never release with a `fail` in the record.
7. **Copy the results table into the catalogue release note** (`docs/06-release/release-<version>.md`):

   ```bash
   node tools/check-pack-compat.mjs --base <last release tag or commit> --record docs/06-release/pack-compat-<release>.json --markdown
   ```

## Record template

```json
{
  "about": "US-32 compatibility record for one catalogue release. Results: pass, fail or pending.",
  "release": "catalogue-<version>",
  "base": "<last release tag or commit>",
  "date": "",
  "checkedBy": "",
  "apps": { "mac": "", "windows": "", "ios": "", "android": "" },
  "results": [
    { "pack": "<pack id>", "version": "1.0.0", "mac": "pending", "windows": "pending", "ios": "pending", "android": "pending" }
  ]
}
```

Rules checked by `tools/check-pack-compat.mjs` (`tools/lib/pack-compat.mjs`):

- every added or changed pack has one entry, with the version being released
- each entry has a result for `mac`, `windows`, `ios` and `android`: `pass`, `fail` or `pending`
- once any result is recorded, `date`, `checkedBy` and all four app versions are required
- an entry for a pack that did not change, or was removed, is an error
- notes are plain text (no markup or URLs)

This check is not part of the pull request CI: it needs the maintainer's devices. It is part of the Release addendum of the Definition of Done.
