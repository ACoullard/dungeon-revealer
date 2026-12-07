import * as React from "react";

/**
 * Renders text with 5etools inline tags such as `{@spell fireball}` or
 * `{@hit 4}`. Tags whose 5e.tools page is known become links.
 */

export const FIVE_E_TOOLS_URL = "https://5e.tools";

type TagNode =
  | { kind: "text"; text: string }
  | { kind: "tag"; tag: string; content: string };

/** Splits text into plain text and top-level tags; nested tags stay in `content`. */
export const parseTags = (text: string): TagNode[] => {
  const nodes: TagNode[] = [];
  let index = 0;
  let textStart = 0;
  while (index < text.length) {
    if (text[index] === "{" && text[index + 1] === "@") {
      let depth = 0;
      let end = index;
      for (; end < text.length; end++) {
        if (text[end] === "{") depth++;
        else if (text[end] === "}" && --depth === 0) break;
      }
      if (end >= text.length) break;
      if (index > textStart) {
        nodes.push({ kind: "text", text: text.slice(textStart, index) });
      }
      const inner = text.slice(index + 2, end);
      const space = inner.search(/\s/);
      nodes.push({
        kind: "tag",
        tag: space === -1 ? inner : inner.slice(0, space),
        content: space === -1 ? "" : inner.slice(space + 1),
      });
      index = end + 1;
      textStart = index;
      continue;
    }
    index++;
  }
  if (textStart < text.length) {
    nodes.push({ kind: "text", text: text.slice(textStart) });
  }
  return nodes;
};

