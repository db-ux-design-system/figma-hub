# Changelog

## [Unreleased]

### Added

- **Theme Builder download**: imports `theme.tokens.json` and the complete ZIP
  download. Semantic mappings and transparent colors (`color-mix(...)`) are read
  from the file. Older `*-figma-custom-colors.json` exports are still supported.
- **Family selection**: choose which custom colors to import. The DB default
  colors contained in `theme.tokens.json` cannot be imported. Families are
  marked "(update)" or "(new)" for existing foundations.
- **Import summary**: created, updated and migrated variables, plus warnings
  (e.g. missing Core Foundation library).
- **Vibrant base colors**: like the Foundation, every color family gets
  `vibrant-default`, `vibrant-hovered` and `on-vibrant-default` in
  `<prefix>-Theme`, read from the Theme Builder export (one value for light
  and dark, no pressed base color).
- **Re-pointed variables in the import summary**: existing `<prefix>-Mode`
  variables were already re-pointed to the mapping of the new file on
  re-import. The summary now shows their number and links to the release notes
  of Core v6.8.0. The comparison also covers alias plus opacity, so unchanged
  transparent variables are not written again.
- **Warning before importing into another structure**: if the file contains
  custom colors from an earlier import whose structure differs from the
  selected file, the plugin shows what would change before anything is
  written, with "Import anyway" and "Cancel".
  - The list is computed for the file and kept short: one line with a count
    per kind of change (e.g. pressed uses the hovered value, new palette steps,
    new opacity values for transparent colors, vibrant base colors, new and
    unused base colors). It links to the release notes of Core v6.8.0 for the
    details.
  - It also states that variable IDs are kept and bound elements visibly
    change their colors. For a current Theme Builder export, it names what the
    optimized Theme Builder changed.
- **Hint for older exports**: a `*-figma-custom-colors.json` export from the
  previous Theme Builder shows the recommendation to update the theme in the
  current Theme Builder and import its new export.
  - No warning for a first import, the same export again, new families only or
    "Delete existing color variables".

### Fixed

- **Incorrect color alias**: `origin/pressed` referenced the Foundation key of
  `origin/default`. Now: `803d651…3b5149`. Existing files are corrected on the
  next import, as the db-adaptive mode is now always synchronized.
- **Prefix dialog**: the confirmed prefix was not sent to the import (fallback to
  `custom`).
- **Unchanged imports**: values are only written when they differ, so a repeated
  import reports 0 changes.
- **Theme Builder without pressed state**: the current Theme Builder only
  exports default and hovered. All pressed variables of the Foundation now use
  the hovered mapping of the file, instead of warning about a missing base
  color.
  - For exports without pressed tokens, `origin/pressed` now uses the
    `origin-*-hovered` base color instead of `origin-*-pressed`.
- **Theme Builder-only tokens**: tokens without a Foundation variable are
  ignored instead of warning "could not read …". The Foundation structure
  stays unchanged.
- **Vibrant references**: `bg/vibrant/*` and `on-bg/vibrant/*` of the current
  Theme Builder reference the vibrant base tokens
  (`{colors.<color>.vibrant.default}`). They are now read instead of warning
  "could not read …" and falling back to the default mapping.
- **Grey treated as custom color**: the `grey` family of the new Theme Builder
  is now recognized as a DB default color and excluded from the custom colors.

- **Incorrect color alias**: `on-bg/vibrant/pressed` referenced the wrong
  Foundation key.
  - Before: key `85aadee…2408c` (belongs to `on-bg/inverted/pressed`)
  - Now: correct key `581ec00…616f6`, verified against the Core Foundation
    library.
- **Color precision**: hex values are now imported with full precision.
  - Before: RGB channels were rounded to 2 decimals, which could shift a hex
    value by one step (e.g. `#EBFFE6` became `#EBFFE5`).
  - Now: RGB channels use full precision; only the alpha channel is rounded to
    whole percent (Figma requirement).
  - Note: some older Figma files quantize color variables to ~1% internally.
    This is a file-/platform-level limitation outside the plugin's control; the
    plugin writes the exact value.

### Changed

- **Fallback mapping** for exports without semantic tokens:
  `on-bg/basic/emphasis-50/default` now uses light `9` / dark `5`, like the
  current Theme Builder (before: `12` / `3`).
- **Vibrant mapping**: for `theme.tokens.json`, `bg/vibrant/*` and
  `on-bg/vibrant/*` now use the vibrant base colors instead of palette steps,
  like the Foundation. Legacy `*-figma-custom-colors.json` exports still use
  palette steps 9 / 12 / 10 and 1 / 4 / 2 and the old transparent fallback.
  - Before: `bg/vibrant` steps 9 / 12 / 10, `on-bg/vibrant` steps 1 / 4 / 2
  - Now: `bg/vibrant/default` → `vibrant-default`, `bg/vibrant/hovered` and
    `/pressed` → `vibrant-hovered`, `on-bg/vibrant/*` → `on-vibrant-default`
- **Transparent colors**: `bg/basic/transparent-*` variables are now aliases to
  step 6 (light) / step 9 (dark) with an opacity in percent, like the
  Foundation, instead of separate base colors with alpha.
  - The opacities come from the file, e.g. option 2 of the current Theme
    Builder: full 16 % / 18 %, semi 16 % / 24 % (hovered and pressed).
  - Base colors like `transparent-semi-light-hovered` are no longer created.
    Existing ones stay in the file until "Delete existing color variables" is
    used.
- **Plugin window**: larger window, 640 × 760 px instead of 520 × 640 px, for
  the import summary and the new warning.

- **Variable grouping** (breaking): the theme prefix is now split off as its own
  group instead of being kept flat.
  - Before: `dibe-colors/dibe-br-color-01/0`
  - Now: `dibe-colors/dibe/br-color-01/0`
  - Affects the Theme (base) and Mode (display) collections. Adaptive variables
    are unaffected.
- **Processing state**: replaced the custom spinner and misused infotext with a
  proper standalone `DBNotification` (headline + description, `aria-live` for
  screen readers).

### Added

- **Automatic migration of legacy variable names**: on import, variables created
  by earlier versions using the flat naming are renamed to the new grouped
  naming.
  - `dibe-colors/dibe-br-color-01/0` → `dibe-colors/dibe/br-color-01/0`
  - `dibe-br-color-01/<mapping>` → `dibe/br-color-01/<mapping>`
  - Renaming preserves variable IDs and all bindings, so existing designs keep
    working and no duplicates are created on re-import.
  - Safe and idempotent (collision guard); skipped when "Delete existing" is on.
  - The result message reports how many variables were migrated.
- **Flexible prefix selection**: the prefix dialog shows every detected prefix as
  a selectable option (from variable names and/or filename), with free text
  input as a fallback.
- **Smart variable reuse**: existing variables are detected by name and reused
  (values updated) instead of duplicated.
- **Separate collection and variable prefixes**: collections use the chosen
  prefix (e.g. `RI-Theme`, `RI-Mode`, `RI-Colors`) while variables keep their
  original names; grouping is derived from the variable names.

### Removed

- Debug logging that was written to the console during import.

### Technical Details

- New `createVariableGroupPath()` for prefix-based grouping.
- New `migrateLegacyVariableNames()` runs before the variable map is built so
  renamed variables are reused rather than recreated.
- Display mode variables are updated instead of always recreated.
- Logging indicates whether variables were created, updated, or migrated.
