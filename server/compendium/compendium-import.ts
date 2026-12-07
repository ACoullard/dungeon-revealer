import * as path from "path";
import { setImmediate } from "timers/promises";
import { readDataFiles } from "./compendium-folder";
import { createCopyResolver } from "./copy-resolver";
import {
  entityKey,
  getCrText,
  getCrValue,
  getSizeText,
  getTypeText,
  type Edition,
  type Entity,
} from "./creature";
import { getFluffImageUrl, getTokenUrl } from "./media-urls";
import { isRules2014Source } from "./rules-2014-sources";

export type EntityRow = {
  type: string;
  source: string;
  name: string;
  file: string;
  data: string;
};

export type MonsterRow = {
  id: string;
  name: string;
  source: string;
  edition: Edition;
  /** Reprinted as another monster of the same dataset, e.g. a 2014 monster with a 2024 version. */
  isReprinted: boolean;
  cr: string | null;
  crValue: number | null;
  type: string | null;
  size: string | null;
  tokenUrl: string | null;
  imageUrl: string | null;
  data: string;
  fluff: string | null;
  legendaryGroup: string | null;
};

export type BuiltDataset = {
  /** "2024" if any of its monsters is written for the 2024 rules. */
  edition: Edition;
  entities: EntityRow[];
  monsters: MonsterRow[];
  warnings: string[];
};

/** Entity types the monster stat blocks are built from. */
const MONSTER_TYPES = new Set([
  "monster",
  "monsterFluff",
  "monsterTemplate",
  "legendaryGroup",
  "legendaryGroupTemplate",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Entity types of the folder's index of official books and adventures. */
const PUBLICATION_TYPES = new Set(["book", "adventure"]);

/** Action markup that only 2024 stat blocks use, e.g. `{@atkr m}` or `{@actSave dex}`. */
const RULES_2024_TAG = /\{@(?:atkr|actSave|actTrigger|actResponse)\b/;

/** The uids a monster was reprinted as, from `reprintedAs: ["Goblin Warrior|XMM"]`. */
const getReprintKeys = (monster: Entity): string[] =>
  (Array.isArray(monster.reprintedAs) ? monster.reprintedAs : []).flatMap(
    (reprint: unknown) => {
      const uid = isRecord(reprint) ? reprint.uid : reprint;
      if (typeof uid !== "string") return [];
      const [name, source] = uid.split("|");
      return [entityKey(name, source)];
    },
  );

/** Foundry VTT exports reuse entity type names for data that is not a stat block. */
const isFoundryFile = (file: string) =>
  path.posix.basename(file).toLowerCase().startsWith("foundry");

/**
 * Reads a 5etools-format folder: every named entity becomes an `EntityRow`, and
 * monsters are resolved (`_copy`, templates) and joined with their fluff and
 * legendary group.
 */
export const buildDataset = async (
  datasetPath: string,
): Promise<BuiltDataset> => {
  const warnings: string[] = [];
  const warn = (message: string) => warnings.push(message);
  const entities: EntityRow[] = [];
  const byType = new Map<string, Map<string, Entity>>(
    [...MONSTER_TYPES].map((type) => [type, new Map()]),
  );

  for await (const file of readDataFiles(datasetPath)) {
    if (file.error !== undefined) {
      warn(`${file.file}: ${file.error}`);
      continue;
    }
    if (!isRecord(file.data)) continue;
    const isFoundry = isFoundryFile(file.file);

    for (const [type, value] of Object.entries(file.data)) {
      if (type === "_meta" || !Array.isArray(value)) continue;
      for (const item of value) {
        if (!isRecord(item) || typeof item.name !== "string") continue;
        const entity = item as Entity;
        const source = typeof entity.source === "string" ? entity.source : "";
        entities.push({
          type,
          source,
          name: entity.name,
          file: file.file,
          data: JSON.stringify(entity),
        });

        const collection = byType.get(type);
        if (!collection || isFoundry) continue;
        const key = entityKey(entity.name, source);
        if (collection.has(key)) {
          warn(`${file.file}: duplicate ${type} "${entity.name}" (${source})`);
          continue;
        }
        collection.set(key, entity);
      }
    }
    await setImmediate();
  }

  const monsterResolver = createCopyResolver({
    entities: byType.get("monster")!,
    templates: byType.get("monsterTemplate")!,
    warn,
  });
  const fluffResolver = createCopyResolver({
    entities: byType.get("monsterFluff")!,
    templates: new Map(),
    warn,
  });
  const legendaryGroupResolver = createCopyResolver({
    entities: byType.get("legendaryGroup")!,
    templates: byType.get("legendaryGroupTemplate")!,
    warn,
  });

  const resolved = new Map<string, Entity>();
  const sourcesWith2024Markup = new Set<string>();
  for (const [key, raw] of byType.get("monster")!) {
    const monster = monsterResolver.resolve(raw);
    resolved.set(key, monster);
    if (RULES_2024_TAG.test(JSON.stringify(monster))) {
      sourcesWith2024Markup.add(String(monster.source ?? ""));
    }
  }
  const officialSources = new Set(
    entities
      .filter((entity) => PUBLICATION_TYPES.has(entity.type))
      .map((entity) => entity.source.toLowerCase()),
  );
  // Editions are decided per source: official books that are not 2014 ones
  // are newer and so 2024. Homebrew is 2014 unless it uses 2024 markup, which
  // not every 2024 monster has (some neither attack nor force saves).
  const getSourceEdition = (source: string): Edition =>
    isRules2014Source(source)
      ? "2014"
      : sourcesWith2024Markup.has(source) ||
          officialSources.has(source.toLowerCase())
        ? "2024"
        : "2014";

  const monsters: MonsterRow[] = [];
  for (const [key, monster] of resolved) {
    let fluff: Entity | null = null;
    if (isRecord(monster.fluff)) {
      fluff = monster.fluff as Entity;
    } else if (monster.hasFluff === true || monster.hasFluffImages === true) {
      const rawFluff = byType.get("monsterFluff")!.get(key);
      fluff = rawFluff ? fluffResolver.resolve(rawFluff) : null;
    }

    let legendaryGroup: Entity | null = null;
    const groupReference = monster.legendaryGroup;
    if (isRecord(groupReference) && typeof groupReference.name === "string") {
      const rawGroup = byType
        .get("legendaryGroup")!
        .get(entityKey(groupReference.name, groupReference.source as string));
      if (rawGroup) {
        legendaryGroup = legendaryGroupResolver.resolve(rawGroup);
      } else {
        warn(
          `${monster.name} (${monster.source}): legendary group "${groupReference.name}" not found`,
        );
      }
    }

    const source = typeof monster.source === "string" ? monster.source : "";
    monsters.push({
      id: key,
      name: monster.name,
      source,
      edition: getSourceEdition(source),
      isReprinted: getReprintKeys(monster).some((reprint) =>
        resolved.has(reprint),
      ),
      cr: getCrText(monster.cr),
      crValue: getCrValue(monster.cr),
      type: getTypeText(monster.type),
      size: getSizeText(monster.size),
      tokenUrl: getTokenUrl(monster),
      imageUrl: getFluffImageUrl(fluff),
      data: JSON.stringify(monster),
      fluff: fluff ? JSON.stringify(fluff) : null,
      legendaryGroup: legendaryGroup ? JSON.stringify(legendaryGroup) : null,
    });
  }

  return {
    edition: monsters.some((monster) => monster.edition === "2024")
      ? "2024"
      : "2014",
    entities,
    monsters,
    warnings,
  };
};
