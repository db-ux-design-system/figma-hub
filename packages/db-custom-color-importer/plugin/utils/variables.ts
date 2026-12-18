import {
  AnalyzeResult,
  ComposedColor,
  ImportMessage,
  ImportResult,
  ParsedFamily,
  Rgba,
} from "../types";
import { MAPPINGS, getScopesForMapping, MESSAGES } from "../config";
import { areColorsEqual, isAliasTo, isComposedAliasTo } from "./color";
import { deleteCollections } from "./cleanup";
import {
  FamilyNames,
  findFoundation,
  getOrCreateCollections,
  resolveExistingFamilies,
  setupDisplayModes,
  setupColorModes,
} from "./collections";
import {
  adaptiveVariableName,
  baseVariableName,
  createVariableGroupPath,
  displayVariableName,
} from "./naming";
import { parseTheme } from "./parse";
import { log } from "./logger";

const LIBRARY_KEYS = new Map(MAPPINGS.map((m) => [m.name, m.key]));

interface Counter {
  created: number;
  updated: number;
}

interface Prefixes {
  themePrefix: string;
  variablePrefix: string;
}

type NamesOf = (family: ParsedFamily) => FamilyNames;

/** Existing families keep their naming, new families get the grouped default naming. */
export function createNamesOf(
  existing: Map<string, FamilyNames>,
  { themePrefix, variablePrefix }: Prefixes,
): NamesOf {
  return (family) => {
    const groupPath = createVariableGroupPath(family.name, variablePrefix);
    const defaults: FamilyNames = {
      mode: family.name,
      display: groupPath,
      base: baseVariableName(themePrefix, groupPath, "").slice(0, -1),
    };
    const found = existing.get(family.name.toLowerCase());
    return found
      ? {
          mode: found.mode,
          display: found.display || defaults.display,
          base: found.base || defaults.base,
        }
      : defaults;
  };
}

function alias(id: string): VariableAlias {
  return { type: "VARIABLE_ALIAS", id };
}

/** Alias, or alias with opacity (percent) for transparent tokens. */
export function aliasWithOpacity(
  id: string,
  opacity?: number,
): VariableAlias | ComposedColor {
  return opacity === undefined ? alias(id) : { color: alias(id), opacity };
}

/** True if the current value of a mode already equals `value`. */
export function isUnchanged(
  current: unknown,
  value: Rgba | VariableAlias | ComposedColor,
) {
  return "color" in value
    ? isComposedAliasTo(current, value.color.id, value.opacity)
    : "type" in value
      ? isAliasTo(current, value.id)
      : areColorsEqual(current, value);
}

/** Sets a value only if it differs. Returns true if it changed. */
function setValue(
  variable: Variable,
  modeId: string,
  value: Rgba | VariableAlias | ComposedColor,
) {
  if (isUnchanged(variable.valuesByMode[modeId], value)) return false;
  // Composed colors are not yet part of the plugin typings.
  variable.setValueForMode(modeId, value as VariableValue);
  return true;
}

function setScopes(variable: Variable, scopes: VariableScope[]) {
  const current = variable.scopes;
  if (
    current.length !== scopes.length ||
    scopes.some((s) => !current.includes(s))
  ) {
    variable.scopes = scopes;
  }
}

async function variablesByName(collection: VariableCollection) {
  const map = new Map<string, Variable>();
  for (const v of await figma.variables.getLocalVariablesAsync("COLOR")) {
    if (v.variableCollectionId === collection.id) map.set(v.name, v);
  }
  return map;
}

function getOrCreateVariable(
  map: Map<string, Variable>,
  name: string,
  collection: VariableCollection,
  counter: Counter,
) {
  const existing = map.get(name);
  if (existing) return { variable: existing, isNew: false };
  const variable = figma.variables.createVariable(name, collection, "COLOR");
  map.set(name, variable);
  counter.created++;
  return { variable, isNew: true };
}

