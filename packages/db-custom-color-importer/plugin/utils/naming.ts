/**
 * Variable naming of a custom foundation.
 *
 * - Theme prefix: collections (`<theme>-Theme`, `-Mode`, `-Colors`) and the
 *   top-level groups `<theme>-colors/…` and `<theme>-adaptive/…`.
 * - Variable prefix: families starting with `<variable>-` are grouped,
 *   e.g. prefix "dibe", family "dibe-br-color-01" -> "dibe/br-color-01".
 *   Families without that prefix keep their name, e.g. "lilac" -> "lilac".
 * - Mode names in the Colors collection always use the original family name.
 */
export function createVariableGroupPath(
  family: string,
  variablePrefix: string,
): string {
  const prefixWithDash = variablePrefix.toLowerCase() + "-";
  if (family.toLowerCase().startsWith(prefixWithDash)) {
    const rest = family.slice(prefixWithDash.length);
    return `${variablePrefix}/${rest}`;
  }
  return family;
}

export function baseVariableName(
  themePrefix: string,
  groupPath: string,
  key: string,
) {
  return `${themePrefix}-colors/${groupPath}/${key}`;
}

export function displayVariableName(groupPath: string, semantic: string) {
  return `${groupPath}/${semantic}`;
}

export function adaptiveVariableName(themePrefix: string, semantic: string) {
  return `${themePrefix}-adaptive/${semantic}`;
}

/** Lower-case alphanumeric prefix, e.g. "S-Bahn" -> "sbahn". */
export function sanitizePrefix(value: string) {
  return value.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}
