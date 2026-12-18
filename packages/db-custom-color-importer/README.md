# DB Custom Color Importer

This plugin imports the custom color variables from Theme Builder Export.

## Features

- Import the Theme Builder download directly as ZIP file or the `theme.tokens.json` from it (older `*-figma-custom-colors.json` exports are still supported)
- Semantic mappings and transparent colors are read from `theme.tokens.json`, so changes in the Theme Builder are applied on the next import
- Select which custom colors to import, the DB default colors of the download are skipped
- Update existing custom foundations and add new color families to them (variable IDs and bindings are kept)
- Create a new custom foundation with Theme, Mode and Colors collections
- **Automatic variable grouping**: Families starting with the variable prefix are organized into nested groups (e.g., `dibe-br-color-01` → `dibe/br-color-01`)
- **Automatic migration**: Variables with the flat naming of earlier versions are renamed to the grouped naming (IDs and bindings are kept)

## Usage

### 1. Create Custom Colors in Theme Builder

Before using this plugin, create your custom color palette in the [DB UX Theme Builder](https://design-system.deutschebahn.com/theme-builder/):

1. Visit the Theme Builder
2. Create or customize your color palette
3. Download the theme

Note: **DB Products**: Only use secondary colors from the DB brand palette for custom colors.

### 2. Select the File

1. Open the plugin in Figma
2. Select the downloaded ZIP file, or `theme.tokens.json` from the unzipped download
3. Select the **Custom colors** to import. Only custom colors can be imported, the DB default colors of the download (brand, neutral, blue, …, informational, …) are provided by the DB UX Core Foundation library and are skipped. In existing foundations, families are marked "(update)" or "(new)".
4. (Optional) Check **"Delete existing color variables"** if you want to start fresh
5. Click **"Import variables"**

### 3. Prefix

- **Existing foundation**: If the file already contains `<prefix>-Theme`, `<prefix>-Mode` and `<prefix>-Colors`, the colors are added to these collections and their prefix is used.
- **New foundation**: Enter the prefix for the collections and variable groups. The plugin suggests it from the file name of older exports (e.g. `DB-RITheme-figma-custom-colors.json` → `ri`) or from the color family names.

**Grouping:** If all selected families share a prefix, it is split off as its own group:

- Example: `dibe-br-color-01` becomes `dibe/br-color-01`
- Example: `db-poi-services` becomes `db/poi-services`
- Families without a common prefix (e.g. `lilac`, `test1`) keep their name

### 4. What Happens During Import

The plugin creates three variable collections in your Figma file:

#### Collection 1: `<prefix>-Theme`

- Contains all raw color values, one mode `Value`
- Organized by color family (e.g., `<prefix>-colors/lilac/0`, `<prefix>-colors/dibe/br-color-01/0`)
- Hidden from publishing
- Used as source for other collections

#### Collection 2: `<prefix>-Mode`

- Contains light and dark mode variants
- Maps base colors to display modes
- Hidden from publishing
- Provides mode-specific color references
- Used as source for other collections

#### Collection 3: `<prefix>-Colors`

- Contains the final adaptive color variables
- Includes modes for:
  - **DB Adaptive**: Links to default DB design system colors
  - **[Your Color Families]**: One mode per imported color family
- Published and ready to use in your designs
- Organized by semantic naming:
  - `<prefix>-adaptive/bg/*` - Background colors (scoped to fills)
  - `<prefix>-adaptive/on-bg/*` - Foreground colors (scoped to text, stroke, effects)
  - `<prefix>-adaptive/origin/*` - Origin colors
  - `<prefix>-adaptive/on-origin/*` - On-origin colors

### 5. Using the Imported Colors

After import, you can use the colors in your designs:

#### Using Custom Colors in Local Components

1. Select a layer in Figma
2. In the color picker, choose from the **`<prefix>-Colors`** collection
3. Switch between modes to see your custom color families
4. The colors automatically adapt between light and dark modes

#### Using Custom Colors in DB Components

To use your custom colors with DB Components (e.g., DBButton, DBTag), you need to create local component wrappers:

1. **Create a local component** (e.g., `CustomTag`) that contains a DB Component instance (e.g., `DBTag`)
2. **Add all necessary variants** that match the original component (interactive states, sizes, etc.)
3. **Override the color variables**: Replace the `db-adaptive/*` color variables with your `<prefix>-adaptive/*` equivalents
4. **Use your local component** in your designs instead of the original DB Component

**Example workflow:**

- Original: `DBTag` uses `db-adaptive/bg/basic/level-1/default`
- Custom: `CustomTag` overrides this with `<prefix>-adaptive/bg/basic/level-1/default`
- Result: Your custom colors are applied while maintaining all component functionality

This approach ensures your custom colors work seamlessly with the DB Design System components while preserving all interactive states and behaviors.

### 6. Import Options

**Delete existing color variables:**

- ✅ **Checked**: Removes all existing custom color collections and creates them fresh

⚠️ Recreating gives all variables new IDs. Files and components using this library lose their color bindings.

- ❌ **Unchecked**: Synchronizes/updates existing variables (default)

Use the delete option when:

- You want to start completely fresh
- You've removed color families from your Theme Builder export
- You're experiencing issues with existing variables

## Color Structure

The plugin maps your custom colors to semantic tokens following this structure:

**Background colors:**

- `bg/basic/level-1/` - Primary background (default, hovered, pressed)
- `bg/basic/level-2/` - Secondary background
- `bg/basic/level-3/` - Tertiary background
- `bg/basic/transparent-full/` - Fully transparent backgrounds
- `bg/basic/transparent-semi/` - Semi-transparent backgrounds
- `bg/vibrant/` - Vibrant/accent backgrounds
- `bg/inverted/` - Inverted backgrounds (contrast-max, contrast-high, contrast-low)

**Foreground colors:**

- `on-bg/basic/emphasis-100/` - Maximum emphasis (default text)
- `on-bg/basic/emphasis-90/` - High emphasis
- `on-bg/basic/emphasis-80/` - Medium-high emphasis
- `on-bg/basic/emphasis-70/` - Medium emphasis
- `on-bg/basic/emphasis-60/` - Medium-low emphasis
- `on-bg/basic/emphasis-50/` - Low emphasis
- `on-bg/vibrant/` - Vibrant foreground
- `on-bg/inverted/` - Inverted foreground

**Origin colors:**

- `origin/` - Origin background colors
- `on-origin/` - Origin foreground colors

### Mapping of current Theme Builder exports

The structure of the Figma Foundation is fixed. The plugin maps the Theme Builder export onto it:

- **Pressed state**: The Theme Builder only exports `default` and `hovered`. Every `pressed` variable gets the value of its `hovered` counterpart (e.g. `origin/pressed` = `origin/hovered`, `bg/vibrant/pressed` = `bg/vibrant/hovered`).
- **Vibrant**: The export contains two vibrant sets per color family:
  - `bg/vibrant/*` and `on-bg/vibrant/*`: palette steps (background 9/12, foreground 1/4). These are imported into the Foundation variables of the same name.
  - `vibrant/*` and `on-vibrant/default`: hex values computed by the Theme Builder (on-color always `#000000`). There is no Foundation variable for them, so they are ignored.

  This is a temporary decision and may change once the DB Theme and the Foundation adopt the new vibrant tokens.
- **Other tokens without a Foundation variable** are ignored as well.

## Requirements

- Valid JSON export from DB UX Theme Builder
- Access to the DB Design System library (for DB Adaptive mode)

## Troubleshooting

**"The selected file does not appear to be a valid JSON."**

- Ensure you're uploading a JSON file exported from Theme Builder
- Verify the file wasn't corrupted during download
- Check that the file contains the expected color structure

**Variables not showing up:**

- Make sure the import completed successfully (check for success message)
- Look for the "Colors" collection in your local variables panel
- Try refreshing the Figma file

**Colors don't match Theme Builder:**

- Check if you selected the correct JSON file
- Try re-importing with "Delete existing color variables" checked
- Verify the JSON file contains the expected color values

**Need help?**

- Create a [GitHub Issue](https://github.com/db-ux-design-system/core/issues) for support

## Tips

- Keep your Theme Builder JSON file for future reference and re-import for updates
- Use descriptive names for your color families in Theme Builder (ideally < 15 characters)
- The "DB Adaptive" mode provides fallback to default DB colors
- Custom color modes allow you to switch between different product colors
- Variables are scoped appropriately (backgrounds to fills, foregrounds to text/stroke)
