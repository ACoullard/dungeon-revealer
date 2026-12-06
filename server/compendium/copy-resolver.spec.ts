import { describe, expect, it } from "vitest";
import { createCopyResolver, splitByTags } from "./copy-resolver";
import { entityKey, type Entity } from "./creature";

const base: Entity = {
  name: "Base",
  source: "T",
  size: ["H"],
  cr: "4",
  str: 14,
  dex: 10,
  con: 10,
  int: 10,
  wis: 12,
  cha: 10,
  senses: ["darkvision 30 ft."],
  save: { dex: "+2" },
  trait: [{ name: "A", entries: ["a"] }],
  action: [
    { name: "Hit", entries: ["{@hit 5} to hit. {@dc 13} Constitution."] },
    { name: "Kick", entries: ["kick"] },
  ],
  spellcasting: [
    {
      name: "Spellcasting",
      will: ["{@spell light}"],
      daily: { "1e": ["{@spell fly}", "{@spell haste}"] },
      spells: { "1": { slots: 2, spells: ["{@spell shield}"] } },
    },
  ],
};

type Feature = { name: string; entries: string[] };

type Resolved = Entity & {
  trait?: Feature[];
  action?: Feature[];
  senses?: string[];
  size?: string[];
  save?: Record<string, string>;
  hp?: { formula: string };
  spellcasting?: Array<Record<string, unknown>>;
};

const resolve = (mod: Record<string, unknown>, extra: Partial<Entity> = {}) => {
  const warnings: string[] = [];
  const copy: Entity = {
    name: "Copy",
    source: "T",
    _copy: { name: "Base", source: "T", _mod: mod },
    ...extra,
  };
  const resolver = createCopyResolver({
    entities: new Map([
      [entityKey("Base", "T"), base],
      [entityKey("Copy", "T"), copy],
    ]),
    templates: new Map(),
    warn: (message) => warnings.push(message),
  });
  return { result: resolver.resolve(copy) as Resolved, warnings };
};

describe("createCopyResolver", () => {
  it("inherits the base and keeps own properties", () => {
    const { result } = resolve({}, { cr: "5", str: null } as Partial<Entity>);
    expect(result.name).toBe("Copy");
    expect(result.cr).toBe("5");
    expect(result.dex).toBe(10);
    expect("str" in result).toBe(false);
    expect(result._copy).toBeUndefined();
  });

  it("edits arrays", () => {
    const { result } = resolve({
      trait: [
        { mode: "prependArr", items: { name: "First", entries: [] } },
        { mode: "insertArr", index: 1, items: { name: "Second", entries: [] } },
      ],
      action: [
        {
          mode: "replaceArr",
          replace: "Kick",
          items: { name: "Stomp", entries: [] },
        },
        {
          mode: "replaceArr",
          replace: { index: 0 },
          items: { name: "Smash", entries: [] },
        },
      ],
      senses: {
        mode: "appendIfNotExistsArr",
        items: ["darkvision 30 ft.", "tremorsense 10 ft."],
      },
    });
    expect(result.trait?.map((item) => item.name)).toEqual([
      "First",
      "Second",
      "A",
    ]);
    expect(result.action?.map((item) => item.name)).toEqual(["Smash", "Stomp"]);
    expect(result.senses).toEqual(["darkvision 30 ft.", "tremorsense 10 ft."]);
  });

  it("removes properties and array items", () => {
    const { result, warnings } = resolve({
      trait: "remove",
      action: [
        { mode: "removeArr", names: "Kick" },
        { mode: "removeArr", names: "Missing", force: true },
        { mode: "removeArr", names: "Gone" },
      ],
    });
    expect(result.trait).toBeUndefined();
    expect(result.action?.map((item) => item.name)).toEqual(["Hit"]);
    expect(warnings).toEqual(['Copy (T): could not remove "Gone" from action']);
  });

  it("adjusts numbers", () => {
    const { result } = resolve(
      {
        _: [
          { mode: "setProp", prop: "speed.walk", value: 40 },
          { mode: "maxSize", max: "L" },
          {
            mode: "addSenses",
            senses: [
              { type: "darkvision", range: 60 },
              { type: "blindsight", range: 10 },
            ],
          },
          { mode: "addSaves", saves: { str: 1 } },
          { mode: "scalarMultXp", scalar: 0.5, floor: true },
        ],
        save: { mode: "scalarAddProp", prop: "*", scalar: -2 },
        action: [
          { mode: "scalarAddHit", scalar: -2 },
          { mode: "scalarAddDc", scalar: 1 },
        ],
        hp: {
          mode: "prefixSuffixStringProp",
          prop: "formula",
          prefix: "(",
          suffix: ")",
        },
      },
      { hp: { average: 10, formula: "3d6" } } as Partial<Entity>,
    );
    expect(result.speed).toEqual({ walk: 40 });
    expect(result.size).toEqual(["L"]);
    expect(result.senses).toEqual(["darkvision 60 ft.", "blindsight 10 ft."]);
    // Strength +2 plus proficiency +2, then -2 for every save.
    expect(result.save).toEqual({ dex: "+0", str: "+2" });
    expect(result.cr).toEqual({ cr: "4", xp: 550 });
    expect(result.action?.[0].entries[0]).toBe(
      "{@hit 3} to hit. {@dc 14} Constitution.",
    );
    expect(result.hp?.formula).toBe("(3d6)");
  });

  it("edits spell lists", () => {
    const { result } = resolve({
      _: [
        {
          mode: "addSpells",
          will: ["{@spell mage hand}"],
          spells: { "2": { slots: 1, spells: ["{@spell blur}"] } },
        },
        { mode: "removeSpells", daily: { "1e": ["{@spell haste}"] } },
        {
          mode: "replaceSpells",
          spells: {
            "1": [
              {
                replace: "{@spell shield}",
                with: ["{@spell sleep}", "{@spell grease}"],
              },
            ],
          },
        },
      ],
    });
    const [spellcasting] = result.spellcasting ?? [];
    expect(spellcasting.will).toEqual(["{@spell light}", "{@spell mage hand}"]);
    expect(spellcasting.daily).toEqual({ "1e": ["{@spell fly}"] });
    expect(spellcasting.spells).toEqual({
      "1": { slots: 2, spells: ["{@spell sleep}", "{@spell grease}"] },
      "2": { slots: 1, spells: ["{@spell blur}"] },
    });
    // The base stays untouched.
    expect(base.spellcasting).toEqual([
      expect.objectContaining({ will: ["{@spell light}"] }),
    ]);
  });

  it("reports unsupported modes and circular copies", () => {
    expect(resolve({ trait: { mode: "teleportArr" } }).warnings).toEqual([
      'Copy (T): unsupported copy mode "teleportArr"',
    ]);

    const warnings: string[] = [];
    const a: Entity = {
      name: "A",
      source: "T",
      _copy: { name: "B", source: "T" },
    };
    const b: Entity = {
      name: "B",
      source: "T",
      _copy: { name: "A", source: "T" },
    };
    const resolver = createCopyResolver({
      entities: new Map([
        [entityKey("A", "T"), a],
        [entityKey("B", "T"), b],
      ]),
      templates: new Map(),
      warn: (message) => warnings.push(message),
    });
    expect(resolver.resolve(a).name).toBe("A");
    expect(warnings).toEqual(["A (T): circular _copy"]);
  });
});

describe("splitByTags", () => {
  it("keeps nested tags together", () => {
    expect(splitByTags("a {@b x {@i y}} c")).toEqual([
      "a ",
      "{@b x {@i y}}",
      " c",
    ]);
  });
});
