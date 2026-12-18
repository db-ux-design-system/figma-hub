/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Minimal in-memory mock of the Figma variables API, enough for the import and
 * the import plan. `writes` counts every write call.
 */
export function createFigmaMock() {
  let nextId = 0;
  const collections: any[] = [];
  const variables = new Map<string, any>();
  const stats = { writes: 0 };

  const variablesApi = {
    async getLocalVariableCollectionsAsync() {
      return collections;
    },
    async getLocalVariablesAsync(type?: string) {
      return [...variables.values()].filter(
        (v) => !type || v.resolvedType === type,
      );
    },
    async getVariableByIdAsync(id: string) {
      return variables.get(id) ?? null;
    },
    createVariableCollection(name: string) {
      stats.writes++;
      const col: any = {
        id: `col${nextId++}`,
        name,
        modes: [{ modeId: `m${nextId++}`, name: "Mode 1" }],
        get variableIds() {
          return [...variables.values()]
            .filter((v) => v.variableCollectionId === col.id)
            .map((v) => v.id);
        },
        renameMode(modeId: string, n: string) {
          stats.writes++;
          col.modes.find((m: any) => m.modeId === modeId).name = n;
        },
        addMode(n: string) {
          stats.writes++;
          const modeId = `m${nextId++}`;
          col.modes.push({ modeId, name: n });
          return modeId;
        },
        removeMode(modeId: string) {
          stats.writes++;
          col.modes = col.modes.filter((m: any) => m.modeId !== modeId);
        },
      };
      collections.push(col);
      return col;
    },
    createVariable(name: string, col: any, resolvedType: string) {
      stats.writes++;
      const v: any = {
        id: `var${nextId++}`,
        name,
        variableCollectionId: col.id,
        resolvedType,
        valuesByMode: {} as Record<string, unknown>,
        scopes: [],
        hiddenFromPublishing: false,
        setValueForMode(modeId: string, value: unknown) {
          stats.writes++;
          v.valuesByMode[modeId] = structuredClone(value);
        },
      };
      variables.set(v.id, v);
      return v;
    },
    async importVariableByKeyAsync(key: string) {
      return { id: `lib:${key}` };
    },
  };

  return { figma: { variables: variablesApi }, collections, variables, stats };
}
