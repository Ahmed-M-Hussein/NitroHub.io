# Portable packs v2

New packs may use version 2. Version 1 remains importable. Updated official packs use version 2 and require an updated NitroHub agent and mobile app.

Every version 2 control needs a semantic `icon` identifier from `NitroHubPack.icons` in `pack-schema.js`. Every independently actionable binding also needs an icon. Use an action-specific icon rather than a generic default. Launch items use the application's local icon after the user binds the app.

Version 2 adds built-in `slider` targets (`volume` and `brightness`) and typed `control` interactions: `rocker`, `scroll`, `scrub`, `joystick`, `momentary`, `state`, and `meter`. Orientation, half-column/two-row sizing, sensitivity, defaults, presets, and bindings live in `controlSettings`. Meters expose real host CPU or memory. Relative bindings do not imply readable absolute values. Absolute XY and range commands stay in trusted local layouts rather than portable packs.

Bindings use exactly one of `keys` or `systemAction`; `macKeys` can override Windows keys. Keys and modifiers retain the closed portable vocabulary. Restrict platform metadata when an application's keymap has not been verified on both platforms.

Momentary controls require a `press` key binding. Rockers and scrub strips require `forward` and `backward`. Joysticks require four axis directions. State selectors require a binding for every choice. Native scroll strips need no key bindings. Held keys release on disconnect, revocation, or a device-side timeout.

The generator imports, edits, and exports version 2 controls and preserves nested items. Advanced typed configuration remains explicit. Scripts, paths, credentials, local IDs, and arbitrary URLs remain forbidden. Unknown fields fail validation.

Run `node tools/build-catalog.mjs --validate`. Generate catalog hashes and counts with `node tools/build-catalog.mjs`. Marketplace source packs are authoritative; NitroHub's `tools/sync-control-packs.mjs` refreshes both agents' bundled copies. Review evidence and icon coverage are recorded in `docs/control-pack-review.md` and `docs/control-icon-coverage.json`. After adding or changing a pack, run `node tools/icon-coverage.mjs` to refresh the icon coverage record; the test suite runs `node tools/icon-coverage.mjs --check`, which also fails on any unregistered icon.

## Optional pack metadata (meta file only)

Marketplace metadata lives only in `packs/<id>.meta.json` and is copied into `catalog.json`. The pack file and `pack-schema.js` never change for it, so released agents are unaffected (OI-9, NFR-13). Every field below is optional; a meta file with only the original fields stays valid. Unknown meta fields fail validation.

| Field | Format |
|---|---|
| `tags` | Up to 8 slugs from `packs/tags.json`. A new tag needs its own pull request first: the check uses the base branch's `packs/tags.json` |
| `version` | Semantic version `x.y.z` |
| `added`, `updated` | `YYYY-MM-DD`; `updated` is not before `added` |
| `sources` | Up to 10 `https` links to vendor documentation. The host (or host and path prefix) must be in `packs/source-domains.json` on the base branch (add a new host in its own pull request first). No credentials or ports |
| `assumptions`, `platformNote` | Plain text (max 500 and 200 characters): no markup, URLs, file paths or control characters |
| `macEquivalent` | The id of another published pack that supports Mac |
| `minControlsJustification` | `{ "reason": "...", "approvedBy": "<maintainer login>", "date": "YYYY-MM-DD" }`. `approvedBy` must be in `tools/maintainers.json` |
| `verification` | `{ "tested": [{ "platform": "mac", "date": "YYYY-MM-DD", "appVersion": "1.8.0" }] }`. `level` may be omitted: it is derived (see below) |

```json
{
  "name": "Zoom", "category": "Communication", "description": "...", "color": "#2D8CFF", "icon": "gamepad",
  "platforms": ["windows"], "match": ["Zoom"], "author": "NitroHub", "official": true,
  "tags": ["meetings", "voice-chat"], "version": "1.1.0", "added": "2026-11-01", "updated": "2026-12-01",
  "sources": ["https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0067050"],
  "assumptions": "Zoom Workplace desktop app with the default keymap; the meeting window must be focused."
}
```

