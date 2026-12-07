import { z } from "zod";
import { asArray, isRecord, type EntryRecord } from "./entry-data";

/**
 * Turns 5etools monster fields into the lines of a printed stat block. Texts
 * may still hold inline tags, rendered with `TagText`.
 */

export type Monster = EntryRecord & { name: string; source: string };

const MonsterModel = z
  .record(z.string(), z.unknown())
  .refine(
    (value): value is Monster =>
      typeof value.name === "string" && typeof value.source === "string",
  );

export const parseMonster = (json: string): Monster =>
  MonsterModel.parse(JSON.parse(json)) as Monster;

export const parseOptionalEntity = (
  json: string | null | undefined,
): EntryRecord | null => {
  if (json == null) return null;
  const value: unknown = JSON.parse(json);
  return isRecord(value) ? value : null;
};

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;

const SIZE_NAMES: Record<string, string> = {
  T: "Tiny",
  S: "Small",
  M: "Medium",
  L: "Large",
  H: "Huge",
  G: "Gargantuan",
  V: "Varies",
};

/** Token diameter in grid cells per creature size. */
export const SIZE_CELLS: Record<string, number> = {
  T: 0.5,
  S: 1,
  M: 1,
  L: 2,
  H: 3,
  G: 4,
};

const ALIGNMENT_NAMES: Record<string, string> = {
  L: "lawful",
  N: "neutral",
  NX: "neutral",
  NY: "neutral",
  C: "chaotic",
  G: "good",
  E: "evil",
  U: "unaligned",
  A: "any alignment",
};

const XP_BY_CR: Record<string, number> = {
  "0": 10,
  "1/8": 25,
  "1/4": 50,
  "1/2": 100,
  "1": 200,
  "2": 450,
  "3": 700,
  "4": 1100,
  "5": 1800,
  "6": 2300,
  "7": 2900,
  "8": 3900,
  "9": 5000,
  "10": 5900,
  "11": 7200,
  "12": 8400,
  "13": 10000,
  "14": 11500,
  "15": 13000,
  "16": 15000,
  "17": 18000,
  "18": 20000,
  "19": 22000,
  "20": 25000,
  "21": 33000,
  "22": 41000,
  "23": 50000,
  "24": 62000,
  "25": 75000,
  "26": 90000,
  "27": 105000,
  "28": 120000,
  "29": 135000,
  "30": 155000,
};

const SPELL_LEVEL_NAMES = [
  "Cantrips",
  "1st level",
  "2nd level",
  "3rd level",
  "4th level",
  "5th level",
  "6th level",
  "7th level",
  "8th level",
  "9th level",
];

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** Capitalizes every word, leaving inline tags such as `{@recharge 5}` alone. */
export const titleCase = (text: string) =>
  text.replace(/\{@[^}]*\}|\b\w/g, (match) =>
    match.length > 1 ? match : match.toUpperCase(),
  );

export const formatBonus = (value: number) =>
  value >= 0 ? `+${value}` : `−${Math.abs(value)}`;

export const abilityModifier = (score: number) => Math.floor((score - 10) / 2);

