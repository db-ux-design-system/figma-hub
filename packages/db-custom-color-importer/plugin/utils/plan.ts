import { ImportMessage, ImportPlan, ParsedFamily, PlanGroup } from "../types";
import {
  BASE_COLLECTION_NAME,
  DISPLAY_MODE_COLLECTION_NAME,
  MODE_NAMES,
} from "../config";
import { resolveExistingFamilies } from "./collections";
import { displayVariableName } from "./naming";
import {
  aliasWithOpacity,
  createNamesOf,
  isUnchanged,
  resolveImportContext,
} from "./variables";

/** Value of a Mode variable in one mode: base color key and optional opacity (percent). */
export interface ModeValue {
  key: string;
  opacity?: number;
}

/** Light/dark value of a Mode variable before and after the import. */
export interface SemanticPlan {
  semantic: string;
  before: { light?: ModeValue; dark?: ModeValue };
  after: { light: ModeValue; dark: ModeValue };
  changed: boolean;
}

/** Planned changes of one existing family. */
export interface FamilyPlan {
  family: string;
  semantics: SemanticPlan[];
  createdBase: string[];
  unusedBase: string[];
}

const MAX_EXAMPLES = 3;

const isAlias = (value: unknown): value is VariableAlias =>
  !!value &&
  typeof value === "object" &&
  (value as VariableAlias).type === "VARIABLE_ALIAS";

/** Alias target of a value, also for composed colors (alias + opacity). */
function aliasOf(value: unknown) {
  if (isAlias(value)) return { id: value.id, opacity: undefined };
  if (value && typeof value === "object" && "color" in value) {
    const { color, opacity } = value as { color: unknown; opacity: unknown };
    if (isAlias(color)) {
      return {
        id: color.id,
        opacity: typeof opacity === "number" ? opacity : undefined,
      };
    }
  }
  return undefined;
}

/**
 * Computes what an import would change in custom colors that already exist in
 * the file, without writing anything. Uses the same parsing, naming and
 * comparison as handleImport. Returns undefined if nothing structural differs
 * (first import, same export again, new families only, or "Delete existing").
 */
export async function planImport(
  msg: ImportMessage,
): Promise<ImportPlan | undefined> {
  if (msg.deleteMissing) return undefined;
  const { families, foundation, prefixes } = await resolveImportContext(msg);
  if (!foundation) return undefined;

  const existing = await resolveExistingFamilies();
  const namesOf = createNamesOf(existing, prefixes);

  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const baseCol = collections.find((c) =>
    c.name.endsWith(`-${BASE_COLLECTION_NAME}`),
  );
  const displayCol = collections.find((c) =>
    c.name.endsWith(`-${DISPLAY_MODE_COLLECTION_NAME}`),
  );
  if (!baseCol || !displayCol) return undefined;

  const all = await figma.variables.getLocalVariablesAsync("COLOR");
  const byId = new Map(all.map((v) => [v.id, v]));
  const inCollection = (col: VariableCollection) =>
    new Map(
      all
        .filter((v) => v.variableCollectionId === col.id)
        .map((v) => [v.name, v]),
    );
  const baseVars = inCollection(baseCol);
  const displayVars = inCollection(displayCol);
  // The import uses the first mode as light mode (see setupDisplayModes).
  const lightModeId = displayCol.modes[0].modeId;
  const darkModeId = displayCol.modes.find(
    (m) => m.name === MODE_NAMES.DARK,
  )?.modeId;

  const plans: FamilyPlan[] = [];
  for (const family of families) {
    // New families are only created, nothing existing changes.
    if (!existing.has(family.name.toLowerCase())) continue;
    plans.push(
      planFamily(family, namesOf(family), {
        baseVars,
        displayVars,
        byId,
        lightModeId,
        darkModeId,
      }),
    );
  }
  return summarizePlan(plans);
}

interface PlanContext {
  baseVars: Map<string, Variable>;
  displayVars: Map<string, Variable>;
  byId: Map<string, Variable>;
  lightModeId: string;
  darkModeId?: string;
}

function planFamily(
  family: ParsedFamily,
  names: { display: string; base: string },
  { baseVars, displayVars, byId, lightModeId, darkModeId }: PlanContext,
): FamilyPlan {
  const basePrefix = `${names.base}/`;
  // Base colors that do not exist yet get a placeholder ID, which never
  // equals an existing alias, like a newly created variable in the import.
  const targetId = (key: string) =>
    baseVars.get(basePrefix + key)?.id ?? `new:${key}`;
  const toModeValue = (value: unknown): ModeValue | undefined => {
    const target = aliasOf(value);
    if (!target) return undefined;
    const name = byId.get(target.id)?.name ?? target.id;
    const key = name.startsWith(basePrefix)
      ? name.slice(basePrefix.length)
      : name;
    return { key, opacity: target.opacity };
  };

  const semantics: SemanticPlan[] = [];
  const planned = new Set<string>();
  for (const [semantic, ref] of Object.entries(family.semantics)) {
    // Same condition as createDisplayModeVariables.
    if (!(ref.light in family.base) || !(ref.dark in family.base)) continue;
    const variable = displayVars.get(
      displayVariableName(names.display, semantic),
    );
    if (!variable) continue;
    planned.add(variable.name);
    const light = variable.valuesByMode[lightModeId];
    const dark = darkModeId ? variable.valuesByMode[darkModeId] : undefined;
    const changed =
      !isUnchanged(
        light,
        aliasWithOpacity(targetId(ref.light), ref.lightOpacity),
      ) ||
      !isUnchanged(dark, aliasWithOpacity(targetId(ref.dark), ref.darkOpacity));
    semantics.push({
      semantic,
      before: { light: toModeValue(light), dark: toModeValue(dark) },
      after: {
        light: { key: ref.light, opacity: ref.lightOpacity },
        dark: { key: ref.dark, opacity: ref.darkOpacity },
      },
      changed,
    });
  }

  const createdBase = Object.keys(family.base).filter(
    (key) => !baseVars.has(basePrefix + key),
  );

  // Base colors the file has but the export no longer maintains. They stay
  // unused if no Mode variable outside of this import references them.
  const referenced = new Set<string>();
  for (const [name, variable] of displayVars) {
    if (!name.startsWith(`${names.display}/`) || planned.has(name)) continue;
    for (const value of Object.values(variable.valuesByMode)) {
      const target = aliasOf(value);
      if (target) referenced.add(target.id);
    }
  }
  const unusedBase: string[] = [];
  for (const [name, variable] of baseVars) {
    if (!name.startsWith(basePrefix)) continue;
    const key = name.slice(basePrefix.length);
    if (key.includes("/") || key in family.base) continue;
    if (!referenced.has(variable.id)) unusedBase.push(key);
  }

  return { family: family.name, semantics, createdBase, unusedBase };
}

