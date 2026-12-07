import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Entries, NamedEntries } from "./entries";
import { asArray, isRecord, type EntryRecord } from "./entry-data";
import { TagText } from "./tag-text";
import { LegacyBadge } from "./legacy-badge";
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
import {
  formatChallenge2024,
  formatDamageList2024,
  formatGear,
  formatImmunities2024,
  formatInitiative,
  formatLanguages2024,
  formatSenses2024,
  formatSpeed2024,
  formatSubtitle2024,
  getAbilityRows,
  getLegendaryHeader2024,
} from "./monster-format-2024";

export type StatBlockProps = {
  monster: Monster;
  fluff: EntryRecord | null;
  legendaryGroup: EntryRecord | null;
  imageUrl: string | null;
  /** Lays the stat block out like the 2024 books. */
  is2024: boolean;
  /** Marks a 2014 creature while the 2024 rules are in use. */
  isLegacy?: boolean;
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

const Spellcasting = (props: {
  spellcasting: EntryRecord;
  is2024: boolean;
}) => {
  const lines = getSpellcastingLines(props.spellcasting, props.is2024);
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

const Features = (props: {
  items: unknown;
  spellcasting?: EntryRecord[];
  is2024: boolean;
}) => (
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
      <Spellcasting
        key={`spellcasting-${index}`}
        spellcasting={spellcasting}
        is2024={props.is2024}
      />
    ))}
  </div>
);

const Section = (props: {
  title: string;
  intro?: unknown[];
  items: unknown;
  spellcasting?: EntryRecord[];
  is2024: boolean;
}) => {
  const items = asArray(props.items);
  if (items.length === 0 && !props.spellcasting?.length) return null;
  return (
    <CollapsibleSection title={props.title}>
      <div className="flex flex-col gap-2">
        {props.intro?.length ? <Entries entries={props.intro} /> : null}
        <Features
          items={items}
          spellcasting={props.spellcasting}
          is2024={props.is2024}
        />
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

const ABILITY_LABELS: Record<string, string> = {
  str: "Str",
  dex: "Dex",
  con: "Con",
  int: "Int",
  wis: "Wis",
  cha: "Cha",
};

/** Physical abilities on top, mental below, with modifier and save columns. */
const AbilityTable2024 = (props: { monster: Monster }) => {
  const rows = getAbilityRows(props.monster);
  const columns = [0, 1, 2].map((column) => [rows[column], rows[column + 3]]);
  return (
    <div className="clear-both my-2 grid grid-cols-3 gap-2 text-center">
      {columns.map((column, index) => (
        <table
          key={index}
          className="w-full border-separate border-spacing-y-0.5"
        >
          <thead>
            <tr className="text-[0.65rem] text-stat-block-heading uppercase">
              <th>
                <span className="sr-only">Ability</span>
              </th>
              <th>
                <span className="sr-only">Score</span>
              </th>
              <th className="font-normal">Mod</th>
              <th className="font-normal">Save</th>
            </tr>
          </thead>
          <tbody>
            {column.map((row, rowIndex) => (
              <tr
                key={row.ability}
                className={cn(
                  rowIndex === 0
                    ? "bg-stat-block-inset"
                    : "bg-stat-block-inset/50",
                )}
              >
                <th
                  scope="row"
                  className="pl-1 text-left font-bold text-stat-block-heading"
                >
                  {ABILITY_LABELS[row.ability]}
                </th>
                <td>{row.score ?? "—"}</td>
                <td>{row.modifier ?? "—"}</td>
                <td>{row.save ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
};

const Header2014 = ({ monster }: { monster: Monster }) => {
  const proficiencyBonus = getProficiencyBonus(monster);
  const initiative = isRecord(monster.initiative) ? monster.initiative : null;
  return (
    <>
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
    </>
  );
};

const Header2024 = ({ monster }: { monster: Monster }) => (
  <>
    <div className="flex flex-wrap gap-x-6">
      <Property label="AC" value={formatArmorClass(monster.ac)} />
      <Property label="Initiative" value={formatInitiative(monster)} />
    </div>
    <Property label="HP" value={formatHitPoints(monster.hp)} />
    <Property label="Speed" value={formatSpeed2024(monster.speed)} />
    <AbilityTable2024 monster={monster} />
    <Property label="Skills" value={formatSkills(monster.skill)} />
    <Property
      label="Vulnerabilities"
      value={formatDamageList2024(monster.vulnerable, "vulnerable")}
    />
    <Property
      label="Resistances"
      value={formatDamageList2024(monster.resist, "resist")}
    />
    <Property label="Immunities" value={formatImmunities2024(monster)} />
    <Property label="Gear" value={formatGear(monster.gear)} />
    <Property label="Senses" value={formatSenses2024(monster)} />
    <Property
      label="Languages"
      value={formatLanguages2024(monster.languages)}
    />
    <Property label="CR" value={formatChallenge2024(monster)} />
  </>
);

/** A monster stat block styled after the printed books of its edition. */
export const StatBlock = ({
  monster,
  fluff,
  legendaryGroup,
  imageUrl,
  is2024,
  isLegacy = false,
}: StatBlockProps): React.ReactElement => {
  const spellcasting = getSpellcastingBySection(monster);
  const page = typeof monster.page === "number" ? ` p. ${monster.page}` : "";
  const hasLegendaryActions = asArray(monster.legendary).length > 0;

  return (
    <article
      aria-label={`${monster.name} stat block`}
      className="flow-root bg-stat-block px-4 py-3 font-serif text-sm leading-snug text-stat-block-foreground"
    >
      {imageUrl ? (
        <img
          key={imageUrl}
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
      <div className="flex flex-wrap items-center gap-x-2">
        <h2 className="text-2xl leading-tight font-bold text-stat-block-heading [font-variant:small-caps]">
          {monster.name}
        </h2>
        {isLegacy ? (
          <LegacyBadge className="border-stat-block-rule font-sans text-stat-block-heading" />
        ) : null}
      </div>
      <p className="italic">
        <TagText
          text={is2024 ? formatSubtitle2024(monster) : formatSubtitle(monster)}
        />
      </p>
      <Rule />
      {is2024 ? (
        <Header2024 monster={monster} />
      ) : (
        <Header2014 monster={monster} />
      )}
      {is2024 ? (
        <Section
          title="Traits"
          items={monster.trait}
          spellcasting={spellcasting.get("trait")}
          is2024
        />
      ) : (
        <>
          <Rule />
          <Features
            items={monster.trait}
            spellcasting={spellcasting.get("trait")}
            is2024={false}
          />
        </>
      )}
      <Section
        title="Actions"
        intro={asArray(monster.actionHeader)}
        items={monster.action}
        spellcasting={spellcasting.get("action")}
        is2024={is2024}
      />
      <Section
        title="Bonus Actions"
        intro={asArray(monster.bonusHeader)}
        items={monster.bonus}
        spellcasting={spellcasting.get("bonus")}
        is2024={is2024}
      />
      <Section
        title="Reactions"
        intro={asArray(monster.reactionHeader)}
        items={monster.reaction}
        spellcasting={spellcasting.get("reaction")}
        is2024={is2024}
      />
      <Section
        title="Legendary Actions"
        intro={
          !hasLegendaryActions
            ? []
            : is2024
              ? getLegendaryHeader2024(monster)
              : getLegendaryHeader(monster)
        }
        items={monster.legendary}
        spellcasting={spellcasting.get("legendary")}
        is2024={is2024}
      />
      <Section
        title="Mythic Actions"
        intro={asArray(monster.mythicHeader)}
        items={monster.mythic}
        is2024={is2024}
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
