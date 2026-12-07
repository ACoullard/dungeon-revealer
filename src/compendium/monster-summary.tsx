import * as React from "react";
import { TagText } from "./tag-text";
import {
  abilityModifier,
  formatBonus,
  formatSubtitle,
  getAbilityScores,
  getMonsterSummary,
  type Monster,
} from "./monster-format";
import {
  formatChallenge2024,
  formatInitiative,
  formatSpeed2024,
  formatSubtitle2024,
} from "./monster-format-2024";

/** The key numbers of a stat block, compact enough for the token menu. */
export const MonsterSummary = (props: {
  monster: Monster;
  is2024: boolean;
}): React.ReactElement => {
  const { monster, is2024 } = props;
  const summary = getMonsterSummary(monster);
  const rows: Array<[string, string | null]> = is2024
    ? [
        ["AC", summary.armorClass],
        ["Init", formatInitiative(monster)],
        ["HP", summary.hitPoints],
        ["Speed", formatSpeed2024(monster.speed)],
        ["CR", formatChallenge2024(monster)],
      ]
    : [
        ["AC", summary.armorClass],
        ["HP", summary.hitPoints],
        ["Speed", summary.speed],
        ["CR", summary.challenge],
      ];
  return (
    <div className="flex flex-col gap-2 text-xs">
      <p className="text-muted-foreground italic">
        <TagText
          text={is2024 ? formatSubtitle2024(monster) : formatSubtitle(monster)}
        />
      </p>
      <dl className="grid grid-cols-[3rem_1fr] gap-x-2 gap-y-0.5">
        {rows.map(([label, value]) =>
          value ? (
            <React.Fragment key={label}>
              <dt className="font-medium">{label}</dt>
              <dd>
                <TagText text={value} />
              </dd>
            </React.Fragment>
          ) : null,
        )}
      </dl>
      <dl className="grid grid-cols-6 rounded-md border text-center">
        {getAbilityScores(monster).map(({ ability, score }) => (
          <div key={ability} className="py-1">
            <dt className="font-medium uppercase">{ability}</dt>
            <dd className="tabular-nums">
              {score === null ? "—" : formatBonus(abilityModifier(score))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
