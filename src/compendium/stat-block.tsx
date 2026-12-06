import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Entries, NamedEntries } from "./entries";
import { asArray, isRecord, type EntryRecord } from "./entry-data";
import { TagText } from "./tag-text";
import {
  abilityModifier,
  formatArmorClass,
  formatBonus,
  formatChallenge,
  formatDamageList,
  formatHitPoints,
  formatLanguages,
  formatSaves,
  formatSenses,
  formatSkills,
  formatSpeed,
  formatSubtitle,
  getAbilityScores,
  getLegendaryHeader,
  getProficiencyBonus,
  getSpellcastingBySection,
  getSpellcastingLines,
  type Monster,
} from "./monster-format";

export type StatBlockProps = {
  monster: Monster;
  fluff: EntryRecord | null;
  legendaryGroup: EntryRecord | null;
  imageUrl: string | null;
};

/** The red tapered line between stat block sections. */
const Rule = () => (
  <div
    aria-hidden
    className="my-1.5 h-[3px] overflow-hidden bg-stat-block-rule [clip-path:polygon(0_0,100%_50%,0_100%)]"
  />
);

const Property = (props: { label: string; value: string | null }) =>
  props.value ? (
    <p>
      <b className="text-stat-block-heading">{props.label}</b>{" "}
      <TagText text={props.value} />
    </p>
  ) : null;

const CollapsibleSection = (props: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) => {
  const [isOpen, setIsOpen] = React.useState(props.defaultOpen ?? true);
  const contentId = React.useId();
  return (
    <section className="mt-2">
      <h3 className="mb-1 border-b border-stat-block-rule font-serif text-lg text-stat-block-heading [font-variant:small-caps]">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={contentId}
          className="flex w-full items-center gap-1 text-left [font-variant:inherit]"
          onClick={() => setIsOpen(!isOpen)}
        >
          <ChevronDown
            className={cn(
              "size-4 shrink-0 transition-transform",
              !isOpen && "-rotate-90",
            )}
          />
          {props.title}
        </button>
      </h3>
      {isOpen ? <div id={contentId}>{props.children}</div> : null}
    </section>
  );
};

const Spellcasting = (props: { spellcasting: EntryRecord }) => {
  const lines = getSpellcastingLines(props.spellcasting);
  return (
    <div className="flex flex-col gap-1">
      <NamedEntries
        name={props.spellcasting.name}
        entries={asArray(props.spellcasting.headerEntries)}
      />
      {lines.length > 0 ? (
        <div className="flex flex-col pl-3">
          {lines.map((line, index) => (
            <p key={index}>
              <TagText text={line} />
            </p>
          ))}
        </div>
      ) : null}
      <Entries entries={asArray(props.spellcasting.footerEntries)} />
    </div>
  );
};

const Features = (props: { items: unknown; spellcasting?: EntryRecord[] }) => (
  <div className="flex flex-col gap-2">
    {asArray(props.items).map((item, index) =>
      isRecord(item) ? (
        <NamedEntries
          key={index}
          name={item.name}
          entries={asArray(item.entries)}
        />
      ) : null,
    )}
    {props.spellcasting?.map((spellcasting, index) => (
      <Spellcasting key={`spellcasting-${index}`} spellcasting={spellcasting} />
    ))}
  </div>
);

const Section = (props: {
  title: string;
  intro?: unknown[];
  items: unknown;
  spellcasting?: EntryRecord[];
}) => {
  const items = asArray(props.items);
  if (items.length === 0 && !props.spellcasting?.length) return null;
  return (
    <CollapsibleSection title={props.title}>
      <div className="flex flex-col gap-2">
        {props.intro?.length ? <Entries entries={props.intro} /> : null}
        <Features items={items} spellcasting={props.spellcasting} />
      </div>
    </CollapsibleSection>
  );
};

const AbilityTable = (props: { monster: Monster }) => (
  <dl className="clear-both grid grid-cols-6 text-center">
    {getAbilityScores(props.monster).map(({ ability, score, special }) => (
      <div key={ability}>
        <dt className="font-bold text-stat-block-heading uppercase">
          {ability}
        </dt>
        <dd>
          {score !== null
            ? `${score} (${formatBonus(abilityModifier(score))})`
            : (special ?? "—")}
        </dd>
      </div>
    ))}
  </dl>
);