const joinNatural = (items: string[], conjunction = "and") =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} ${conjunction} ${items[items.length - 1]}`;

export const getSizeKeys = (monster: Monster): string[] =>
  asArray(monster.size).filter(
    (size): size is string => typeof size === "string",
  );

const formatType = (type: unknown): string => {
  if (typeof type === "string") return type;
  if (!isRecord(type)) return "";
  let base =
    typeof type.type === "string"
      ? type.type
      : isRecord(type.type)
        ? joinNatural(asArray(type.type.choose).map(String), "or")
        : "";
  if (typeof type.swarmSize === "string") {
    base = `swarm of ${SIZE_NAMES[type.swarmSize] ?? type.swarmSize} ${base}s`;
  }
  const tags = asArray(type.tags)
    .map((tag) =>
      typeof tag === "string"
        ? tag
        : isRecord(tag)
          ? [tag.prefix, tag.tag].filter(Boolean).join(" ")
          : "",
    )
    .filter(Boolean);
  return tags.length ? `${base} (${tags.join(", ")})` : base;
};

const formatAlignmentLetters = (letters: string[]) => {
  const set = new Set(letters);
  const has = (...keys: string[]) => keys.every((key) => set.has(key));
  if (set.has("A")) return "any alignment";
  if (set.size === 1 && set.has("U")) return "unaligned";
  if (set.size === 5 && !set.has("L")) return "any non-lawful alignment";
  if (set.size === 5 && !set.has("C")) return "any non-chaotic alignment";
  if (set.size === 5 && !set.has("G")) return "any non-good alignment";
  if (set.size === 5 && !set.has("E")) return "any non-evil alignment";
  if (set.size === 4 && has("L", "NX", "C") && set.has("G")) {
    return "any good alignment";
  }
  if (set.size === 4 && has("L", "NX", "C") && set.has("E")) {
    return "any evil alignment";
  }
  if (set.size === 4 && has("G", "NY", "E") && set.has("L")) {
    return "any lawful alignment";
  }
  if (set.size === 4 && has("G", "NY", "E") && set.has("C")) {
    return "any chaotic alignment";
  }
  return letters.map((letter) => ALIGNMENT_NAMES[letter] ?? letter).join(" ");
};

const formatAlignment = (alignment: unknown): string => {
  const items = asArray(alignment);
  if (items.length === 0) return "";
  if (items.every((item) => typeof item === "string")) {
    return formatAlignmentLetters(items as string[]);
  }
  return items
    .map((item) => {
      if (typeof item === "string") return ALIGNMENT_NAMES[item] ?? item;
      if (!isRecord(item)) return "";
      if (typeof item.special === "string") return item.special;
      const text = formatAlignment(item.alignment);
      return [
        text,
        item.chance !== undefined ? `(${String(item.chance)}%)` : "",
        typeof item.note === "string" ? item.note : "",
      ]
        .filter(Boolean)
        .join(" ");
    })
    .join(" or ");
};

/** E.g. "Small humanoid (goblinoid), neutral evil". */
export const formatSubtitle = (monster: Monster) => {
  const sizes = getSizeKeys(monster).map((size) => SIZE_NAMES[size] ?? size);
  const size = sizes.join(" or ");
  const type = formatType(monster.type);
  const alignment = [
    typeof monster.alignmentPrefix === "string" ? monster.alignmentPrefix : "",
    formatAlignment(monster.alignment),
  ].join("");
  const sizeAndType = `${size} ${type}`;
  return [
    capitalize(
      typeof monster.sizeNote === "string"
        ? `${sizeAndType} ${monster.sizeNote}`
        : sizeAndType,
    ).trim(),
    alignment,
  ]
    .filter(Boolean)
    .join(", ");
};

/** E.g. "17 (natural armor)", or "17" without the armor worn. */
export const formatArmorClass = (
  ac: unknown,
  { showArmor = true }: { showArmor?: boolean } = {},
): string =>
  asArray(ac)
    .map((item, index) => {
      if (typeof item === "number") return `${index ? ", " : ""}${item}`;
      if (!isRecord(item)) return "";
      if (typeof item.special === "string") {
        return `${index ? ", " : ""}${item.special}`;
      }
      const text = [
        String(item.ac ?? ""),
        showArmor && item.from
          ? `(${asArray(item.from).map(String).join(", ")})`
          : "",
        typeof item.condition === "string" ? item.condition : "",
      ]
        .filter(Boolean)
        .join(" ");
      // Alternatives in braces follow the main value without a comma: "12 (15 with mage armor)".
      if (item.braces === true) return ` (${text})`;
      return `${index ? ", " : ""}${text}`;
    })
    .join("");

export const formatHitPoints = (hp: unknown): string => {
  if (!isRecord(hp)) return "";
  if (typeof hp.special === "string") return hp.special;
  return [
    hp.average !== undefined ? String(hp.average) : "",
    typeof hp.formula === "string" ? `(${hp.formula})` : "",
  ]
    .filter(Boolean)
    .join(" ");
};

const formatSpeedValue = (value: unknown): string => {
  if (typeof value === "number") return `${value} ft.`;
  if (value === true) return "equal to its walking speed";
  if (isRecord(value)) {
    return [
      value.number !== undefined ? `${String(value.number)} ft.` : "",
      typeof value.condition === "string" ? value.condition : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  return "";
};

export const formatSpeed = (speed: unknown): string => {
  if (typeof speed === "number") return `${speed} ft.`;
  if (!isRecord(speed)) return "";
  const parts: string[] = [];
  for (const mode of ["walk", "burrow", "climb", "fly", "swim"]) {
    const value = speed[mode];
    if (value === undefined) continue;
    const text = formatSpeedValue(value);
    const hover = mode === "fly" && speed.canHover === true ? " (hover)" : "";
    parts.push(mode === "walk" ? text : `${mode} ${text}${hover}`);
  }
  if (isRecord(speed.choose)) {
    parts.push(
      `${joinNatural(asArray(speed.choose.from).map(String), "or")} ${String(speed.choose.amount)} ft.${typeof speed.choose.note === "string" ? ` ${speed.choose.note}` : ""}`,
    );
  }
  if (typeof speed.alternate === "object" && speed.alternate !== null) {
    for (const [mode, values] of Object.entries(speed.alternate)) {
      for (const value of asArray(values)) {
        parts.push(`${mode} ${formatSpeedValue(value)}`);
      }
    }
  }
  return parts.join(", ");
};

export const getAbilityScores = (monster: Monster) =>
  ABILITIES.map((ability) => {
    const score = monster[ability];
    return {
      ability,
      score: typeof score === "number" ? score : null,
      special:
        isRecord(score) && typeof score.special === "string"
          ? score.special
          : null,
    };
  });

const formatBonusMap = (value: unknown, titleCaseKeys: boolean): string => {
  if (!isRecord(value)) return "";
  const parts: string[] = [];
  for (const [key, bonus] of Object.entries(value)) {
    if (key === "special" && typeof bonus === "string") {
      parts.push(bonus);
    } else if (key === "other") {
      for (const other of asArray(bonus)) {
        if (isRecord(other) && isRecord(other.oneOf)) {
          parts.push(
            `plus one of the following: ${formatBonusMap(other.oneOf, true)}`,
          );
        }
      }
    } else if (typeof bonus === "string" || typeof bonus === "number") {
      const label = titleCaseKeys ? titleCase(key) : capitalize(key);
      parts.push(`${label} ${String(bonus)}`);
    }
  }
  return parts.join(", ");
};

export const formatSaves = (save: unknown) => formatBonusMap(save, false);
export const formatSkills = (skill: unknown) => formatBonusMap(skill, true);

/** Damage vulnerabilities, resistances, immunities and condition immunities. */
export const formatDamageList = (
  list: unknown,
  key: "vulnerable" | "resist" | "immune" | "conditionImmune",
): string => {
  const plain: string[] = [];
  const groups: string[] = [];
  for (const item of asArray(list)) {
    if (typeof item === "string") {
      plain.push(item);
    } else if (isRecord(item)) {
      if (typeof item.special === "string") {
        groups.push(item.special);
        continue;
      }
      const inner = formatDamageList(item[key], key);
      groups.push(
        [
          typeof item.preNote === "string" ? item.preNote : "",
          inner,
          typeof item.note === "string" ? item.note : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    }
  }
  return [plain.join(", "), ...groups].filter(Boolean).join("; ");
};

export const formatSenses = (monster: Monster) =>
  [
    ...asArray(monster.senses).map(String),
    typeof monster.passive === "number" || typeof monster.passive === "string"
      ? `passive Perception ${String(monster.passive)}`
      : "",
  ]
    .filter(Boolean)
    .join(", ");

export const formatLanguages = (languages: unknown) => {
  const items = asArray(languages).map(String);
  return items.length ? items.join(", ") : "—";
};

const getCrText = (cr: unknown) =>
  typeof cr === "string"
    ? cr
    : isRecord(cr) && typeof cr.cr === "string"
      ? cr.cr
      : null;

const getCrNumber = (cr: string) => {
  const fraction = /^(\d+)\/(\d+)$/.exec(cr);
  return fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(cr);
};

export const formatNumber = (value: number) => value.toLocaleString("en-US");

/** The challenge rating with the XP for defeating the creature, also in its lair. */
export const getChallenge = (monster: Monster) => {
  const cr = getCrText(monster.cr);
  if (cr === null) return null;
  const record = isRecord(monster.cr) ? monster.cr : {};
  return {
    cr,
    xp: typeof record.xp === "number" ? record.xp : XP_BY_CR[cr],
    lairXp:
      typeof record.xpLair === "number"
        ? record.xpLair
        : typeof record.lair === "string"
          ? XP_BY_CR[record.lair]
          : undefined,
  };
};

const formatXp = (xp: number) => `${formatNumber(xp)} XP`;

/** E.g. "10 (5,900 XP, or 7,200 XP when encountered in its lair)". */
export const formatChallenge = (monster: Monster): string | null => {
  const challenge = getChallenge(monster);
  if (challenge === null) return null;
  const xpText = [
    challenge.xp !== undefined ? formatXp(challenge.xp) : "",
    challenge.lairXp !== undefined
      ? `or ${formatXp(challenge.lairXp)} when encountered in its lair`
      : "",
  ]
    .filter(Boolean)
    .join(", ");
  return xpText ? `${challenge.cr} (${xpText})` : challenge.cr;
};

export const getProficiencyBonus = (monster: Monster): number | null => {
  const cr = getCrText(monster.cr);
  if (cr === null) return null;
  const value = getCrNumber(cr);
  if (!Number.isFinite(value)) return null;
  return Math.max(2, Math.floor((Math.max(value, 1) - 1) / 4) + 2);
};

/** How the creature calls itself in text, e.g. "the goblin". */
export const getShortName = (monster: Monster, isTitleCase: boolean) => {
  const isNamed = monster.isNamedCreature === true;
  const prefix = isNamed ? "" : isTitleCase ? "The " : "the ";
  if (typeof monster.shortName === "string") {
    return `${prefix}${isNamed ? monster.shortName : monster.shortName.toLowerCase()}`;
  }
  if (monster.shortName === true) {
    return `${prefix}${monster.name}`;
  }
  const base = monster.name
    .split(",")[0]
    .replace(/(?:adult|ancient|young) \w+ (dragon|dracolich)/gi, "$1");
  return isNamed ? base.split(" ")[0] : `${prefix}${base.toLowerCase()}`;
};

export const getLegendaryHeader = (monster: Monster): unknown[] => {
  if (Array.isArray(monster.legendaryHeader)) return monster.legendaryHeader;
  const name = getShortName(monster, true);
  const count =
    typeof monster.legendaryActions === "number" ? monster.legendaryActions : 3;
  return [
    `${name} can take ${count} legendary action${count === 1 ? "" : "s"}, choosing from the options below. Only one legendary action option can be used at a time and only at the end of another creature's turn. ${name} regains spent legendary actions at the start of its turn.`,
  ];
};