## Catalogue quality gate

`node tools/build-catalog.mjs` (every mode) also runs the quality gate (BR-29). Each published pack needs:

- a description that is present, not the generic "Controls and shortcuts for ..." template, unique, and 1 to 3 sentences (`description-*`)
- 2 or more tags (`tags-min`), a version (`version-missing`), an added date (`added-missing`), an updated date (`updated-missing`), at least one official source (`sources-missing`) and assumptions (`assumptions-missing`)
- 8 or more meaningful top-level controls (`min-controls`). A group counts as one; a control whose label or binding repeats an earlier one does not count. A pack below 8 needs an approved `minControlsJustification`
- for a Windows-only pack, a `platformNote`, unless it is on the BR-20 Mac-keymap list in `tools/quality-config.json` (`windows-only-note`)
- every category holds 2 or more packs (`category-size`)

The category list itself and the verification level are enforced by validation, not by the gate.

## Categories and tags (US-33, BR-18)

`category` must be one of the 13 categories in `CATEGORIES` (`tools/lib/pack-meta.mjs`): AI assistants, Audio and music, Browsers, Communication, Design and photo, Development, Game development and 3D, Gaming, Notes and tasks, Office and documents, Streaming and media, System tools, Video editing. Any other value fails validation. The marketplace builds its category chips from `catalog.json`, and `generator.js` offers the same list.

Every pack needs 2 or more `tags` (at most 8) from `packs/tags.json`. To use a new tag or a new vendor documentation host, add it to `packs/tags.json` or `packs/source-domains.json` in its own pull request first: CI checks pull requests with the base branch's vocabularies and rules (SEC-1), so a new category, tag or host only takes effect after it is merged.

Failures that existed when the gate was introduced are listed by rule in `tools/quality-baseline.json`. The gate fails on any failure that is not listed, and also when a listed failure has been fixed but its entry is still there ("remove fixed entry from baseline"). Never add entries; pull requests may only remove them. `node tools/build-catalog.mjs --validate --release` fails while the baseline is not empty; it must be empty before Release 1.

## Verification levels and "Tested in app"

Every pack in `catalog.json` has `verification.level`:

- `schema-validated`: set automatically for every published pack (all published packs pass validation).
- `tested-in-app`: only when the meta file has at least one `verification.tested` record (platform, date and app version), added by a maintainer after using the pack in the NitroHub app. Records are per platform (`mac` or `windows`), and the platform must be one the pack supports.

The level is derived and never raised automatically: a hand-written `level` that does not match the records fails validation. `untested` is not used for marketplace packs; it only describes packs outside the marketplace, such as generator exports (OI-7, assumed as proposed in the BRD).

The "Validate packs" workflow runs the base branch's copy of the tools against your pull request: `build-catalog.mjs --validate --root <your checkout>` and `check-pack-changes.mjs --base origin/<base branch>`, with the pull request author taken from GitHub (`PR_AUTHOR`; `--author` is ignored in CI). So the rules, `pack-schema.js`, `tools/quality-config.json`, `tools/maintainers.json`, `packs/tags.json` and `packs/source-domains.json` are always the base branch's: changing them in your pull request has no effect on its own check. Adding, changing or removing a `tested` record, or a `minControlsJustification`, fails with "only a maintainer can record Tested in app" unless the author is in `tools/maintainers.json` on the base branch. If the base branch has no `tools/maintainers.json`, nobody counts as a maintainer. Run it locally with `--author <your login>`. Changes to `.github/`, `tools/`, `pack-schema.js`, the vocabularies, `packs/changelog.json` and meta files need the maintainer's review (`.github/CODEOWNERS`).

## Versions and change notes

Every change to a published pack raises its version (BR-23). The same pull request check compares each pack with the base branch:

