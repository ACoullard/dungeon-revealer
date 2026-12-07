import * as React from "react";
import { graphql, useLazyLoadQuery } from "react-relay";
import { StatBlock } from "./stat-block";
import { parseMonster, parseOptionalEntity } from "./monster-format";
import { useCompendiumEdition } from "./compendium-edition";
import type { monsterStatBlockQuery } from "./__generated__/monsterStatBlockQuery.graphql";

const MonsterStatBlockQuery = graphql`
  query monsterStatBlockQuery($uid: String!, $edition: CompendiumEdition) {
    compendiumActiveEdition(edition: $edition)
    compendiumMonster(uid: $uid, edition: $edition) {
      id
      name
      edition
      imageUrl
      data
      fluff
      legendaryGroup
    }
  }
`;

const useMonsterQuery = (uid: string) => {
  const [edition] = useCompendiumEdition();
  return useLazyLoadQuery<monsterStatBlockQuery>(
    MonsterStatBlockQuery,
    { uid, edition },
    { fetchPolicy: "store-or-network" },
  );
};

export const MonsterName = (props: { uid: string }): React.ReactElement => (
  <>{useMonsterQuery(props.uid).compendiumMonster?.name ?? "Stat Block"}</>
);

/** Loads and renders the stat block of a compendium monster by its uid. */
export const MonsterStatBlock = (props: {
  uid: string;
  className?: string;
}): React.ReactElement => {
  const { compendiumMonster: monster, compendiumActiveEdition } =
    useMonsterQuery(props.uid);
  const parsed = React.useMemo(
    () =>
      monster
        ? {
            monster: parseMonster(monster.data),
            fluff: parseOptionalEntity(monster.fluff),
            legendaryGroup: parseOptionalEntity(monster.legendaryGroup),
          }
        : null,
    [monster],
  );

  if (!monster || !parsed) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This monster is not in the compendium. Its dataset may have been
        removed.
      </p>
    );
  }
  return (
    <div className={props.className}>
      <StatBlock
        monster={parsed.monster}
        fluff={parsed.fluff}
        legendaryGroup={parsed.legendaryGroup}
        imageUrl={monster.imageUrl ?? null}
        is2024={monster.edition === "RULES_2024"}
        isLegacy={
          compendiumActiveEdition === "RULES_2024" &&
          monster.edition === "RULES_2014"
        }
      />
    </div>
  );
};