const sameValue = (a?: ModeValue, b?: ModeValue) =>
  !!a && !!b && a.key === b.key && a.opacity === b.opacity;

const formatValue = (v?: ModeValue) =>
  !v ? "none" : v.opacity === undefined ? v.key : `${v.key} @ ${v.opacity}%`;

/** "9 → vibrant-default" or "light 13 → 11, dark 2 → 3". */
function describeChange({ before, after }: SemanticPlan) {
  if (
    sameValue(before.light, before.dark) &&
    sameValue(after.light, after.dark)
  ) {
    return `${formatValue(before.light)} → ${formatValue(after.light)}`;
  }
  const parts: string[] = [];
  if (!sameValue(before.light, after.light)) {
    parts.push(
      `light ${formatValue(before.light)} → ${formatValue(after.light)}`,
    );
  }
  if (!sameValue(before.dark, after.dark)) {
    parts.push(`dark ${formatValue(before.dark)} → ${formatValue(after.dark)}`);
  }
  return parts.join(", ");
}

/** Kind of a change, used to group the warning. */
function kindOf(plan: SemanticPlan, bySemantic: Map<string, SemanticPlan>) {
  const { semantic, before, after } = plan;
  if (after.light.opacity !== undefined || after.dark.opacity !== undefined) {
    return "transparent";
  }
  if ([after.light, after.dark].some((v) => /^(on-)?vibrant-/.test(v.key))) {
    return "vibrant";
  }
  const hovered = semantic.endsWith("/pressed")
    ? bySemantic.get(semantic.replace(/\/pressed$/, "/hovered"))
    : undefined;
  if (
    hovered &&
    sameValue(after.light, hovered.after.light) &&
    sameValue(after.dark, hovered.after.dark) &&
    !(
      sameValue(before.light, hovered.before.light) &&
      sameValue(before.dark, hovered.before.dark)
    )
  ) {
    return "pressed";
  }
  const segments = semantic.split("/");
  return `step:${segments.slice(0, segments.length > 2 ? 2 : 1).join("/")}`;
}

function titleOf(kind: string) {
  if (kind === "pressed") return "Pressed states use the hovered value";
  if (kind === "transparent") return "Transparent colors: new opacity values";
  if (kind === "vibrant") return "Vibrant colors use new vibrant base colors";
  return `New palette steps for ${kind.slice("step:".length)}`;
}

/** Fixed order of the groups, palette steps in the order they appear. */
const rank = (kind: string) =>
  kind === "pressed"
    ? 0
    : kind.startsWith("step:")
      ? 1
      : kind === "transparent"
        ? 2
        : 3;

function group(title: string, items: string[]): PlanGroup {
  return {
    title,
    count: items.length,
    examples: items.slice(0, MAX_EXAMPLES),
  };
}

/**
 * Groups the planned changes by kind, with counts and a few examples, so the
 * warning stays short. Returns undefined if nothing structural changes.
 * Unused base colors alone do not trigger the warning, they stay unused after
 * a confirmed import as well.
 */
export function summarizePlan(plans: FamilyPlan[]): ImportPlan | undefined {
  const label = (family: string, text: string) =>
    plans.length > 1 ? `${family}: ${text}` : text;

  const kinds = new Map<string, string[]>();
  let remapped = 0;
  for (const plan of plans) {
    const bySemantic = new Map(plan.semantics.map((s) => [s.semantic, s]));
    for (const s of plan.semantics) {
      if (!s.changed) continue;
      remapped++;
      const kind = kindOf(s, bySemantic);
      const example =
        kind === "transparent"
          ? `${s.semantic}: ${formatValue(s.after.light)} (light), ${formatValue(s.after.dark)} (dark)`
          : `${s.semantic}: ${describeChange(s)}`;
      kinds.set(kind, [
        ...(kinds.get(kind) ?? []),
        label(plan.family, example),
      ]);
    }
  }

  const created = plans.flatMap((p) =>
    p.createdBase.map((key) => label(p.family, key)),
  );
  if (remapped === 0 && created.length === 0) return undefined;

  const unused = plans.flatMap((p) =>
    p.unusedBase.map((key) => label(p.family, key)),
  );
  const changes = Array.from(kinds.entries())
    .map(([kind, items], index) => ({ kind, items, index }))
    .sort((a, b) => rank(a.kind) - rank(b.kind) || a.index - b.index)
    .map(({ kind, items }) => group(titleOf(kind), items));
  const baseColors = [
    group("New base colors", created),
    group("Base colors from the earlier import that stay unused", unused),
  ].filter((g) => g.count > 0);

  return { remapped, changes, baseColors };
}
