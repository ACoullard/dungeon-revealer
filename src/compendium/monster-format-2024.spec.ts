import { describe, expect, it } from "vitest";
import {
  formatChallenge2024,
  formatGear,
  formatImmunities2024,
  formatInitiative,
  formatSenses2024,
  formatSpeed2024,
  formatSubtitle2024,
  getAbilityRows,
  getLegendaryHeader2024,
} from "./monster-format-2024";
import { getSpellcastingLines, type Monster } from "./monster-format";

const dragon: Monster = {
  name: "Adult Red Dragon",
  source: "XMM",
  size: ["H"],
  type: { type: "dragon", tags: ["chromatic"] },
  alignment: ["C", "E"],
  str: 27,
  dex: 10,
  con: 25,
  save: { dex: "+6" },
  initiative: { proficiency: 2 },
  cr: { cr: "17", xpLair: 20000 },
  speed: { walk: 40, climb: 40, fly: 80 },
  senses: ["blindsight 60 ft.", "darkvision 120 ft."],
  passive: 23,
  immune: ["fire"],
  conditionImmune: ["frightened", "poisoned"],
  legendaryActionsLair: 4,
};

describe("2024 stat block formatting", () => {
  it("title-cases the subtitle and speeds", () => {
    expect(formatSubtitle2024(dragon)).toBe(
      "Huge Dragon (Chromatic), Chaotic Evil",
    );
    expect(formatSpeed2024(dragon.speed)).toBe(
      "40 ft., Climb 40 ft., Fly 80 ft.",
    );
  });

  it("computes initiative from Dexterity and proficiency", () => {
    expect(formatInitiative(dragon)).toBe("+12 (22)");
    expect(formatInitiative({ ...dragon, initiative: undefined })).toBe(
      "+0 (10)",
    );
    expect(
      formatInitiative({
        ...dragon,
        initiative: { initiative: 3, advantageMode: "adv" },
      }),
    ).toBe("+3 (18)");
  });

  it("puts saving throws next to the modifiers", () => {
    expect(getAbilityRows(dragon).slice(0, 4)).toEqual([
      { ability: "str", score: 27, modifier: "+8", save: "+8" },
      { ability: "dex", score: 10, modifier: "+0", save: "+6" },
      { ability: "con", score: 25, modifier: "+7", save: "+7" },
      { ability: "int", score: null, modifier: null, save: null },
    ]);
  });

  it("formats the property lines", () => {
    expect(formatImmunities2024(dragon)).toBe("Fire; Frightened, Poisoned");
    expect(formatSenses2024(dragon)).toBe(
      "Blindsight 60 ft., Darkvision 120 ft.; Passive Perception 23",
    );
    expect(formatChallenge2024(dragon)).toBe(
      "17 (XP 18,000, or 20,000 in lair; PB +6)",
    );
    expect(
      formatGear(["chain mail|xphb", { item: "javelin|xphb", quantity: 6 }]),
    ).toBe(
      "{@item chain mail|xphb|Chain Mail}, {@item javelin|xphb|Javelin} (6)",
    );
  });

  it("uses the 2024 legendary action header", () => {
    expect(getLegendaryHeader2024(dragon)).toEqual([
      "{@i Legendary Action Uses: 3 (4 in Lair).} Immediately after another creature's turn, the dragon can expend a use to take one of the following actions. The dragon regains all expended uses at the start of each of its turns.",
    ]);
  });

  it("title-cases spellcasting labels without touching tags", () => {
    expect(
      getSpellcastingLines(
        {
          will: ["{@spell Light|XPHB}"],
          daily: { "2e": ["{@spell Fly|XPHB}"] },
          recharge: { "5": ["{@spell Blur|XPHB}"] },
        },
        true,
      ),
    ).toEqual([
      "At Will: {@spell Light|XPHB}",
      "2/Day Each: {@spell Fly|XPHB}",
      "{@recharge 5}: {@spell Blur|XPHB}",
    ]);
  });
});
