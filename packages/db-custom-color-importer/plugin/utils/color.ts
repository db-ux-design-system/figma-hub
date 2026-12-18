import { Rgba } from "../types";

/** Rounds alpha to whole percent (0.00, 0.01, … 1.00), as Figma shows it. */
function roundAlpha(alpha: number) {
  return Math.round(alpha * 100) / 100;
}

export function hexToRgba(hex: string): Rgba {
  // Use full precision for RGB to avoid rounding errors
  // Figma uses floating point values between 0 and 1
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const a =
    hex.length === 9 ? roundAlpha(parseInt(hex.slice(7, 9), 16) / 255) : 1;
  return { r, g, b, a };
}

/** Parses #rgb, #rgba, #rrggbb and #rrggbbaa. Returns undefined for anything else. */
export function parseColor(value: unknown): Rgba | undefined {
  if (typeof value !== "string") return undefined;
  const hex = value.trim().match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (!hex || ![3, 4, 6, 8].includes(hex.length)) return undefined;
  const full =
    hex.length <= 4
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  return hexToRgba(`#${full}`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function areColorsEqual(c1: any, c2: any) {
  if (!c1 || !c2) return false;
  if (c1.type === "VARIABLE_ALIAS" || c2.type === "VARIABLE_ALIAS")
    return false;
  // Figma stores channels as 32-bit floats, so values are compared with a tolerance.
  // It is small enough to still detect a difference of one alpha percent.
  const tolerance = 0.001;
  return (
    Math.abs(c1.r - c2.r) < tolerance &&
    Math.abs(c1.g - c2.g) < tolerance &&
    Math.abs(c1.b - c2.b) < tolerance &&
    Math.abs((c1.a ?? 1) - (c2.a ?? 1)) < tolerance
  );
}

/** True if `value` is an alias to `id` with an opacity override of `opacity` percent. */
export function isComposedAliasTo(value: unknown, id: string, opacity: number) {
  if (!value || typeof value !== "object" || !("color" in value)) return false;
  const composed = value as { color: unknown; opacity: unknown };
  return (
    isAliasTo(composed.color, id) &&
    typeof composed.opacity === "number" &&
    Math.abs(composed.opacity - opacity) < 0.01
  );
}

export function isAliasTo(value: unknown, id: string) {
  return (
    !!value &&
    typeof value === "object" &&
    (value as VariableAlias).type === "VARIABLE_ALIAS" &&
    (value as VariableAlias).id === id
  );
}
