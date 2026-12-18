import {
  BASE_COLLECTION_NAME,
  DISPLAY_MODE_COLLECTION_NAME,
  COLORS_COLLECTION_NAME,
  MODE_NAMES,
} from "../config";
import { FoundationInfo } from "../types";
import { log } from "./logger";

const SUFFIXES = [
  BASE_COLLECTION_NAME,
  DISPLAY_MODE_COLLECTION_NAME,
  COLORS_COLLECTION_NAME,
].map((name) => `-${name}`);

/**
 * Finds the custom foundation of this file. Like the import, it uses the first
 * existing <prefix>-Theme / -Mode / -Colors collections.
 */
export async function findFoundation(): Promise<FoundationInfo | undefined> {
  const localCollections =
    await figma.variables.getLocalVariableCollectionsAsync();
  const collections = localCollections.filter((c) =>
    SUFFIXES.some((suffix) => c.name.endsWith(suffix)),
  );
  if (collections.length === 0) return undefined;

  const colorCol = collections.find((c) =>
    c.name.endsWith(`-${COLORS_COLLECTION_NAME}`),
  );
  let themePrefix: string | undefined;
  if (colorCol) {
    // The prefix of the adaptive variables is the reliable source,
    // collection names may have been renamed by hand.
    for (const id of colorCol.variableIds) {
      const v = await figma.variables.getVariableByIdAsync(id);
      const match = v?.name.match(/^(.+)-adaptive\//);
      if (match) {
        themePrefix = match[1];
        break;
      }
    }
  }
  if (!themePrefix) {
    const name = (colorCol ?? collections[0]).name;
    themePrefix = name.slice(0, name.lastIndexOf("-"));
  }

  return {
    themePrefix,
    collections: collections.map((c) => c.name),
    families: colorCol
      ? colorCol.modes
          .map((m) => m.name)
          .filter((name) => name !== MODE_NAMES.DB_ADAPTIVE)
      : [],
  };
}

/** Naming of a family as it is used in the file. */
export interface FamilyNames {
  /** Mode name in the Colors collection. */
  mode: string;
  /** Group in the Mode collection, e.g. "nemo/seatType-ruhe". */
  display: string;
  /** Group in the Theme collection, e.g. "nemo-colors/nemo/seatType-ruhe". */
  base: string;
}

const PROBE_SEMANTIC = "bg/basic/level-1/default";

async function aliasTarget(value: unknown) {
  if (
    value &&
    typeof value === "object" &&
    (value as VariableAlias).type === "VARIABLE_ALIAS"
  ) {
    return figma.variables.getVariableByIdAsync((value as VariableAlias).id);
  }
  return null;
}

/**
 * Reads the naming of the families that already exist in the Colors collection,
 * keyed by the lower-case family name. The names are taken from the alias chain
 * (Colors -> Mode -> Theme), so families imported with another theme prefix or
 * another spelling (e.g. "nemo-seatType-ruhe" vs. "nemo-seattype-ruhe") are
 * updated in place instead of being duplicated.
 */
export async function resolveExistingFamilies(): Promise<
  Map<string, FamilyNames>
> {
  const result = new Map<string, FamilyNames>();
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const colorCol = collections.find((c) =>
    c.name.endsWith(`-${COLORS_COLLECTION_NAME}`),
  );
  if (!colorCol) return result;

  let probe: Variable | null = null;
  for (const id of colorCol.variableIds) {
    const v = await figma.variables.getVariableByIdAsync(id);
    if (v?.name.endsWith(`-adaptive/${PROBE_SEMANTIC}`)) {
      probe = v;
      break;
    }
  }

  for (const mode of colorCol.modes) {
    if (mode.name === MODE_NAMES.DB_ADAPTIVE) continue;
    const names: FamilyNames = {
      mode: mode.name,
      display: mode.name,
      base: "",
    };
    const display = probe
      ? await aliasTarget(probe.valuesByMode[mode.modeId])
      : null;
    if (display?.name.endsWith(`/${PROBE_SEMANTIC}`)) {
      names.display = display.name.slice(0, -PROBE_SEMANTIC.length - 1);
      const base = await aliasTarget(Object.values(display.valuesByMode)[0]);
      if (base) names.base = base.name.slice(0, base.name.lastIndexOf("/"));
    }
    result.set(mode.name.toLowerCase(), names);
  }
  return result;
}

export async function getOrCreateCollections(prefix: string) {
  log.subsection("Getting or Creating Collections");

  const localCollections =
    await figma.variables.getLocalVariableCollectionsAsync();

  // First, try to find existing collections with any prefix
  let baseCol = localCollections.find((c) =>
    c.name.endsWith(`-${BASE_COLLECTION_NAME}`),
  );
  let displayCol = localCollections.find((c) =>
    c.name.endsWith(`-${DISPLAY_MODE_COLLECTION_NAME}`),
  );
  let colorCol = localCollections.find((c) =>
    c.name.endsWith(`-${COLORS_COLLECTION_NAME}`),
  );

  // If existing collections found, use them (don't rename)
  // If not found, create new ones with the provided prefix
  if (!baseCol) {
    const baseColName = `${prefix}-${BASE_COLLECTION_NAME}`;
    baseCol = figma.variables.createVariableCollection(baseColName);
    log.info(
      `Created new collection: ${baseColName}`,
      "getOrCreateCollections",
    );
  } else {
    log.info(
      `Using existing collection: ${baseCol.name}`,
      "getOrCreateCollections",
    );
  }

  if (!displayCol) {
    const displayColName = `${prefix}-${DISPLAY_MODE_COLLECTION_NAME}`;
    displayCol = figma.variables.createVariableCollection(displayColName);
    log.info(
      `Created new collection: ${displayColName}`,
      "getOrCreateCollections",
    );
  } else {
    log.info(
      `Using existing collection: ${displayCol.name}`,
      "getOrCreateCollections",
    );
  }

  if (!colorCol) {
    const colorColName = `${prefix}-${COLORS_COLLECTION_NAME}`;
    colorCol = figma.variables.createVariableCollection(colorColName);
    log.info(
      `Created new collection: ${colorColName}`,
      "getOrCreateCollections",
    );
  } else {
    log.info(
      `Using existing collection: ${colorCol.name}`,
      "getOrCreateCollections",
    );
  }

  return { baseCol, displayCol, colorCol };
}

export function setupDisplayModes(
  displayCol: VariableCollection,
  baseCol: VariableCollection,
) {
  log.subsection("Setting up Display Modes");
  log.debug(`Display collection: ${displayCol.name}`, "setupDisplayModes");
  log.debug(`Base collection: ${baseCol.name}`, "setupDisplayModes");

  // Setup Display Collection (Mode) with Light and Dark modes
  if (displayCol.modes[0].name !== MODE_NAMES.LIGHT) {
    displayCol.renameMode(displayCol.modes[0].modeId, MODE_NAMES.LIGHT);
    log.info(`Renamed mode to: ${MODE_NAMES.LIGHT}`, "setupDisplayModes");
  }

  if (!displayCol.modes.find((m) => m.name === MODE_NAMES.DARK)) {
    displayCol.addMode(MODE_NAMES.DARK);
    log.info(`Added mode: ${MODE_NAMES.DARK}`, "setupDisplayModes");
  }

  const lightModeId = displayCol.modes.find(
    (m) => m.name === MODE_NAMES.LIGHT,
  )!.modeId;
  const darkModeId = displayCol.modes.find(
    (m) => m.name === MODE_NAMES.DARK,
  )!.modeId;

  // Theme collection (baseCol) should only have one mode
  if (baseCol.modes[0].name !== MODE_NAMES.BASE) {
    baseCol.renameMode(baseCol.modes[0].modeId, MODE_NAMES.BASE);
    log.info(`Renamed base mode to: ${MODE_NAMES.BASE}`, "setupDisplayModes");
  }

  // Remove any additional modes from Theme collection
  while (baseCol.modes.length > 1) {
    const modeToRemove = baseCol.modes[1];
    log.debug(`Removing extra mode: ${modeToRemove.name}`, "setupDisplayModes");
    baseCol.removeMode(modeToRemove.modeId);
  }

  log.success("Display modes configured", "setupDisplayModes");
  return { lightModeId, darkModeId };
}

export function setupColorModes(
  colorCol: VariableCollection,
  colorFamilies: string[],
  prefix: string,
) {
  log.subsection("Setting up Color Modes");

  if (colorCol.modes[0].name !== MODE_NAMES.DB_ADAPTIVE) {
    colorCol.renameMode(colorCol.modes[0].modeId, MODE_NAMES.DB_ADAPTIVE);
    log.info(`Renamed mode to: ${MODE_NAMES.DB_ADAPTIVE}`, "setupColorModes");
  }

  const dbAdaptiveModeId = colorCol.modes.find(
    (m) => m.name === MODE_NAMES.DB_ADAPTIVE,
  )!.modeId;

  const colorFamilyModeIds: Record<string, string> = {};

  // Log current modes for debugging
  log.debug(
    `Current modes in collection: ${colorCol.modes.map((m) => m.name).join(", ")}`,
    "setupColorModes",
  );
  log.debug(
    `Color families to process: ${colorFamilies.join(", ")}`,
    "setupColorModes",
  );

  // Build a set of expected mode names (without slashes)
  const expectedModeNames = new Set(colorFamilies);

  // Find modes with slashes that have a corresponding non-slash version
  // These are old grouped modes that should be removed
  const modesToRemove = colorCol.modes.filter((m) => {
    if (m.name === MODE_NAMES.DB_ADAPTIVE) return false;
    if (!m.name.includes("/")) return false;

    // Check if there's a non-slash version of this mode name
    // e.g., "db-poi/db-services" -> "db-poi-db-services"
    const nonSlashVersion = m.name.replace(/\//g, "-");
    return expectedModeNames.has(nonSlashVersion);
  });

  for (const mode of modesToRemove) {
    try {
      colorCol.removeMode(mode.modeId);
      log.info(`Removed old grouped mode: ${mode.name}`, "setupColorModes");
    } catch (e) {
      log.warn(`Could not remove mode ${mode.name}: ${e}`, "setupColorModes");
    }
  }

  for (const family of colorFamilies) {
    // Use original family name for mode names (no grouping with slashes)
    const modeName = family;

    let mode = colorCol.modes.find((m) => m.name === modeName);
    if (!mode) {
      try {
        const newModeId = colorCol.addMode(modeName);
        colorFamilyModeIds[family] = newModeId;
        log.info(`Added color family mode: ${modeName}`, "setupColorModes");
      } catch (e) {
        log.error(`Failed to add mode ${modeName}: ${e}`, e, "setupColorModes");
        throw new Error(
          `Could not add mode "${modeName}" to "${colorCol.name}" (${(e as Error).message}). ` +
            "Your Figma plan may limit the number of modes per collection.",
        );
      }
    } else {
      colorFamilyModeIds[family] = mode.modeId;
      log.debug(`Using existing mode: ${modeName}`, "setupColorModes");
    }
  }

  log.success(
    `Configured ${colorFamilies.length} color family modes`,
    "setupColorModes",
  );
  return { dbAdaptiveModeId, colorFamilyModeIds };
}
