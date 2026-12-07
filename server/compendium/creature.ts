export type Entity = { name: string; source?: string } & Record<
  string,
  unknown
>;

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];

export const SKILL_ABILITIES: Record<string, Ability> = {
  acrobatics: "dex",
  "animal handling": "wis",
  arcana: "int",
  athletics: "str",
  deception: "cha",
  history: "int",
  insight: "wis",
  intimidation: "cha",
  investigation: "int",
  medicine: "wis",
  nature: "int",
  perception: "wis",
  performance: "cha",
  persuasion: "cha",
  religion: "int",
  "sleight of hand": "dex",
  stealth: "dex",
  survival: "wis",
};

export const SIZES = ["T", "S", "M", "L", "H", "G"] as const;

/** Rules editions: 5e as published in 2014, and the 2024 revision ("5.5e"). */
export const EDITIONS = ["2014", "2024"] as const;
export type Edition = (typeof EDITIONS)[number];

/** The 5etools uid of an entity, e.g. `goblin|mm`. */
export const entityKey = (name: string, source: string | undefined) =>
  `${name}|${source ?? ""}`.toLowerCase();

export const abilityModifier = (score: unknown) =>
  typeof score === "number" ? Math.floor((score - 10) / 2) : 0;

const parseCrString = (cr: string): number | null => {
  const fraction = /^(\d+)\/(\d+)$/.exec(cr.trim());
  if (fraction) {
    return Number(fraction[1]) / Number(fraction[2]);
  }
  const value = Number(cr);
  return Number.isFinite(value) ? value : null;
};

/** The challenge rating as written (e.g. `1/4`), or null for creatures without one. */
export const getCrText = (cr: unknown): string | null => {
  if (typeof cr === "string") return cr;
  if (cr && typeof cr === "object" && "cr" in cr && typeof cr.cr === "string") {
    return cr.cr;
  }
  return null;
};

export const getCrValue = (cr: unknown): number | null => {
  const text = getCrText(cr);
  return text === null ? null : parseCrString(text);
};

export const getProficiencyBonus = (cr: unknown) => {
  const value = getCrValue(cr) ?? 0;
  return Math.max(2, Math.floor((Math.max(value, 1) - 1) / 4) + 2);
};

/** The creature type without tags, e.g. `humanoid`. */
export const getTypeText = (type: unknown): string | null => {
  if (typeof type === "string") return type;
  if (type && typeof type === "object" && "type" in type) {
    const inner = type.type;
    if (typeof inner === "string") return inner;
    if (
      inner &&
      typeof inner === "object" &&
      "choose" in inner &&
      Array.isArray(inner.choose)
    ) {
      return inner.choose.join(" or ");
    }
  }
  return null;
};

export const getSizeText = (size: unknown): string | null => {
  if (typeof size === "string") return size;
  if (Array.isArray(size) && size.every((value) => typeof value === "string")) {
    return size.join("/");
  }
  return null;
};

/** How 5etools refers to a creature in its own text, e.g. "the goblin" or "Strahd". */
export const getShortName = (entity: Entity, isTitleCase: boolean) => {
  const isNamed = entity.isNamedCreature === true;
  const prefix = isNamed ? "" : isTitleCase ? "The " : "the ";
  if (entity.shortName === true) {
    return `${prefix}${entity.name}`;
  }
  if (typeof entity.shortName === "string") {
    return `${prefix}${isNamed ? entity.shortName : entity.shortName.toLowerCase()}`;
  }
  const base = entity.name
    .split(",")[0]
    .replace(/(?:adult|ancient|young) \w+ (dragon|dracolich)/gi, "$1");
  return isNamed ? base.split(" ")[0] : `${prefix}${base.toLowerCase()}`;
};

export const formatBonus = (value: number) =>
  value >= 0 ? `+${value}` : `${value}`;

export const XP_BY_CR: Record<string, number> = {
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