/** Splits tag content on `|` outside nested tags. */
const splitPipes = (content: string) => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of content) {
    if (char === "{") depth++;
    if (char === "}") depth--;
    if (char === "|" && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
};

/** 5e.tools pages and the source a tag defaults to when it names none. */
const LINKED_TAGS: Record<string, { page: string; source: string }> = {
  spell: { page: "spells.html", source: "PHB" },
  item: { page: "items.html", source: "DMG" },
  creature: { page: "bestiary.html", source: "MM" },
  condition: { page: "conditionsdiseases.html", source: "PHB" },
  disease: { page: "conditionsdiseases.html", source: "DMG" },
  status: { page: "conditionsdiseases.html", source: "PHB" },
  action: { page: "actions.html", source: "PHB" },
  sense: { page: "senses.html", source: "PHB" },
  skill: { page: "skills.html", source: "PHB" },
  feat: { page: "feats.html", source: "PHB" },
  race: { page: "races.html", source: "PHB" },
  background: { page: "backgrounds.html", source: "PHB" },
  variantrule: { page: "variantrules.html", source: "DMG" },
  hazard: { page: "trapshazards.html", source: "DMG" },
};

export const getTagUrl = (tag: string, name: string, source?: string) => {
  const linked = LINKED_TAGS[tag];
  if (!linked) return null;
  const hash = encodeURIComponent(
    `${name}_${source || linked.source}`.toLowerCase(),
  ).replace(/'/g, "%27");
  return `${FIVE_E_TOOLS_URL}/${linked.page}#${hash}`;
};

const ATTACK_PARTS: Record<string, string> = {
  m: "Melee",
  r: "Ranged",
};

const formatAttack = (content: string) => {
  const kinds = content.split(",").map((kind) => kind.trim());
  const ranges = [...new Set(kinds.map((kind) => ATTACK_PARTS[kind[0]]))];
  const types = [
    ...new Set(kinds.map((kind) => (kind[1] === "s" ? "Spell" : "Weapon"))),
  ];
  return `${ranges.filter(Boolean).join(" or ")} ${types.join(" or ")} Attack:`;
};

/** `{@atkr m,r}`: "Melee or Ranged Attack Roll:" (2024 stat blocks). */
const formatAttackRoll = (content: string) => {
  const ranges = [
    ...new Set(
      content
        .split(",")
        .map((kind) => ATTACK_PARTS[kind.trim()[0]])
        .filter(Boolean),
    ),
  ];
  return `${ranges.join(" or ")} Attack Roll:`;
};

const ABILITY_NAMES: Record<string, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth"];

/** `{@actSave dex}`: "Dexterity Saving Throw:"; several abilities are joined with "or". */
const formatSavingThrow = (content: string) => {
  const abilities = content
    .split(",")
    .map((ability) => ABILITY_NAMES[ability.trim()] ?? ability.trim());
  return `${abilities.join(" or ")} Saving Throw:`;
};

const withSign = (value: string) => {
  const trimmed = value.trim();
  return /^\d/.test(trimmed) ? `+${trimmed}` : trimmed;
};

const Tag = ({ tag, content }: { tag: string; content: string }) => {
  const parts = splitPipes(content);
  const [first = ""] = parts;
  switch (tag) {
    case "b":
    case "bold":
      return (
        <b>
          <TagText text={first} />
        </b>
      );
    case "i":
    case "italic":
    case "note":
      return (
        <i>
          <TagText text={first} />
        </i>
      );
    case "s":
    case "strike":
      return (
        <s>
          <TagText text={first} />
        </s>
      );
    case "u":
    case "underline":
      return (
        <u>
          <TagText text={first} />
        </u>
      );
    case "sup":
      return <sup>{first}</sup>;
    case "sub":
      return <sub>{first}</sub>;
    case "code":
      return <code>{first}</code>;
    case "atk":
      return <i>{formatAttack(first)}</i>;
    case "atkr":
      return <i>{formatAttackRoll(first)}</i>;
    case "actSave":
      return <i>{formatSavingThrow(first)}</i>;
    case "actSaveFail": {
      const ordinal = ORDINALS[Number(first) - 1];
      return <i>{ordinal ? `${ordinal} Failure:` : "Failure:"}</i>;
    }
    case "actSaveFailBy":
      return <i>Failure by {first} or More:</i>;
    case "actSaveSuccess":
      return <i>Success:</i>;
    case "actSaveSuccessOrFail":
      return <i>Failure or Success:</i>;
    case "actTrigger":
      return <i>Trigger:</i>;
    case "actResponse":
      // "d" leads into a saving throw: "Response—Wisdom Saving Throw: ...".
      return <i>{first === "d" ? "Response—" : "Response:"}</i>;
    case "hit":
      return <>{withSign(first)}</>;
    case "h":
      return <i>Hit: </i>;
    case "m":
      return <i>Miss: </i>;
    case "hom":
      return <i>Hit or Miss: </i>;
    case "dc":
      return <>DC {parts[1] || first}</>;
    case "dcYourSpellSave":
      return <>{first || "your spell save DC"}</>;
    case "hitYourSpellAttack":
      return <>{first || "your spell attack modifier"}</>;
    case "recharge":
      return (
        <>
          (Recharge
          {first === "" || first === "6" ? " 6" : ` ${first}–6`})
        </>
      );
    case "chance":
      return <>{parts[1] || `${first} percent`}</>;
    case "d20":
      return <>{parts[1] || withSign(first)}</>;
    case "damage":
    case "dice":
    case "autodice":
    case "scaledice":
    case "scaledamage":
      return <>{parts[tag.startsWith("scale") ? 2 : 1] || first}</>;
    case "filter":
      return <>{first}</>;
    default: {
      const display = parts[2] || first;
      const url = getTagUrl(tag, first, parts[1]);
      if (url) {
        return (
          <a
            href={url}
            target="_blank"
            rel="noreferrer noopener"
            className="italic underline decoration-dotted underline-offset-2 hover:decoration-solid"
          >
            {display}
          </a>
        );
      }
      return <>{display}</>;
    }
  }
};

export const TagText = ({ text }: { text: string }): React.ReactElement => (
  <>
    {parseTags(text).map((node, index) =>
      node.kind === "text" ? (
        <React.Fragment key={index}>{node.text}</React.Fragment>
      ) : (
        <Tag key={index} tag={node.tag} content={node.content} />
      ),
    )}
  </>
);

/** The text without tag markup, e.g. for titles and search. */
export const stripTags = (text: string): string =>
  parseTags(text)
    .map((node) => {
      if (node.kind === "text") return node.text;
      const parts = splitPipes(node.content);
      return stripTags(parts[2] || parts[0] || "");
    })
    .join("");
