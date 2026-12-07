import { describe, expect, it } from "vitest";
import {
  formatArmorClass,
  formatChallenge,
  formatSpeed,
  formatSubtitle,
  getLegendaryHeader,
  getProficiencyBonus,
  getShortName,
  getSpellcastingLines,
  type Monster,
} from "./monster-format";

const monster = (props: Partial<Monster>): Monster => ({
  name: "Test Brute",
  source: "HB",
  ...props,
});

describe("monster formatting", () => {
  it("formats the subtitle", () => {
    expect(
      formatSubtitle(
        monster({
          size: ["S"],
          type: { type: "humanoid", tags: ["goblinoid"] },
          alignment: ["N", "E"],
        }),
      ),
    ).toBe("Small humanoid (goblinoid), neutral evil");
  });

  it("formats armor class with alternatives", () => {
    expect(
      formatArmorClass([
        12,
        { ac: 15, condition: "with {@spell mage armor}", braces: true },
      ]),
    ).toBe("12 (15 with {@spell mage armor})");
    expect(formatArmorClass([{ ac: 17, from: ["natural armor"] }])).toBe(
      "17 (natural armor)",
    );
    expect(
      formatArmorClass([{ ac: 17, from: ["natural armor"] }], {
        showArmor: false,
      }),
    ).toBe("17");
  });

  it("formats speeds", () => {
    expect(
      formatSpeed({ walk: 30, fly: { number: 60, condition: "(hover)" } }),
    ).toBe("30 ft., fly 60 ft. (hover)");
    expect(formatSpeed({ walk: 10, fly: 40, canHover: true })).toBe(
      "10 ft., fly 40 ft. (hover)",
    );
  });

  it("formats challenge and proficiency bonus", () => {
    expect(formatChallenge(monster({ cr: "1/4" }))).toBe("1/4 (50 XP)");
    expect(formatChallenge(monster({ cr: { cr: "10", lair: "11" } }))).toBe(
      "10 (5,900 XP, or 7,200 XP when encountered in its lair)",
    );
    expect(getProficiencyBonus(monster({ cr: "1/2" }))).toBe(2);
    expect(getProficiencyBonus(monster({ cr: "17" }))).toBe(6);
    expect(getProficiencyBonus(monster({}))).toBe(null);
  });

  it("names the creature in text", () => {
    expect(getShortName(monster({}), true)).toBe("The test brute");
    expect(getShortName(monster({ name: "Adult Red Dragon" }), false)).toBe(
      "the dragon",
    );
    expect(
      getShortName(
        monster({ name: "Brakk the Bold", isNamedCreature: true }),
        true,
      ),
    ).toBe("Brakk");
    expect(getLegendaryHeader(monster({ legendaryActions: 1 }))[0]).toMatch(
      /^The test brute can take 1 legendary action, /,
    );
  });

  it("lists spells by frequency and level", () => {
    expect(
      getSpellcastingLines({
        will: ["{@spell light}"],
        daily: { "1e": ["{@spell fly}"], "3": ["{@spell shield}"] },
        spells: {
          "0": { spells: ["{@spell mage hand}"] },
          "1": { slots: 1, spells: ["{@spell sleep}"] },
        },
        hidden: ["will"],
      }),
    ).toEqual([
      "3/day: {@spell shield}",
      "1/day each: {@spell fly}",
      "Cantrips (at will): {@spell mage hand}",
      "1st level (1 slot): {@spell sleep}",
    ]);
  });
});
