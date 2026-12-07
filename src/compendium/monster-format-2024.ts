import { asArray, isRecord } from "./entry-data";
import {
  ABILITIES,
  abilityModifier,
  formatBonus,
  formatDamageList,
  formatNumber,
  formatSpeed,
  formatSubtitle,
  getChallenge,
  getProficiencyBonus,
  getShortName,
  titleCase,
  type Monster,
} from "./monster-format";

/**
 * Stat block lines in the layout of the 2024 books, which capitalize terms,
 * show initiative and gear, and fold saving throws into the ability table.
 */

/** Capitalizes the first word of every list item, e.g. "Cold, Fire; Poisoned". */
const capitalizeItems = (text: string) =>
  text.replace(
    /(^|, |; )([a-z])/g,
    (_, separator: string, char: string) => `${separator}${char.toUpperCase()}`,
  );

/** E.g. "Small Humanoid (Goblinoid), Chaotic Neutral". */
export const formatSubtitle2024 = (monster: Monster) =>
  titleCase(formatSubtitle(monster));

/** E.g. "30 ft., Fly 60 ft. (hover)". */
export const formatSpeed2024 = (speed: unknown) =>
  capitalizeItems(formatSpeed(speed));

/** The initiative modifier and the score used for passive initiative. */
export const getInitiative = (monster: Monster) => {
  const initiative = monster.initiative;
  const dexterity =
    typeof monster.dex === "number" ? abilityModifier(monster.dex) : 0;
  let bonus: number;
  if (typeof initiative === "number") {
    bonus = initiative;
  } else if (
    isRecord(initiative) &&
    typeof initiative.initiative === "number"
  ) {
    bonus = initiative.initiative;
  } else {
    const proficiency =
      isRecord(initiative) && typeof initiative.proficiency === "number"
        ? initiative.proficiency
        : 0;
    bonus = dexterity + proficiency * (getProficiencyBonus(monster) ?? 0);
  }
  const advantageMode = isRecord(initiative)
    ? initiative.advantageMode
    : undefined;
  const score =
    10 +
    bonus +
    (advantageMode === "adv" ? 5 : advantageMode === "dis" ? -5 : 0);
  return { bonus, score };
};

/** E.g. "+2 (12)". */
export const formatInitiative = (monster: Monster) => {
  const { bonus, score } = getInitiative(monster);
  return `${formatBonus(bonus)} (${score})`;
};

const formatSave = (save: unknown, modifier: number) => {
  if (typeof save === "number") return formatBonus(save);
  if (typeof save !== "string") return formatBonus(modifier);
  const value = Number.parseInt(save, 10);
  return Number.isFinite(value) ? formatBonus(value) : save;
};

/** Score, modifier and saving throw of each ability, for the 2024 ability table. */
export const getAbilityRows = (monster: Monster) => {
  const saves = isRecord(monster.save) ? monster.save : {};
  return ABILITIES.map((ability) => {
    const score = monster[ability];
    if (typeof score !== "number") {
      return { ability, score: null, modifier: null, save: null };
    }
    const modifier = abilityModifier(score);
    return {
      ability,
      score,
      modifier: formatBonus(modifier),
      save: formatSave(saves[ability], modifier),
    };
  });
};

export const formatDamageList2024 = (
  list: unknown,
  key: "vulnerable" | "resist" | "immune" | "conditionImmune",
) => capitalizeItems(formatDamageList(list, key));

/** Damage and condition immunities share one line, e.g. "Poison; Poisoned". */
export const formatImmunities2024 = (monster: Monster) =>
  [
    formatDamageList2024(monster.immune, "immune"),
    formatDamageList2024(monster.conditionImmune, "conditionImmune"),
  ]
    .filter(Boolean)
    .join("; ");

/** E.g. "Darkvision 60 ft.; Passive Perception 9". */
export const formatSenses2024 = (monster: Monster) => {
  const senses = capitalizeItems(
    asArray(monster.senses).map(String).join(", "),
  );
  const passive =
    typeof monster.passive === "number" || typeof monster.passive === "string"
      ? `Passive Perception ${String(monster.passive)}`
      : "";
  return [senses, passive].filter(Boolean).join("; ");
};

export const formatLanguages2024 = (languages: unknown) => {
  const items = asArray(languages).map(String);
  return items.length ? items.join(", ") : "None";
};

/** E.g. "Javelin (6), Studded Leather Armor", linked to the items. */
export const formatGear = (gear: unknown) =>
  asArray(gear)
    .map((item) => {
      const reference = isRecord(item) ? item.item : item;
      if (typeof reference !== "string") return "";
      const [name, source = ""] = reference.split("|");
      const quantity =
        isRecord(item) && typeof item.quantity === "number"
          ? ` (${item.quantity})`
          : "";
      return `{@item ${name}|${source}|${titleCase(name)}}${quantity}`;
    })
    .filter(Boolean)
    .join(", ");

/** E.g. "17 (XP 18,000, or 20,000 in lair; PB +6)". */
export const formatChallenge2024 = (monster: Monster): string | null => {
  const challenge = getChallenge(monster);
  if (challenge === null) return null;
  const proficiencyBonus = getProficiencyBonus(monster);
  const parts = [
    challenge.xp !== undefined
      ? `XP ${formatNumber(challenge.xp)}${
          challenge.lairXp !== undefined
            ? `, or ${formatNumber(challenge.lairXp)} in lair`
            : ""
        }`
      : "",
    proficiencyBonus !== null ? `PB ${formatBonus(proficiencyBonus)}` : "",
  ].filter(Boolean);
  return parts.length ? `${challenge.cr} (${parts.join("; ")})` : challenge.cr;
};

export const getLegendaryHeader2024 = (monster: Monster): unknown[] => {
  if (Array.isArray(monster.legendaryHeader)) return monster.legendaryHeader;
  const uses =
    typeof monster.legendaryActions === "number" ? monster.legendaryActions : 3;
  const lairUses =
    typeof monster.legendaryActionsLair === "number"
      ? ` (${monster.legendaryActionsLair} in Lair)`
      : "";
  return [
    `{@i Legendary Action Uses: ${uses}${lairUses}.} Immediately after another creature's turn, ${getShortName(monster, false)} can expend a use to take one of the following actions. ${getShortName(monster, true)} regains all expended uses at the start of each of its turns.`,
  ];
};
