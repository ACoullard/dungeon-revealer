import { isDeepStrictEqual } from "util";
import {
  ABILITIES,
  SIZES,
  SKILL_ABILITIES,
  abilityModifier,
  entityKey,
  formatBonus,
  getCrText,
  getProficiencyBonus,
  getShortName,
  XP_BY_CR,
  type Ability,
  type Entity,
} from "./creature";

/**
 * Applies 5etools `_copy` blocks: an entity that copies another inherits its
 * properties, then `_templates` and `_mod` operations are applied on top.
 * Mirrors the copy rules of the 5etools site so data renders the same way.
 */

type Mod = Record<string, unknown> & { mode: string };

/** Copied from the base only when the copy lists them in `_preserve`. */
const MERGE_REQUIRES_PRESERVE = new Set([
  "page",
  "otherSources",
  "srd",
  "basicRules",
  "srd52",
  "basicRules2024",
  "reprintedAs",
  "hasFluff",
  "hasFluffImages",
  "hasToken",
  "_versions",
  "legendaryGroup",
  "environment",
  "soundClip",
  "altArt",
  "variant",
  "dragonCastingColor",
  "familiar",
]);

const SPELL_FREQUENCY_ARRAYS = ["will", "ritual", "constant"] as const;
const SPELL_FREQUENCY_MAPS = [
  "daily",
  "rest",
  "restLong",
  "weekly",
  "monthly",
  "yearly",
  "recharge",
  "charges",
  "legendary",
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toArray = <T>(value: T | T[] | undefined): T[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** Calls `transform` for every string nested in `value`, returning a copy. */
const mapStrings = (
  value: unknown,
  transform: (input: string) => string,
): unknown => {
  if (typeof value === "string") return transform(value);
  if (Array.isArray(value)) {
    return value.map((item) => mapStrings(item, transform));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        mapStrings(item, transform),
      ]),
    );
  }
  return value;
};

/** Splits text into plain parts and `{@tag ...}` parts, honoring nesting. */
export const splitByTags = (text: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "{" && text[index + 1] === "@") {
      if (depth === 0 && current) {
        parts.push(current);
        current = "";
      }
      depth++;
    }
    current += char;
    if (char === "}" && depth > 0) {
      depth--;
      if (depth === 0) {
        parts.push(current);
        current = "";
      }
    }
  }
  if (current) parts.push(current);
  return parts;
};

const getAbilityScore = (entity: Entity, ability: Ability) =>
  abilityModifier(entity[ability]);

const resolveVariable = (
  entity: Entity,
  name: string,
  argument: string | undefined,
): string | null => {
  const ability = argument as Ability | undefined;
  const isAbility = ability !== undefined && ABILITIES.includes(ability);
  switch (name) {
    case "name":
      return entity.name;
    case "short_name":
      return getShortName(entity, false);
    case "title_short_name":
      return getShortName(entity, true);
    case "to_hit":
      return isAbility
        ? String(
            getProficiencyBonus(entity.cr) + getAbilityScore(entity, ability),
          )
        : null;
    case "damage_mod": {
      if (!isAbility) return null;
      const modifier = getAbilityScore(entity, ability);
      if (modifier === 0) return "";
      return ` ${modifier > 0 ? "+" : "-"} ${Math.abs(modifier)}`;
    }
    case "damage_avg": {
      if (argument === undefined) return null;
      let total = 0;
      for (const term of argument.split("+")) {
        const value = ABILITIES.includes(term as Ability)
          ? getAbilityScore(entity, term as Ability)
          : Number(term);
        if (Number.isNaN(value)) return null;
        total += value;
      }
      return String(Math.floor(total));
    }
    case "spell_dc":
      return isAbility
        ? String(
            8 +
              getProficiencyBonus(entity.cr) +
              getAbilityScore(entity, ability),
          )
        : null;
    default:
      return null;
  }
};

const resolveVariables = (value: unknown, entity: Entity) =>
  mapStrings(value, (text) =>
    text.replace(
      /<\$([a-z_]+?)(?:__([^$]+))?\$>/g,
      (match, name: string, argument: string | undefined) =>
        resolveVariable(entity, name, argument) ?? match,
    ),
  );

