import * as React from "react";
import { graphql, useLazyLoadQuery } from "react-relay";
import { StatBlock } from "./stat-block";
import { parseMonster, parseOptionalEntity } from "./monster-format";
import type { monsterStatBlockQuery } from "./__generated__/monsterStatBlockQuery.graphql";

const MonsterStatBlockQuery = graphql`
  query monsterStatBlockQuery($uid: String!) {
    compendiumMonster(uid: $uid) {
      id
      name
      imageUrl
      data
      fluff
      legendaryGroup
    }
  }
`;

const useMonster = (uid: string) =>
  useLazyLoadQuery<monsterStatBlockQuery>(
    MonsterStatBlockQuery,
    { uid },
    { fetchPolicy: "store-or-network" },
  ).compendiumMonster;

export const MonsterName = (props: { uid: string }): React.ReactElement => (
  <>{useMonster(props.uid)?.name ?? "Stat Block"}</>
);

/** Loads and renders the stat block of a compendium monster by its uid. */
export const MonsterStatBlock = (props: {
  uid: string;
  className?: string;
}): React.ReactElement => {
  const monster = useMonster(props.uid);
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
      />
    </div>
  );
};