const formatSpellList = (spells: unknown) =>
  asArray(spells)
    .map((spell) =>
      typeof spell === "string"
        ? spell
        : isRecord(spell) && typeof spell.entry === "string" && !spell.hidden
          ? spell.entry
          : "",
    )
    .filter(Boolean)
    .join(", ");

const FREQUENCY_LABELS: Record<string, string> = {
  daily: "day",
  rest: "rest",
  restLong: "long rest",
  weekly: "week",
  monthly: "month",
  yearly: "year",
  charges: "charge",
};

/**
 * The lines of a spellcasting feature after its header: "At will: ...",
 * "1st level (4 slots): ...". 2024 stat blocks title-case the labels.
 */
export const getSpellcastingLines = (
  spellcasting: EntryRecord,
  is2024 = false,
): string[] => {
  const hidden = new Set(asArray(spellcasting.hidden).map(String));
  const lines: string[] = [];
  const add = (label: string, spells: unknown) => {
    const list = formatSpellList(spells);
    if (list) lines.push(`${is2024 ? titleCase(label) : label}: ${list}`);
  };
  if (!hidden.has("constant")) add("Constant", spellcasting.constant);
  if (!hidden.has("will")) add("At will", spellcasting.will);
  if (!hidden.has("ritual")) add("Rituals", spellcasting.ritual);
  for (const [key, unit] of Object.entries(FREQUENCY_LABELS)) {
    const map = spellcasting[key];
    if (!isRecord(map) || hidden.has(key)) continue;
    for (const [frequency, spells] of Object.entries(map).sort(
      ([a], [b]) => Number.parseInt(b, 10) - Number.parseInt(a, 10),
    )) {
      const each = frequency.endsWith("e");
      add(
        `${Number.parseInt(frequency, 10)}/${unit}${each ? " each" : ""}`,
        spells,
      );
    }
  }
  if (isRecord(spellcasting.recharge) && !hidden.has("recharge")) {
    for (const [value, spells] of Object.entries(spellcasting.recharge)) {
      add(`{@recharge ${value}}`, spells);
    }
  }
  if (isRecord(spellcasting.spells) && !hidden.has("spells")) {
    for (const [level, entry] of Object.entries(spellcasting.spells)) {
      if (!isRecord(entry)) continue;
      const levelNumber = Number(level);
      const name =
        typeof entry.lower === "number"
          ? `${SPELL_LEVEL_NAMES[entry.lower]}–${SPELL_LEVEL_NAMES[levelNumber]}`
          : (SPELL_LEVEL_NAMES[levelNumber] ?? `Level ${level}`);
      const slots =
        levelNumber === 0
          ? " (at will)"
          : typeof entry.slots === "number"
            ? ` (${entry.slots} slot${entry.slots === 1 ? "" : "s"})`
            : "";
      add(`${name}${slots}`, entry.spells);
    }
  }
  return lines;
};

/** Spellcasting features grouped by the section they are displayed in. */
export const getSpellcastingBySection = (monster: Monster) => {
  const sections = new Map<string, EntryRecord[]>();
  for (const spellcasting of asArray(monster.spellcasting)) {
    if (!isRecord(spellcasting)) continue;
    const section =
      typeof spellcasting.displayAs === "string"
        ? spellcasting.displayAs
        : "trait";
    sections.set(section, [...(sections.get(section) ?? []), spellcasting]);
  }
  return sections;
};

/** The key numbers for a compact summary, without armor names or XP. */
export const getMonsterSummary = (monster: Monster) => ({
  armorClass: formatArmorClass(monster.ac, { showArmor: false }),
  hitPoints: formatHitPoints(monster.hp),
  speed: formatSpeed(monster.speed),
  challenge: getChallenge(monster)?.cr ?? null,
});