export async function createBaseVariables(
  families: ParsedFamily[],
  baseCol: VariableCollection,
  baseModeId: string,
  namesOf: NamesOf,
  counter: Counter,
) {
  log.subsection("Creating Base Variables");
  const varMap = await variablesByName(baseCol);
  const baseMap: Record<string, string> = {};

  for (const family of families) {
    const { base } = namesOf(family);
    for (const [key, color] of Object.entries(family.base)) {
      const varPath = `${base}/${key}`;
      const { variable, isNew } = getOrCreateVariable(
        varMap,
        varPath,
        baseCol,
        counter,
      );
      if (setValue(variable, baseModeId, color) && !isNew) counter.updated++;
      setScopes(variable, []);
      variable.hiddenFromPublishing = true;
      baseMap[varPath] = variable.id;
    }
  }

  log.success(
    `Processed ${Object.keys(baseMap).length} base variables`,
    "createBaseVariables",
  );
  return baseMap;
}

export async function createDisplayModeVariables(
  families: ParsedFamily[],
  displayCol: VariableCollection,
  lightModeId: string,
  darkModeId: string,
  baseMap: Record<string, string>,
  namesOf: NamesOf,
  counter: Counter,
) {
  log.subsection("Creating Display Mode Variables");
  const varMap = await variablesByName(displayCol);
  const displayVarMap: Record<string, string> = {};
  // Existing variables that follow a new mapping (other base color or opacity).
  // They are updated in place, so their IDs and bindings are kept.
  const remapped: string[] = [];

  for (const family of families) {
    const names = namesOf(family);
    for (const [semantic, ref] of Object.entries(family.semantics)) {
      const lId = baseMap[`${names.base}/${ref.light}`];
      const dId = baseMap[`${names.base}/${ref.dark}`];
      if (!lId || !dId) continue;

      const varPath = displayVariableName(names.display, semantic);
      const { variable, isNew } = getOrCreateVariable(
        varMap,
        varPath,
        displayCol,
        counter,
      );
      let changed = setValue(
        variable,
        lightModeId,
        aliasWithOpacity(lId, ref.lightOpacity),
      );
      changed =
        setValue(
          variable,
          darkModeId,
          aliasWithOpacity(dId, ref.darkOpacity),
        ) || changed;
      if (changed && !isNew) {
        counter.updated++;
        remapped.push(varPath);
      }
      setScopes(variable, getScopesForMapping(semantic));
      variable.hiddenFromPublishing = true;
      displayVarMap[varPath] = variable.id;
    }
  }

  log.success(
    `Processed ${Object.keys(displayVarMap).length} display mode variables, ${remapped.length} remapped`,
    "createDisplayModeVariables",
  );
  return { displayVarMap, remapped };
}

export async function createAdaptiveColorVariables(
  families: ParsedFamily[],
  colorCol: VariableCollection,
  dbAdaptiveModeId: string,
  colorFamilyModeIds: Record<string, string>,
  displayVarMap: Record<string, string>,
  themePrefix: string,
  namesOf: NamesOf,
  counter: Counter,
  warnings: string[],
) {
  log.subsection("Creating Adaptive Color Variables");
  const varMap = await variablesByName(colorCol);

  const semantics = new Set(MAPPINGS.map((m) => m.name));
  families.forEach((f) =>
    Object.keys(f.semantics).forEach((s) => semantics.add(s)),
  );

  await Promise.all(
    Array.from(semantics).map(async (semantic) => {
      const sources = families
        .map((family) => ({
          family,
          id: displayVarMap[
            displayVariableName(namesOf(family).display, semantic)
          ],
        }))
        .filter((s) => s.id);

      // Reuse an existing adaptive variable, even if it uses another prefix.
      const adaptivePattern = `-adaptive/${semantic}`;
      let variable = Array.from(varMap.entries()).find(([name]) =>
        name.endsWith(adaptivePattern),
      )?.[1];
      const isNew = !variable;
      if (!variable) {
        // Only create semantic tokens that are backed by an imported family.
        if (sources.length === 0) return;
        variable = getOrCreateVariable(
          varMap,
          adaptiveVariableName(themePrefix, semantic),
          colorCol,
          counter,
        ).variable;
      }

      variable.hiddenFromPublishing = false;
      setScopes(variable, getScopesForMapping(semantic));
      let changed = false;

      const key = LIBRARY_KEYS.get(semantic);
      if (key) {
        try {
          const ext = await figma.variables.importVariableByKeyAsync(key);
          changed = setValue(variable, dbAdaptiveModeId, alias(ext.id));
        } catch (_e) {
          log.warn(
            MESSAGES.WARNING_KEY_NOT_FOUND(key, semantic),
            "createAdaptiveColorVariables",
          );
          warnings.push(
            `DB UX Core Foundation variable for "${semantic}" not found. Is the library enabled in this file?`,
          );
        }
      } else {
        warnings.push(
          `No DB UX Core Foundation variable known for "${semantic}".`,
        );
      }

      for (const { family, id } of sources) {
        changed =
          setValue(
            variable,
            colorFamilyModeIds[namesOf(family).mode],
            alias(id),
          ) || changed;
      }
      if (changed && !isNew) counter.updated++;
    }),
  );

  log.success(
    `Processed ${semantics.size} adaptive color variables`,
    "createAdaptiveColorVariables",
  );
}

