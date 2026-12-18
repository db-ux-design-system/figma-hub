export type VariableScope =
  | "ALL_SCOPES"
  | "ALL_FILLS"
  | "FRAME_FILL"
  | "SHAPE_FILL"
  | "TEXT_FILL"
  | "STROKE_COLOR"
  | "EFFECT_COLOR";

export interface Mapping {
  name: string;
  light: string | number;
  dark: string | number;
  key: string;
}

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Light/dark reference of a semantic token to a base color key. */
export interface SemanticRef {
  light: string;
  dark: string;
  /** Opacity in percent (0–100) on top of the light base color (transparent tokens). */
  lightOpacity?: number;
  /** Opacity in percent (0–100) on top of the dark base color (transparent tokens). */
  darkOpacity?: number;
}

/**
 * Color alias with an opacity override ("composed color" in Figma), as the
 * transparent variables of the DB UX Core Foundation use it. The opacity is in
 * percent. Not yet part of @figma/plugin-typings 1.124.0.
 */
export interface ComposedColor {
  color: VariableAlias;
  opacity: number;
}

/** Normalized color family, independent of the Theme Builder export format. */
export interface ParsedFamily {
  name: string;
  /** Family has its own semantic tokens (= custom color from the Theme Builder). */
  isCustom: boolean;
  /** Base color key (e.g. "0", "origin-light-default", "transparent-semi-dark-hovered") -> value. */
  base: Record<string, Rgba>;
  /** Semantic name (e.g. "bg/basic/level-1/default") -> base color keys. */
  semantics: Record<string, SemanticRef>;
  warnings: string[];
}

export type ExportFormat = "theme-tokens" | "legacy-custom-colors";

export interface ParsedTheme {
  format: ExportFormat;
  families: ParsedFamily[];
}

/** Existing custom foundation (<prefix>-Theme / -Mode / -Colors) in the file. */
export interface FoundationInfo {
  /** Prefix of the collections and of `<prefix>-colors/…` / `<prefix>-adaptive/…`. */
  themePrefix: string;
  collections: string[];
  /** Mode names of the Colors collection (= family names), without db-adaptive. */
  families: string[];
}

export interface AnalyzeMessage {
  type: "analyze";
  data: unknown;
  fileName?: string;
}

export interface AnalyzeResult {
  format: ExportFormat;
  families: { name: string; isCustom: boolean }[];
  foundation?: FoundationInfo;
}

export interface ImportMessage {
  type: "import";
  data: unknown;
  /** Names of the families to import. */
  families: string[];
  /** Prefix for collections and the top-level variable groups. */
  themePrefix: string;
  /** Prefix that is split off family names as own group. */
  variablePrefix: string;
  deleteMissing: boolean;
  /** The user confirmed the warning of the import plan. */
  confirmed?: boolean;
}

/** One kind of change of the import plan, with a few examples. */
export interface PlanGroup {
  title: string;
  count: number;
  examples: string[];
}

/**
 * Structural changes an import would make to custom colors that already exist
 * in the file. Shown as a warning before anything is written.
 */
export interface ImportPlan {
  /** Number of existing Mode variables that would be re-pointed. */
  remapped: number;
  /** Re-pointed Mode variables, grouped by kind of change. */
  changes: PlanGroup[];
  /** Base colors that would be created or stay unused. */
  baseColors: PlanGroup[];
}

export interface ImportResult {
  created: number;
  updated: number;
  migrated: number;
  /** Existing Mode variables that now point to another base color or opacity. */
  remapped: string[];
  addedFamilies: string[];
  updatedFamilies: string[];
  collections: string[];
  warnings: string[];
}
