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
}

export interface ImportResult {
  created: number;
  updated: number;
  migrated: number;
  addedFamilies: string[];
  updatedFamilies: string[];
  collections: string[];
  warnings: string[];
}
