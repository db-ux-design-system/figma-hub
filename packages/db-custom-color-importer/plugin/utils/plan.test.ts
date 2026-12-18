import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createFigmaMock } from "../tests/figma-mock";
import { ImportMessage } from "../types";
import { log, LogLevel } from "./logger";
import { FamilyPlan, planImport, SemanticPlan, summarizePlan } from "./plan";
import { handleImport } from "./variables";

const step = (key: string, opacity?: number) => ({ key, opacity });
const semantic = (
  name: string,
  before: [string, string],
  after: [string, string],
  changed = true,
): SemanticPlan => ({
  semantic: name,
  before: { light: step(before[0]), dark: step(before[1]) },
  after: { light: step(after[0]), dark: step(after[1]) },
  changed,
});

describe("summarizePlan", () => {
  it("returns undefined if nothing is re-pointed or created", () => {
    const plan: FamilyPlan = {
      family: "test1",
      semantics: [
        semantic("bg/basic/level-1/default", ["11", "3"], ["11", "3"], false),
      ],
      createdBase: [],
      // Unused base colors alone do not trigger the warning.
      unusedBase: ["transparent-semi-light-hovered"],
    };
    expect(summarizePlan([plan])).toBeUndefined();
  });

  it("groups the changes by kind with counts and examples", () => {
    const transparent: SemanticPlan = {
      semantic: "bg/basic/transparent-semi/hovered",
      before: {
        light: step("transparent-semi-light-hovered"),
        dark: step("transparent-semi-dark-hovered"),
      },
      after: { light: step("6", 16), dark: step("9", 24) },
      changed: true,
    };
    const plan: FamilyPlan = {
      family: "test1",
      semantics: [
        semantic("bg/basic/level-1/default", ["11", "3"], ["11", "3"], false),
        semantic("bg/basic/level-1/hovered", ["12", "2"], ["11", "3"]),
        semantic("bg/basic/level-1/pressed", ["13", "1"], ["11", "3"]),
        semantic("bg/inverted/contrast-max/default", ["1", "12"], ["3", "10"]),
        transparent,
        semantic(
          "bg/vibrant/default",
          ["9", "9"],
          ["vibrant-default", "vibrant-default"],
        ),
        semantic(
          "on-bg/vibrant/default",
          ["1", "1"],
          ["on-vibrant-default", "on-vibrant-default"],
        ),
        semantic("on-bg/basic/emphasis-50/default", ["12", "3"], ["9", "5"]),
      ],
      createdBase: ["vibrant-default", "vibrant-hovered", "on-vibrant-default"],
      unusedBase: [
        "transparent-semi-light-hovered",
        "transparent-semi-dark-hovered",
      ],
    };

    const result = summarizePlan([plan])!;
    expect(result.remapped).toBe(7);
    expect(result.changes).toEqual([
      {
        title: "Pressed states use the hovered value",
        count: 1,
        examples: ["bg/basic/level-1/pressed: light 13 → 11, dark 1 → 3"],
      },
      {
        title: "New palette steps for bg/basic",
        count: 1,
        examples: ["bg/basic/level-1/hovered: light 12 → 11, dark 2 → 3"],
      },
      {
        title: "New palette steps for bg/inverted",
        count: 1,
        examples: [
          "bg/inverted/contrast-max/default: light 1 → 3, dark 12 → 10",
        ],
      },
      {
        title: "New palette steps for on-bg/basic",
        count: 1,
        examples: ["on-bg/basic/emphasis-50/default: light 12 → 9, dark 3 → 5"],
      },
      {
        title: "Transparent colors: new opacity values",
        count: 1,
        examples: [
          "bg/basic/transparent-semi/hovered: 6 @ 16% (light), 9 @ 24% (dark)",
        ],
      },
      {
        title: "Vibrant colors use new vibrant base colors",
        count: 2,
        examples: [
          "bg/vibrant/default: 9 → vibrant-default",
          "on-bg/vibrant/default: 1 → on-vibrant-default",
        ],
      },
    ]);
    expect(result.baseColors).toEqual([
      {
        title: "New base colors",
        count: 3,
        examples: ["vibrant-default", "vibrant-hovered", "on-vibrant-default"],
      },
      {
        title: "Base colors from the earlier import that stay unused",
        count: 2,
        examples: [
          "transparent-semi-light-hovered",
          "transparent-semi-dark-hovered",
        ],
      },
    ]);
  });

  it("limits the examples and names the family if there are several", () => {
    const changes = ["level-1", "level-2", "level-3", "transparent-full"].map(
      (level) =>
        semantic(`bg/basic/${level}/default`, ["12", "2"], ["11", "3"]),
    );
    const plans: FamilyPlan[] = ["a", "b"].map((family) => ({
      family,
      semantics: changes,
      createdBase: [],
      unusedBase: [],
    }));
    const [group] = summarizePlan(plans)!.changes;
    expect(group.count).toBe(8);
    expect(group.examples).toHaveLength(3);
    expect(group.examples[0]).toBe(
      "a: bg/basic/level-1/default: light 12 → 11, dark 2 → 3",
    );
  });
});