/** A monster stat block styled after the printed books. */
export const StatBlock = ({
  monster,
  fluff,
  legendaryGroup,
  imageUrl,
}: StatBlockProps): React.ReactElement => {
  const spellcasting = getSpellcastingBySection(monster);
  const proficiencyBonus = getProficiencyBonus(monster);
  const initiative = isRecord(monster.initiative) ? monster.initiative : null;
  const page = typeof monster.page === "number" ? ` p. ${monster.page}` : "";

  return (
    <article
      aria-label={`${monster.name} stat block`}
      className="flow-root bg-stat-block px-4 py-3 font-serif text-sm leading-snug text-stat-block-foreground"
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="float-right mb-2 ml-3 max-h-40 max-w-[35%] object-contain"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      ) : null}
      <h2 className="text-2xl leading-tight font-bold text-stat-block-heading [font-variant:small-caps]">
        {monster.name}
      </h2>
      <p className="italic">
        <TagText text={formatSubtitle(monster)} />
      </p>
      <Rule />
      <Property label="Armor Class" value={formatArmorClass(monster.ac)} />
      <Property label="Hit Points" value={formatHitPoints(monster.hp)} />
      <Property label="Speed" value={formatSpeed(monster.speed)} />
      {initiative?.advantageMode === "adv" ? (
        <Property label="Initiative" value="advantage on initiative rolls" />
      ) : null}
      <Rule />
      <AbilityTable monster={monster} />
      <Rule />
      <Property label="Saving Throws" value={formatSaves(monster.save)} />
      <Property label="Skills" value={formatSkills(monster.skill)} />
      <Property
        label="Damage Vulnerabilities"
        value={formatDamageList(monster.vulnerable, "vulnerable")}
      />
      <Property
        label="Damage Resistances"
        value={formatDamageList(monster.resist, "resist")}
      />
      <Property
        label="Damage Immunities"
        value={formatDamageList(monster.immune, "immune")}
      />
      <Property
        label="Condition Immunities"
        value={formatDamageList(monster.conditionImmune, "conditionImmune")}
      />
      <Property label="Senses" value={formatSenses(monster)} />
      <Property label="Languages" value={formatLanguages(monster.languages)} />
      <div className="flex flex-wrap justify-between gap-x-4">
        <Property label="Challenge" value={formatChallenge(monster)} />
        {proficiencyBonus !== null ? (
          <Property
            label="Proficiency Bonus"
            value={formatBonus(proficiencyBonus)}
          />
        ) : null}
      </div>
      <Rule />
      <div className="flex flex-col gap-2">
        <Features
          items={monster.trait}
          spellcasting={spellcasting.get("trait")}
        />
      </div>
      <Section
        title="Actions"
        intro={asArray(monster.actionHeader)}
        items={monster.action}
        spellcasting={spellcasting.get("action")}
      />
      <Section
        title="Bonus Actions"
        intro={asArray(monster.bonusHeader)}
        items={monster.bonus}
        spellcasting={spellcasting.get("bonus")}
      />
      <Section
        title="Reactions"
        intro={asArray(monster.reactionHeader)}
        items={monster.reaction}
        spellcasting={spellcasting.get("reaction")}
      />
      <Section
        title="Legendary Actions"
        intro={
          asArray(monster.legendary).length > 0
            ? getLegendaryHeader(monster)
            : []
        }
        items={monster.legendary}
        spellcasting={spellcasting.get("legendary")}
      />
      <Section
        title="Mythic Actions"
        intro={asArray(monster.mythicHeader)}
        items={monster.mythic}
      />
      {legendaryGroup && asArray(legendaryGroup.lairActions).length > 0 ? (
        <CollapsibleSection title="Lair Actions">
          <Entries entries={asArray(legendaryGroup.lairActions)} />
        </CollapsibleSection>
      ) : null}
      {legendaryGroup && asArray(legendaryGroup.regionalEffects).length > 0 ? (
        <CollapsibleSection title="Regional Effects">
          <Entries entries={asArray(legendaryGroup.regionalEffects)} />
        </CollapsibleSection>
      ) : null}
      {asArray(monster.variant).length > 0 ? (
        <Entries entries={asArray(monster.variant)} className="mt-2" />
      ) : null}
      {fluff && asArray(fluff.entries).length > 0 ? (
        <CollapsibleSection title="Lore" defaultOpen={false}>
          <Entries entries={asArray(fluff.entries)} />
        </CollapsibleSection>
      ) : null}
      <p className="mt-3 text-xs text-stat-block-foreground/70">
        Source: {monster.source}
        {page}
      </p>
    </article>
  );
};
