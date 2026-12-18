import { MAPPINGS, isDbDefaultFamily } from "../config";
import {
  ExportFormat,
  ParsedFamily,
  ParsedTheme,
  Rgba,
  SemanticRef,
} from "../types";
import { parseColor, withAlpha } from "./color";

/**
 * Describes how one side (light or dark) of a semantic token is built.
 * `key` is the base color key the semantic token points to.
 * If `from` is set, the base color `key` is derived from base color `from` with `alpha`.
 * If `value` is set, the base color `key` is a literal color.
 */
interface SideSpec {
  key: string;
  from?: string;
  alpha?: number;
  value?: Rgba;
}

interface SemanticSpec {
  light: SideSpec;
  dark: SideSpec;
}

type TokenTree = { [key: string]: unknown };

const STATES = ["default", "hovered", "pressed"];
/** Path segments that are joined with the following segment, e.g. level/1 -> level-1. */
const JOINED_SEGMENTS = ["level", "transparent", "contrast", "emphasis"];
const BASE_KEY_ORDER = [
  "origin-light-default",
  "origin-light-hovered",
  "origin-light-pressed",
  "on-origin-light-default",
  "origin-dark-default",
  "origin-dark-hovered",
  "origin-dark-pressed",
  "on-origin-dark-default",
  "transparent-full-light-default",
  "transparent-full-light-hovered",
  "transparent-full-light-pressed",
  "transparent-full-dark-default",
  "transparent-full-dark-hovered",
  "transparent-full-dark-pressed",
  "transparent-semi-light-default",
  "transparent-semi-light-hovered",
  "transparent-semi-light-pressed",
  "transparent-semi-dark-default",
  "transparent-semi-dark-hovered",
  "transparent-semi-dark-pressed",
];

/**
 * Transparent colors are derived from scale colors. Used when neither the family
 * nor any other family of the export defines them (legacy behaviour of the Theme Builder).
 */
const TRANSPARENT_FALLBACK: Record<string, { step: string; alpha: number }> = {
  "transparent-full-light-default": { step: "6", alpha: 0 },
  "transparent-full-light-hovered": { step: "6", alpha: 0.24 },
  "transparent-full-light-pressed": { step: "6", alpha: 0.32 },
  "transparent-full-dark-default": { step: "9", alpha: 0 },
  "transparent-full-dark-hovered": { step: "9", alpha: 0.24 },
  "transparent-full-dark-pressed": { step: "9", alpha: 0.32 },
  "transparent-semi-light-default": { step: "6", alpha: 0.08 },
  "transparent-semi-light-hovered": { step: "6", alpha: 0.24 },
  "transparent-semi-light-pressed": { step: "6", alpha: 0.32 },
  "transparent-semi-dark-default": { step: "9", alpha: 0.16 },
  "transparent-semi-dark-hovered": { step: "9", alpha: 0.24 },
  "transparent-semi-dark-pressed": { step: "9", alpha: 0.32 },
};

function isObject(value: unknown): value is TokenTree {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isToken(value: unknown): value is { $value: unknown } {
  return isObject(value) && "$value" in value;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Splits a string at top-level commas (ignores commas inside parentheses). */
function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of value) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/** Converts a token path to a Figma semantic name, e.g. on/bg/basic/emphasis/50/default -> on-bg/basic/emphasis-50/default. */
export function toSemanticName(path: string[]): string {
  const segments: string[] = [];
  for (let i = 0; i < path.length; i++) {
    const segment = path[i];
    const next = path[i + 1];
    if (
      next !== undefined &&
      ((i === 0 && segment === "on") || JOINED_SEGMENTS.includes(segment))
    ) {
      segments.push(`${segment}-${next}`);
      i++;
    } else {
      segments.push(segment);
    }
  }
  return segments.join("/");
}

/** Base color key for a derived (transparent or literal) color, e.g. transparent-semi-light-default. */
function derivedKey(semanticName: string, side: "light" | "dark") {
  const segments = semanticName.split("/");
  const state = segments.pop() ?? "default";
  const group = segments[segments.length - 1] ?? "color";
  return `${group}-${side}-${state}`;
}

class ReferenceResolver {
  constructor(private root: TokenTree) {}

  /** Resolves DTCG references like "{colors.blue.origin.base}". */
  resolve(value: unknown, depth = 0): unknown {
    if (typeof value !== "string" || depth > 10) return value;
    const match = value.match(/^\{([^}]+)\}$/);
    if (!match) return value;
    let node: unknown = this.root;
    for (const part of match[1].split(".")) {
      node = isObject(node) ? node[part] : undefined;
    }
    return isToken(node) ? this.resolve(node.$value, depth + 1) : undefined;
  }
}