- **Changed pack** (the pack file, or a visitor-facing meta field: name, category, description, colour, icon, platforms, match, author, official, tags, sources, assumptions, platformNote, macEquivalent): `version` must increase ("version must increase"), `updated` must be newer, and `packs/changelog.json` needs an entry `{ "pack", "version", "date", "type": "changed", "note" }` for the new version.
- **New pack:** needs `version`, `added` and a `"type": "added"` entry.
- **Removed pack:** needs a `"type": "removed"` entry.
- Versions never decrease or disappear. `packs/changelog.json` is append-only: existing entries are never edited or removed.
- Recording the first version of an existing pack (the US-31 backfill) needs no change note, unless the pack file changes in the same pull request.
- Changing `added`, `updated`, `verification` or `minControlsJustification` alone is not a pack change.

```json
{ "pack": "zoom", "version": "1.1.0", "date": "2026-12-01", "type": "changed", "note": "Added Raise hand and Start video." }
```

An app on a planned pack list (BR-21, BR-31) that cannot be published, for example because there is no official shortcut documentation for 8 meaningful controls, is recorded in `packs/changelog.json` under `"excluded"`: `{ "app", "pack", "story", "date", "reason" }`. Validation rejects an app that is both published and excluded.

## Feature guide pack list (US-46)