const findItemIndex = (items: unknown[], matcher: unknown): number => {
  if (typeof matcher === "string") {
    const exact = items.findIndex((item) =>
      typeof item === "string"
        ? item === matcher
        : isRecord(item) && item.name === matcher,
    );
    if (exact !== -1) return exact;
    const lower = matcher.toLowerCase();
    return items.findIndex((item) =>
      typeof item === "string"
        ? item.toLowerCase() === lower
        : isRecord(item) &&
          typeof item.name === "string" &&
          item.name.toLowerCase() === lower,
    );
  }
  if (isRecord(matcher)) {
    if (typeof matcher.index === "number") {
      return matcher.index < items.length ? matcher.index : -1;
    }
    if (typeof matcher.regex === "string") {
      const regex = new RegExp(
        matcher.regex,
        typeof matcher.flags === "string" ? matcher.flags : "",
      );
      return items.findIndex((item) =>
        typeof item === "string"
          ? regex.test(item)
          : isRecord(item) &&
            typeof item.name === "string" &&
            regex.test(item.name),
      );
    }
  }
  return -1;
};

export const createCopyResolver = (params: {
  /** Entities of one type keyed by `entityKey`. */
  entities: ReadonlyMap<string, Entity>;
  /** Templates (e.g. `monsterTemplate`) keyed by `entityKey`. */
  templates: ReadonlyMap<string, Entity>;
  warn: (message: string) => void;
}) => {
  const resolved = new Map<string, Entity>();
  const resolving = new Set<string>();

  const label = (entity: Entity) => `${entity.name} (${entity.source ?? "?"})`;

  const getArray = (entity: Entity, prop: string): unknown[] | null => {
    const value = entity[prop];
    return Array.isArray(value) ? value : null;
  };

  const replaceText = (entity: Entity, prop: string, mod: Mod) => {
    const items = getArray(entity, prop);
    if (!items || typeof mod.replace !== "string") return;
    const regex = new RegExp(
      mod.replace,
      `g${typeof mod.flags === "string" ? mod.flags : ""}`,
    );
    const replacement = typeof mod.with === "string" ? mod.with : "";
    const replaceInString = (text: string) =>
      mod.replaceTags === true
        ? text.replace(regex, replacement)
        : splitByTags(text)
            .map((part) =>
              part.startsWith("{@") ? part : part.replace(regex, replacement),
            )
            .join("");
    const props = Array.isArray(mod.props)
      ? (mod.props as Array<string | null>)
      : [null, "entries", "headerEntries", "footerEntries"];
    entity[prop] = items.map((item) => {
      if (typeof item === "string") {
        return props.includes(null) ? mapStrings(item, replaceInString) : item;
      }
      if (!isRecord(item)) return item;
      const next = { ...item };
      for (const key of props) {
        if (key !== null && next[key] !== undefined) {
          next[key] = mapStrings(next[key], replaceInString);
        }
      }
      return next;
    });
  };

  const scalarAddInTag = (
    entity: Entity,
    prop: string,
    mod: Mod,
    tag: "hit" | "dc",
  ) => {
    if (entity[prop] === undefined || typeof mod.scalar !== "number") return;
    const scalar = mod.scalar;
    const regex = new RegExp(`{@${tag} ([-+]?\\d+)}`, "g");
    entity[prop] = mapStrings(entity[prop], (text) =>
      text.replace(
        regex,
        (_, value: string) => `{@${tag} ${Number(value) + scalar}}`,
      ),
    );
  };

  const setProficiency = (
    entity: Entity,
    prop: "save" | "skill",
    key: string,
    ability: Ability,
    multiplier: number,
  ) => {
    const total =
      getAbilityScore(entity, ability) +
      getProficiencyBonus(entity.cr) * multiplier;
    const current = isRecord(entity[prop]) ? { ...entity[prop] } : {};
    const existing = Number.parseInt(String(current[key] ?? ""), 10);
    if (Number.isNaN(existing) || total > existing) {
      current[key] = formatBonus(total);
    }
    entity[prop] = current;
  };

  const getSpellcasting = (entity: Entity) => {
    const spellcasting = getArray(entity, "spellcasting");
    const first = spellcasting?.[0];
    if (!isRecord(first)) {
      params.warn(`${label(entity)}: spell modification without spellcasting`);
      return null;
    }
    const copy = structuredClone(first);
    entity.spellcasting = [copy, ...spellcasting!.slice(1)];
    return copy;
  };

  const editSpellLists = (
    spellcasting: Record<string, unknown>,
    mod: Mod,
    edit: (list: unknown[], change: unknown) => unknown[],
  ) => {
    if (isRecord(mod.spells)) {
      const levels = isRecord(spellcasting.spells)
        ? spellcasting.spells
        : (spellcasting.spells = {});
      for (const [level, change] of Object.entries(mod.spells)) {
        const current = isRecord(levels[level]) ? levels[level] : {};
        const extra = isRecord(change) ? change : {};
        levels[level] = {
          ...current,
          ...Object.fromEntries(
            Object.entries(extra).filter(([key]) => key !== "spells"),
          ),
          spells: edit(
            Array.isArray(current.spells) ? current.spells : [],
            isRecord(change) ? change.spells : change,
          ),
        };
      }
    }
    for (const key of SPELL_FREQUENCY_ARRAYS) {
      if (mod[key] !== undefined) {
        const current = spellcasting[key];
        spellcasting[key] = edit(
          Array.isArray(current) ? current : [],
          mod[key],
        );
      }
    }
    for (const key of SPELL_FREQUENCY_MAPS) {
      const changes = mod[key];
      if (!isRecord(changes)) continue;
      const map = isRecord(spellcasting[key])
        ? spellcasting[key]
        : (spellcasting[key] = {});
      for (const [frequency, change] of Object.entries(changes)) {
        const current = map[frequency];
        map[frequency] = edit(Array.isArray(current) ? current : [], change);
      }
    }
  };

  const applyMod = (entity: Entity, prop: string, rawMod: Mod | string) => {
    const mod: Mod = typeof rawMod === "string" ? { mode: rawMod } : rawMod;
    const target = getArray(entity, prop);
    const items = toArray(mod.items as unknown);

    switch (mod.mode) {
      case "remove":
        delete entity[prop];
        return;
      case "replaceTxt":
        replaceText(entity, prop, mod);
        return;
      case "prependArr":
        entity[prop] = [...items, ...(target ?? [])];
        return;
      case "appendArr":
        entity[prop] = [...(target ?? []), ...items];
        return;
      case "appendIfNotExistsArr":
        entity[prop] = [
          ...(target ?? []),
          ...items.filter(
            (item) => !(target ?? []).some((it) => isDeepStrictEqual(it, item)),
          ),
        ];
        return;
      case "insertArr": {
        const next = [...(target ?? [])];
        next.splice(typeof mod.index === "number" ? mod.index : 0, 0, ...items);
        entity[prop] = next;
        return;
      }
      case "replaceArr":
      case "replaceOrAppendArr": {
        const next = [...(target ?? [])];
        const index = findItemIndex(next, mod.replace);
        if (index === -1) {
          if (mod.mode === "replaceOrAppendArr") {
            entity[prop] = [...next, ...items];
          } else {
            params.warn(
              `${label(entity)}: could not find "${JSON.stringify(mod.replace)}" in ${prop}`,
            );
          }
          return;
        }
        next.splice(index, 1, ...items);
        entity[prop] = next;
        return;
      }
      case "removeArr": {
        let next = [...(target ?? [])];
        for (const name of toArray(mod.names as unknown)) {
          const index = findItemIndex(next, name);
          if (index === -1) {
            if (mod.force === true) continue;
            params.warn(
              `${label(entity)}: could not remove "${String(name)}" from ${prop}`,
            );
          } else {
            next.splice(index, 1);
          }
        }
        if (mod.items !== undefined) {
          next = next.filter(
            (item) => !items.some((it) => isDeepStrictEqual(it, item)),
          );
        }
        entity[prop] = next;
        return;
      }
      case "replaceName": {
        if (!target || typeof mod.replace !== "string") return;
        const regex = new RegExp(
          mod.replace,
          `g${typeof mod.flags === "string" ? mod.flags : ""}`,
        );
        entity[prop] = target.map((item) =>
          isRecord(item) && typeof item.name === "string"
            ? {
                ...item,
                name: item.name.replace(
                  regex,
                  typeof mod.with === "string" ? mod.with : "",
                ),
              }
            : item,
        );
        return;
      }
      case "setProp": {
        const path = [
          ...(prop === "_" ? [] : [prop]),
          ...(typeof mod.prop === "string" ? mod.prop.split(".") : []),
        ];
        if (path.length === 0) return;
        let parent: Record<string, unknown> = entity;
        for (const key of path.slice(0, -1)) {
          if (!isRecord(parent[key])) parent[key] = {};
          parent = parent[key] as Record<string, unknown>;
        }
        parent[path[path.length - 1]] = structuredClone(mod.value);
        return;
      }
      case "scalarAddProp":
      case "scalarMultProp": {
        const holder = prop === "_" ? entity : entity[prop];
        if (!isRecord(holder) || typeof mod.scalar !== "number") return;
        const scalar = mod.scalar;
        const keys =
          mod.prop === "*"
            ? Object.keys(holder)
            : typeof mod.prop === "string"
              ? [mod.prop]
              : [];
        for (const key of keys) {
          const value = holder[key];
          const isSigned = typeof value === "string";
          const number =
            typeof value === "number"
              ? value
              : typeof value === "string" && /^[-+]?\d+$/.test(value)
                ? Number(value)
                : null;
          if (number === null) continue;
          let next =
            mod.mode === "scalarAddProp" ? number + scalar : number * scalar;
          if (mod.floor === true) next = Math.floor(next);
          holder[key] = isSigned ? formatBonus(next) : next;
        }
        return;
      }
      case "prefixSuffixStringProp": {
        const holder = prop === "_" ? entity : entity[prop];
        if (!isRecord(holder) || typeof mod.prop !== "string") return;
        const value = holder[mod.prop];
        if (typeof value !== "string") return;
        holder[mod.prop] =
          `${typeof mod.prefix === "string" ? mod.prefix : ""}${value}${typeof mod.suffix === "string" ? mod.suffix : ""}`;
        return;
      }
      case "scalarMultXp": {
        const crText = getCrText(entity.cr);
        const xp =
          isRecord(entity.cr) && typeof entity.cr.xp === "number"
            ? entity.cr.xp
            : crText !== null
              ? XP_BY_CR[crText]
              : undefined;
        if (
          crText === null ||
          xp === undefined ||
          typeof mod.scalar !== "number"
        ) {
          return;
        }
        const scaled = xp * mod.scalar;
        entity.cr = {
          ...(isRecord(entity.cr) ? entity.cr : {}),
          cr: crText,
          xp: mod.floor === true ? Math.floor(scaled) : scaled,
        };
        return;
      }
      case "scalarAddHit":
        scalarAddInTag(entity, prop, mod, "hit");
        return;
      case "scalarAddDc":
        scalarAddInTag(entity, prop, mod, "dc");
        return;
      case "maxSize": {
        const max = SIZES.indexOf(mod.max as (typeof SIZES)[number]);
        if (max === -1 || !Array.isArray(entity.size)) return;
        entity.size = [
          ...new Set(
            entity.size.map((size) =>
              SIZES.indexOf(size) > max ? SIZES[max] : size,
            ),
          ),
        ];
        return;
      }
      case "addSenses": {
        const senses = Array.isArray(entity.senses)
          ? [...(entity.senses as unknown[])]
          : [];
        for (const sense of toArray(mod.senses as unknown)) {
          if (!isRecord(sense) || typeof sense.type !== "string") continue;
          const range = Number(sense.range);
          const index = senses.findIndex(
            (it) =>
              typeof it === "string" &&
              it.toLowerCase().startsWith(sense.type as string),
          );
          const text = `${sense.type} ${range} ft.`;
          if (index === -1) {
            senses.push(text);
          } else {
            const existing = Number(/(\d+)/.exec(String(senses[index]))?.[1]);
            if (!(existing >= range)) senses[index] = text;
          }
        }
        entity.senses = senses;
        return;
      }
      case "addSaves":
        if (isRecord(mod.saves)) {
          for (const [ability, multiplier] of Object.entries(mod.saves)) {
            if (ABILITIES.includes(ability as Ability)) {
              setProficiency(
                entity,
                "save",
                ability,
                ability as Ability,
                Number(multiplier),
              );
            }
          }
        }
        return;
      case "addAllSaves":
        for (const ability of ABILITIES) {
          setProficiency(entity, "save", ability, ability, Number(mod.saves));
        }
        return;
      case "addSkills":
        if (isRecord(mod.skills)) {
          for (const [skill, multiplier] of Object.entries(mod.skills)) {
            const ability = SKILL_ABILITIES[skill];
            if (ability) {
              setProficiency(
                entity,
                "skill",
                skill,
                ability,
                Number(multiplier),
              );
            }
          }
        }
        return;
      case "addAllSkills":
        for (const [skill, ability] of Object.entries(SKILL_ABILITIES)) {
          setProficiency(entity, "skill", skill, ability, Number(mod.skills));
        }
        return;
      case "addSpells": {
        const spellcasting = getSpellcasting(entity);
        if (!spellcasting) return;
        editSpellLists(spellcasting, mod, (list, change) => [
          ...list,
          ...toArray(change as unknown).filter(
            (spell) => !list.some((it) => isDeepStrictEqual(it, spell)),
          ),
        ]);
        return;
      }
      case "replaceSpells": {
        const spellcasting = getSpellcasting(entity);
        if (!spellcasting) return;
        editSpellLists(spellcasting, mod, (list, change) => {
          const next = [...list];
          for (const replacement of toArray(change as unknown)) {
            if (!isRecord(replacement)) continue;
            const index = next.findIndex((it) =>
              isDeepStrictEqual(it, replacement.replace),
            );
            if (index === -1) {
              params.warn(
                `${label(entity)}: could not replace spell ${String(replacement.replace)}`,
              );
            } else {
              next.splice(index, 1, ...toArray(replacement.with as unknown));
            }
          }
          return next;
        });
        return;
      }
      case "removeSpells": {
        const spellcasting = getSpellcasting(entity);
        if (!spellcasting) return;
        editSpellLists(spellcasting, mod, (list, change) =>
          list.filter(
            (it) =>
              !toArray(change as unknown).some((spell) =>
                isDeepStrictEqual(it, spell),
              ),
          ),
        );
        return;
      }
      default:
        params.warn(`${label(entity)}: unsupported copy mode "${mod.mode}"`);
    }
  };

  const applyMods = (entity: Entity, rawMods: unknown) => {
    if (!isRecord(rawMods)) return;
    const mods = resolveVariables(rawMods, entity) as Record<string, unknown>;
    for (const [prop, value] of Object.entries(mods)) {
      for (const mod of toArray(value as Mod | string | Array<Mod | string>)) {
        if (prop === "*") {
          for (const key of Object.keys(entity)) {
            if (!key.startsWith("_") && Array.isArray(entity[key])) {
              applyMod(entity, key, mod);
            }
          }
        } else {
          applyMod(entity, prop, mod);
        }
      }
    }
  };

  const applyCopy = (entity: Entity, base: Entity): Entity => {
    const copy = entity._copy as Record<string, unknown>;
    const preserve = isRecord(copy._preserve) ? copy._preserve : {};
    const result: Entity = structuredClone(entity);
    const ownProps = new Set(Object.keys(entity));

    for (const [key, value] of Object.entries(base)) {
      if (result[key] === null) {
        delete result[key];
        continue;
      }
      if (result[key] !== undefined) continue;
      if (
        MERGE_REQUIRES_PRESERVE.has(key) &&
        preserve["*"] !== true &&
        preserve[key] !== true
      ) {
        continue;
      }
      result[key] = structuredClone(value);
    }

    for (const reference of toArray(copy._templates as unknown)) {
      if (!isRecord(reference) || typeof reference.name !== "string") continue;
      const template = params.templates.get(
        entityKey(reference.name, reference.source as string | undefined),
      );
      if (!template) {
        params.warn(
          `${label(entity)}: template "${reference.name}" (${String(reference.source)}) not found`,
        );
        continue;
      }
      const apply = isRecord(template.apply) ? template.apply : {};
      if (isRecord(apply._root)) {
        for (const [key, value] of Object.entries(apply._root)) {
          if (!ownProps.has(key)) result[key] = structuredClone(value);
        }
      }
      applyMods(result, apply._mod);
    }

    applyMods(result, copy._mod);
    delete result._copy;
    return result;
  };

  const resolve = (entity: Entity): Entity => {
    const copy = entity._copy;
    if (!isRecord(copy)) return entity;

    const key = entityKey(entity.name, entity.source);
    const cached = resolved.get(key);
    if (cached) return cached;

    const withoutCopy = () => {
      const { _copy: _, ...rest } = entity;
      return rest as Entity;
    };

    if (resolving.has(key)) {
      params.warn(`${label(entity)}: circular _copy`);
      return withoutCopy();
    }
    const baseKey = entityKey(String(copy.name), copy.source as string);
    const base = params.entities.get(baseKey);
    if (!base) {
      params.warn(
        `${label(entity)}: copy base "${String(copy.name)}" (${String(copy.source)}) not found`,
      );
      const result = withoutCopy();
      resolved.set(key, result);
      return result;
    }

    resolving.add(key);
    try {
      const result = applyCopy(entity, resolve(base));
      resolved.set(key, result);
      return result;
    } finally {
      resolving.delete(key);
    }
  };

  return { resolve };
};