describe("planImport", () => {
  const data = JSON.parse(
    readFileSync(
      resolve(__dirname, "../../RITheme-figma-custom-colors.json"),
      "utf8",
    ),
  );
  const family = Object.keys(data.colors)[0];
  const msg: ImportMessage = {
    type: "import",
    data,
    families: [family],
    themePrefix: "ri",
    variablePrefix: "",
    deleteMissing: false,
  };
  let mock: ReturnType<typeof createFigmaMock>;
  const snapshot = () =>
    JSON.stringify(
      [...mock.variables.values()].map((v) => [v.name, v.valuesByMode]),
    );

  beforeEach(() => {
    log.setLevel(LogLevel.ERROR);
    mock = createFigmaMock();
    (globalThis as unknown as { figma: unknown }).figma = mock.figma;
  });

  it("shows no warning for the first import into an empty file", async () => {
    expect(await planImport(msg)).toBeUndefined();
    expect(mock.stats.writes).toBe(0);
  });

  it("shows no warning when the same export is imported again", async () => {
    await handleImport(msg);
    expect(await planImport(msg)).toBeUndefined();
  });

  it("shows no warning with 'Delete existing color variables'", async () => {
    await handleImport(msg);
    const variable = [...mock.variables.values()].find((v) =>
      v.name.endsWith("/bg/basic/level-1/pressed"),
    );
    variable.valuesByMode = {};
    expect(await planImport({ ...msg, deleteMissing: true })).toBeUndefined();
  });

  it("lists re-pointed Mode variables without writing anything", async () => {
    await handleImport(msg);
    const vars = [...mock.variables.values()];
    const pressed = vars.find((v) =>
      v.name.endsWith("/bg/basic/level-1/pressed"),
    );
    const step0 = vars.find((v) => v.name.endsWith(`-colors/${family}/0`));
    const [lightModeId] = Object.keys(pressed.valuesByMode);
    pressed.valuesByMode[lightModeId] = {
      type: "VARIABLE_ALIAS",
      id: step0.id,
    };

    const before = snapshot();
    const writes = mock.stats.writes;
    const plan = await planImport(msg);
    expect(snapshot()).toBe(before);
    expect(mock.stats.writes).toBe(writes);

    expect(plan?.remapped).toBe(1);
    expect(plan?.changes).toHaveLength(1);
    expect(plan?.changes[0].examples[0]).toMatch(
      /^bg\/basic\/level-1\/pressed: light 0 → /,
    );
    expect(plan?.baseColors).toEqual([]);

    // After the confirmed import, the file matches the export again.
    const result = await handleImport({ ...msg, confirmed: true });
    expect(result.remapped).toEqual([`${family}/bg/basic/level-1/pressed`]);
    expect(await planImport(msg)).toBeUndefined();
  });
});