/**
 * Migrates variables created by earlier plugin versions from the flat group
 * naming (e.g. "dibe-colors/dibe-br-color-01/0" and
 * "dibe-br-color-01/<mapping>") to the new grouped naming
 * ("dibe-colors/dibe/br-color-01/0" and "dibe/br-color-01/<mapping>").
 *
 * Renaming a variable in Figma preserves its ID and all existing bindings,
 * so this migration does not break references in existing designs and avoids
 * creating duplicate variables on re-import.
 *
 * Safe & idempotent: only renames when the old name exists and the new name
 * does not yet exist (collision guard). Affects the Theme (base) and Mode
 * (display) collections; adaptive variables use no family grouping and are
 * left untouched.
 */
export async function migrateLegacyVariableNames(
  families: ParsedFamily[],
  { themePrefix, variablePrefix }: Prefixes,
): Promise<number> {
  const renameMap = new Map<string, string>();

  for (const family of families) {
    const newGroup = createVariableGroupPath(family.name, variablePrefix);
    // Earlier versions used the flat family name as the group segment.
    const oldGroup = family.name;
    if (oldGroup === newGroup) continue;

    for (const key of Object.keys(family.base)) {
      renameMap.set(
        baseVariableName(themePrefix, oldGroup, key),
        baseVariableName(themePrefix, newGroup, key),
      );
    }
    for (const semantic of Object.keys(family.semantics)) {
      renameMap.set(
        displayVariableName(oldGroup, semantic),
        displayVariableName(newGroup, semantic),
      );
    }
  }

  if (renameMap.size === 0) return 0;

  const allVars = await figma.variables.getLocalVariablesAsync();
  const byName = new Map<string, Variable>();
  for (const v of allVars) byName.set(v.name, v);

  let migrated = 0;
  for (const [oldName, newName] of renameMap) {
    const oldVar = byName.get(oldName);
    if (!oldVar) continue;
    // Collision guard: don't rename onto an already existing new-scheme name.
    if (byName.has(newName)) continue;
    oldVar.name = newName;
    byName.delete(oldName);
    byName.set(newName, oldVar);
    migrated++;
  }

  if (migrated > 0) {
    log.info(
      `Migrated ${migrated} legacy variables to the new naming`,
      "migrateLegacyVariableNames",
    );
  }
  return migrated;
}

/**
 * Only custom colors can be imported. The DB default color families
 * (brand, neutral, blue, …, informational, …) of theme.tokens.json have no own
 * semantic tokens and are provided by the DB UX Core Foundation library.
 */
function parseCustomFamilies(data: unknown) {
  const theme = parseTheme(data);
  const families = theme.families.filter((f) => f.isCustom);
  if (families.length === 0) {
    throw new Error(
      "No custom colors found in the selected file. Please add custom colors in the Theme Builder first.",
    );
  }
  return { format: theme.format, families };
}