`docs/feature-guide.md` lists every official pack with its platforms in the table between `<!-- pack-list:start -->` and `<!-- pack-list:end -->`. Community packs (`official: false`) are not listed there. `node tools/check-site.mjs` compares that table with the official packs in `packs/` (it builds the catalogue in memory, exactly as `tools/build-catalog.mjs` would, and writes nothing) and fails, naming the pack, when a pack is missing, unknown, repeated or shows different platforms (which would make the guide's Mac count wrong). It does not read `catalog.json`, which is only rebuilt after the merge. So a pull request that adds, removes or renames an official pack, or changes its platforms, updates the table in the same pull request; the error message gives the row to add. Run `node tools/sync-facts.mjs` too: the stamped pack and Mac counts are also derived from `packs/`, so the pull request carries the new counts. Do not edit `catalog.json` (see "By hand" below).

## Catalogue releases: compatibility check (US-32)

Before a catalogue release (the merge to `main` that publishes added or changed packs), the maintainer imports every added or changed pack in the latest released Mac agent, Windows agent, iOS app and Android app, and records the results in `docs/06-release/pack-compat-<release>.json`. Follow `docs/pack-release-checklist.md`. `node tools/check-pack-compat.mjs --base <last release> --record <file>` holds the release (exit code 1) while any result is `fail` or `pending`, or a changed pack has no result. `--markdown` prints the table for the release note.

## Catalogue rebuild and branch protection (maintainers, WQ-4)

After a merge that changes `packs/`, `tools/build-catalog.mjs`, `tools/lib/`, `tools/*.json` or `pack-schema.js`, the "Rebuild catalog" workflow (`.github/workflows/catalog.yml`) regenerates `catalog.json` and pushes a `Rebuild catalog.json` commit straight to `main` as `github-actions[bot]`, using the workflow's `GITHUB_TOKEN`. If main moved in the meantime, the workflow rebases and retries the push up to five times.

`validate.yml` relies on `main` being protected ("Require review from Code Owners" and required status checks). A protected `main` refuses that direct push unless the GitHub Actions bot may bypass the protection. Without the bypass, `catalog.json` on `main` (and so the marketplace) falls behind the packs, and the run fails at the push step. To configure it:

1. Settings > Rules > Rulesets: protect `main` with a branch ruleset (pull request with Code Owner review, required status checks `validate` and `site`, which are the job names of the "Validate packs" and "Site checks" workflows). Both workflows run on every pull request; do not add a `paths` filter to them, or a pull request that skips a required check stays pending.
2. In that ruleset's **Bypass list**, add the **GitHub Actions** app with "Always allow". Keep the bypass list to that app (and repository admins if you want them).
3. If your plan or settings do not offer GitHub Actions in the bypass list (for example with classic branch protection rules, where `github-actions[bot]` cannot be added), the direct push cannot work. Then either push with a dedicated GitHub App or deploy key that is on the bypass list, or change the workflow to open a pull request for the rebuild. Both are workflow changes that need review.
4. Check it: merge a pack change and confirm a `Rebuild catalog.json` commit by `github-actions[bot]` appears on `main` (or that the run reports "catalog.json is already current").

The bypass only covers this one job: it runs on `push` to `main` (never on pull requests), checks out `main`, and holds the write token only in the push step.


## Original version 1 submission reference

# Submitting a pack

Packs live in `packs/`. Each pack is two files:

- `packs/<id>.nitrohub-pack.json`: the pack itself.
- `packs/<id>.meta.json`: how it appears in the marketplace.

`<id>` is lowercase letters, digits and hyphens, up to 48 characters, for example `affinity-photo`.

## The pack file

```json
{
  "format": "nitrohub-pack",
  "version": 1,
  "title": "Affinity Photo",
  "items": [
    { "type": "app", "label": "Affinity Photo", "appName": "Affinity Photo" },
    { "type": "shortcut", "label": "Undo", "keys": { "mods": ["primary"], "key": "z" } },
    { "type": "group", "label": "Layers", "items": [
      { "type": "shortcut", "label": "New layer", "keys": { "mods": ["primary", "shift"], "key": "n" } }
    ] }
  ]
}
```

Rules, all checked automatically:

- Allowed item types: `app`, `shortcut`, `group`, `obs`, `gaming`, `system`, `stats`, `metric`, `media`, `notes`.
- At most 200 controls, six levels of groups, and 1 MiB.
- Labels are at most 120 characters.
- Shortcut `mods` can be `primary` (Ctrl on Windows, Command on Mac), `alt` (Alt, or Option on Mac) and `shift`. Shortcuts that need the Windows key or the Mac Control key are not allowed.
- Shortcut `key` comes from a fixed list: `a`-`z`, `0`-`9`, `f1`-`f20`, `enter`, `escape`, `tab`, `space`, `backspace`, `delete`, the arrow keys, `home`, `end`, `pageup`, `pagedown`, `minus`, `equal`, `comma`, `period`, `slash`, `backslash`, `semicolon`, `quote`, `bracketleft`, `bracketright`, `grave`.
- No scripts, commands, paths, URLs, tokens or any field not listed above. Unknown fields fail validation.

## The meta file

```json
{
  "name": "Affinity Photo",
  "category": "Design and photo",
  "description": "Layers, selections and view shortcuts for Affinity Photo.",
  "color": "#1B72BE",
  "icon": "palette",
  "platforms": ["windows", "mac"],
  "match": ["Affinity Photo"],
  "author": "your-github-name"
}
```

Pick the closest of the 13 categories (there is no separate community category, D-11). `official` is reserved for NitroHub packs and is ignored on community submissions.

## Easiest way: the pack generator

Open `generator.html` (linked from the Packs page), fill in the form, add your shortcuts and download the two files. Then use the GitHub upload button on that page to drop them into `packs/` and open a pull request. The generator checks every rule above as you type.

## By hand

Check your files, then open a pull request that adds both of them:

```bash
node tools/build-catalog.mjs --validate
```

You do not need to update `catalog.json`. A workflow rebuilds it after your pull request is merged. The "Validate packs" check runs the same validation on your pull request.

For an official pack, also add its row to the feature guide pack list and run `node tools/sync-facts.mjs` in the same pull request (see "Feature guide pack list" above); both read `packs/`, not `catalog.json`. The "Site checks" check fails on your pull request if you forget, and its message gives the row and the counts to change. If you used the generator's upload button and cannot run the tools, a maintainer adds them to your pull request before merging. Community packs need neither.

Reviewers look for: shortcuts that really exist in the app, clear labels, and no surprises. Please test the pack in NitroHub on at least one platform first.