function sortBaseKeys(keys: string[]) {
  const rank = (key: string) => {
    if (/^\d+$/.test(key)) return Number(key);
    const index = BASE_KEY_ORDER.indexOf(key);
    return index >= 0 ? 1000 + index : 2000;
  };
  return [...keys].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function sortSemantics(names: string[]) {
  const order = MAPPINGS.map((m) => m.name);
  const rank = (name: string) => {
    const index = order.indexOf(name);
    return index >= 0 ? index : order.length;
  };
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function detectFormat(colors: TokenTree): ExportFormat {
  for (const family of Object.values(colors)) {
    if (isObject(family) && isObject(family.origin)) return "theme-tokens";
  }
  return "legacy-custom-colors";
}

/** Parses one side of a `light-dark()` expression into a side spec. */
function parseSide(
  expression: string,
  family: string,
  semanticName: string,
  side: "light" | "dark",
): SideSpec | undefined {
  const varPattern = new RegExp(
    `var\\(--[\\w-]*?${escapeRegExp(family)}-([\\w-]+)\\)`,
  );
  const trimmed = expression.trim();

  const mix = trimmed.match(
    /^color-mix\(\s*in\s+srgb\s*,\s*transparent\s+([\d.]+)%\s*,\s*(.+)\)$/,
  );
  if (mix) {
    const source = mix[2].match(varPattern);
    if (!source) return undefined;
    const alpha = Math.round((100 - parseFloat(mix[1])) * 100) / 10000;
    return { key: derivedKey(semanticName, side), from: source[1], alpha };
  }

  const variable = trimmed.match(new RegExp(`^${varPattern.source}$`));
  if (variable) return { key: variable[1] };

  const literal = parseColor(trimmed);
  if (literal) return { key: derivedKey(semanticName, side), value: literal };

  return undefined;
}

function parseSemanticSpecs(
  familyName: string,
  family: TokenTree,
  resolver: ReferenceResolver,
  warnings: string[],
): Record<string, SemanticSpec> {
  const specs: Record<string, SemanticSpec> = {};

  const walk = (node: unknown, path: string[]) => {
    if (isToken(node)) {
      const [first, second] = path;
      // Skip base colors, they are read separately.
      if (/^\d+$/.test(first)) return;
      if (first === "origin" && ["base", "light", "dark"].includes(second))
        return;
      if (
        first === "on" &&
        second === "origin" &&
        ["light", "dark"].includes(path[2])
      )
        return;

      const name = toSemanticName(path);
      // The Figma Foundation structure is fixed: tokens without a Foundation
      // variable are ignored.
      //
      // Vibrant (temporary decision, may change): the Theme Builder exports two
      // vibrant sets per family.
      // - "bg/vibrant/*", "on-bg/vibrant/*": palette steps (bg 9/12, on 1/4).
      //   Imported into the Foundation variables of the same name.
      // - "vibrant/*", "on-vibrant/default": hex values computed by the Theme
      //   Builder (on-color always #000000). No Foundation variable, ignored.
      // To use the computed values instead, map "vibrant/<state>" to
      // "bg/vibrant/<state>" and "on-vibrant/default" to "on-bg/vibrant/default"
      // here. "on-bg/vibrant/hovered" has no counterpart in that set.
      if (!FOUNDATION_SEMANTICS.has(name)) return;
      const value = resolver.resolve(node.$value);
      if (typeof value !== "string") return;
      const match = value.trim().match(/^light-dark\(([\s\S]*)\)$/);
      const parts = match ? splitTopLevel(match[1]) : [];
      const light =
        parts.length === 2
          ? parseSide(parts[0], familyName, name, "light")
          : undefined;
      const dark =
        parts.length === 2
          ? parseSide(parts[1], familyName, name, "dark")
          : undefined;
      if (light && dark) {
        specs[name] = { light, dark };
      } else {
        warnings.push(
          `${familyName}: could not read "${name}", default mapping is used.`,
        );
      }
      return;
    }
    if (isObject(node)) {
      for (const [key, child] of Object.entries(node)) {
        if (!key.startsWith("$")) walk(child, [...path, key]);
      }
    }
  };

  walk(family, []);

  // The Theme Builder has no pressed state, hovered is its only interaction
  // state. The Foundation still has pressed variables, so they get the
  // hovered mapping. Derived colors keep their own pressed base key.
  for (const name of FOUNDATION_SEMANTICS) {
    if (!name.endsWith("/pressed") || specs[name]) continue;
    const hovered = specs[name.replace(/\/pressed$/, "/hovered")];
    if (hovered) {
      specs[name] = {
        light: asPressed(hovered.light),
        dark: asPressed(hovered.dark),
      };
    }
  }
  return specs;
}

const FOUNDATION_SEMANTICS = new Set(MAPPINGS.map((m) => m.name));

function asPressed(side: SideSpec): SideSpec {
  return { ...side, key: side.key.replace(/-hovered$/, "-pressed") };
}

function fallbackSpecs(): Record<string, SemanticSpec> {
  const specs: Record<string, SemanticSpec> = {};
  const side = (key: string): SideSpec => {
    const transparent = TRANSPARENT_FALLBACK[key];
    return transparent
      ? { key, from: transparent.step, alpha: transparent.alpha }
      : { key };
  };
  for (const m of MAPPINGS) {
    specs[m.name] = {
      light: side(String(m.light)),
      dark: side(String(m.dark)),
    };
  }
  return specs;
}

function readBaseColors(
  family: TokenTree,
  resolver: ReferenceResolver,
  format: ExportFormat,
) {
  const base: Record<string, Rgba> = {};
  const add = (key: string, token: unknown) => {
    if (!isToken(token)) return;
    const color = parseColor(resolver.resolve(token.$value));
    if (color) base[key] = color;
  };

  if (format === "legacy-custom-colors") {
    for (const [key, token] of Object.entries(family)) add(key, token);
    return base;
  }

  for (const [key, token] of Object.entries(family)) {
    if (/^\d+$/.test(key)) add(key, token);
  }
  const origin = isObject(family.origin) ? family.origin : {};
  const onOrigin =
    isObject(family.on) && isObject(family.on.origin) ? family.on.origin : {};
  for (const side of ["light", "dark"]) {
    const originSide = isObject(origin[side]) ? origin[side] : {};
    const onOriginSide = isObject(onOrigin[side]) ? onOrigin[side] : {};
    for (const state of STATES) {
      add(`origin-${side}-${state}`, originSide[state]);
      add(`on-origin-${side}-${state}`, onOriginSide[state]);
    }
    // Theme Builder exports without pressed state: pressed = hovered.
    const hovered = base[`origin-${side}-hovered`];
    if (!base[`origin-${side}-pressed`] && hovered) {
      base[`origin-${side}-pressed`] = hovered;
    }
  }
  return base;
}

/**
 * Applies semantic specs to a family: derives transparent/literal base colors and
 * returns the light/dark base keys per semantic token.
 */
function applySpecs(
  familyName: string,
  base: Record<string, Rgba>,
  specs: Record<string, SemanticSpec>,
  warnings: string[],
) {
  const semantics: Record<string, SemanticRef> = {};
  const resolveSide = (spec: SideSpec) => {
    if (spec.value) {
      base[spec.key] = spec.value;
    } else if (spec.from !== undefined) {
      const source = base[spec.from];
      if (!source) return undefined;
      base[spec.key] = withAlpha(source, spec.alpha ?? 1);
    }
    return base[spec.key] ? spec.key : undefined;
  };

  for (const name of sortSemantics(Object.keys(specs))) {
    const light = resolveSide(specs[name].light);
    const dark = resolveSide(specs[name].dark);
    if (light && dark) {
      semantics[name] = { light, dark };
    } else {
      warnings.push(`${familyName}: missing base color for "${name}".`);
    }
  }
  return semantics;
}

/** Parses a Theme Builder export (theme.tokens.json or legacy *-figma-custom-colors.json). */
export function parseTheme(data: unknown): ParsedTheme {
  if (!isObject(data) || !isObject(data.colors)) {
    throw new Error(
      'The file does not contain a "colors" group. Please select the theme.tokens.json from the Theme Builder download.',
    );
  }
  const colors = data.colors;
  const format = detectFormat(colors);
  const resolver = new ReferenceResolver(data);

  // First pass: base colors + own semantic tokens.
  const raw = Object.entries(colors)
    .filter(([, family]) => isObject(family))
    .map(([name, family]) => {
      const tree = family as TokenTree;
      const familyWarnings: string[] = [];
      const base = readBaseColors(tree, resolver, format);
      const ownSpecs =
        format === "theme-tokens"
          ? parseSemanticSpecs(name, tree, resolver, familyWarnings)
          : {};
      return { name, base, ownSpecs, familyWarnings };
    })
    .filter(({ base }) => Object.keys(base).length > 0);

  // Template for families without (complete) semantic tokens: the semantic structure
  // of the first custom family from the export, completed by the built-in defaults.
  const template = { ...fallbackSpecs() };
  const reference = raw.find((f) => Object.keys(f.ownSpecs).length > 0);
  if (reference) Object.assign(template, reference.ownSpecs);

  const families: ParsedFamily[] = raw.map(
    ({ name, base, ownSpecs, familyWarnings }) => {
      // DB default families (incl. those with own semantic tokens like "lilac")
      // are never custom colors.
      const isCustom =
        !isDbDefaultFamily(name) &&
        (format === "legacy-custom-colors" || Object.keys(ownSpecs).length > 0);
      const specs = { ...template, ...ownSpecs };
      const semantics = applySpecs(name, base, specs, familyWarnings);
      const sortedBase: Record<string, Rgba> = {};
      for (const key of sortBaseKeys(Object.keys(base))) {
        sortedBase[key] = base[key];
      }
      return {
        name,
        isCustom,
        base: sortedBase,
        semantics,
        warnings: familyWarnings,
      };
    },
  );

  if (families.length === 0) {
    throw new Error("No color families found in the selected file.");
  }

  return { format, families };
}