export async function handleAnalyze(data: unknown): Promise<AnalyzeResult> {
  const theme = parseCustomFamilies(data);
  return {
    format: theme.format,
    families: theme.families.map((f) => ({
      name: f.name,
      isCustom: f.isCustom,
    })),
    foundation: await findFoundation(),
  };
}

/** Selected families, existing foundation and prefixes, shared by plan and import. */
export async function resolveImportContext(msg: ImportMessage) {
  const theme = parseCustomFamilies(msg.data);
  const families = theme.families.filter((f) => msg.families.includes(f.name));
  if (families.length === 0) {
    throw new Error("Please select at least one color family.");
  }

  const foundation = msg.deleteMissing ? undefined : await findFoundation();
  // Existing collections are reused, so their prefix wins.
  const themePrefix =
    foundation?.themePrefix || msg.themePrefix.trim() || "custom";
  const prefixes: Prefixes = {
    themePrefix,
    variablePrefix: msg.variablePrefix.trim() || themePrefix,
  };
  return { theme, families, foundation, prefixes };
}

export async function handleImport(msg: ImportMessage): Promise<ImportResult> {
  log.section("Starting Import");

  const { theme, families, foundation, prefixes } =
    await resolveImportContext(msg);
  const { themePrefix } = prefixes;
  const previousFamilies = (foundation?.families ?? []).map((n) =>
    n.toLowerCase(),
  );

  log.info(`Format: ${theme.format}`, "handleImport");
  log.info(
    `Color families: ${families.map((f) => f.name).join(", ")}`,
    "handleImport",
  );
  log.info(`Theme prefix: ${prefixes.themePrefix}`, "handleImport");
  log.info(`Variable prefix: ${prefixes.variablePrefix}`, "handleImport");
  log.info(`Delete existing: ${msg.deleteMissing}`, "handleImport");

  if (msg.deleteMissing) {
    await deleteCollections();
  }

  // Rename variables created by earlier plugin versions to the new grouped
  // naming first, so they are reused (values updated) instead of duplicated.
  const migrated = msg.deleteMissing
    ? 0
    : await migrateLegacyVariableNames(families, prefixes);

  const namesOf = createNamesOf(
    msg.deleteMissing ? new Map() : await resolveExistingFamilies(),
    prefixes,
  );

  const { baseCol, displayCol, colorCol } =
    await getOrCreateCollections(themePrefix);
  const baseModeId = baseCol.modes[0].modeId;
  const { lightModeId, darkModeId } = setupDisplayModes(displayCol, baseCol);
  const { dbAdaptiveModeId, colorFamilyModeIds } = setupColorModes(
    colorCol,
    families.map((f) => namesOf(f).mode),
    prefixes.variablePrefix,
  );

  const counter: Counter = { created: 0, updated: 0 };
  const warnings = families.flatMap((f) => f.warnings);

  const baseMap = await createBaseVariables(
    families,
    baseCol,
    baseModeId,
    namesOf,
    counter,
  );
  const { displayVarMap, remapped } = await createDisplayModeVariables(
    families,
    displayCol,
    lightModeId,
    darkModeId,
    baseMap,
    namesOf,
    counter,
  );
  await createAdaptiveColorVariables(
    families,
    colorCol,
    dbAdaptiveModeId,
    colorFamilyModeIds,
    displayVarMap,
    themePrefix,
    namesOf,
    counter,
    warnings,
  );

  log.section("Import Complete");
  log.success(
    `${counter.created} created, ${counter.updated} updated, ${migrated} migrated`,
    "handleImport",
  );

  const names = families.map((f) => f.name);
  return {
    created: counter.created,
    updated: counter.updated,
    migrated,
    remapped,
    addedFamilies: names.filter(
      (n) => !previousFamilies.includes(n.toLowerCase()),
    ),
    updatedFamilies: names.filter((n) =>
      previousFamilies.includes(n.toLowerCase()),
    ),
    collections: [baseCol.name, displayCol.name, colorCol.name],
    warnings: Array.from(new Set(warnings)),
  };
}
