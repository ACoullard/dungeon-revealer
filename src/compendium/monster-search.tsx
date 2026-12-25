import * as React from "react";
import {
  graphql,
  usePaginationFragment,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IconButton } from "@/components/icon-button";
import {
  SelectableList,
  SelectableListItem,
} from "@/components/selectable-list";
import { ErrorBoundary } from "../error-boundary";
import { useQueryReference } from "../relay-utilities";
import { useCompendiumEdition } from "./compendium-edition";
import { LegacyBadge } from "./legacy-badge";
import type { monsterSearch_MonstersFragment$key } from "./__generated__/monsterSearch_MonstersFragment.graphql";
import type {
  monsterSearchQuery,
  CompendiumMonsterFilter,
} from "./__generated__/monsterSearchQuery.graphql";

const MonstersFragment = graphql`
  fragment monsterSearch_MonstersFragment on Query
  @argumentDefinitions(
    count: { type: "Int", defaultValue: 50 }
    cursor: { type: "String" }
    filter: { type: "CompendiumMonsterFilter" }
    edition: { type: "CompendiumEdition" }
  )
  @refetchable(queryName: "monsterSearch_MoreMonstersQuery") {
    compendiumMonsters(
      first: $count
      after: $cursor
      filter: $filter
      edition: $edition
    ) @connection(key: "monsterSearch_compendiumMonsters") {
      edges {
        node {
          id
          uid
          name
          source
          edition
          cr
          type
          size
          tokenUrl
        }
      }
    }
  }
`;

const MonsterSearchQuery = graphql`
  query monsterSearchQuery(
    $filter: CompendiumMonsterFilter
    $edition: CompendiumEdition
  ) {
    ...monsterSearch_MonstersFragment
      @arguments(filter: $filter, edition: $edition)
    compendiumActiveEdition(edition: $edition)
    compendiumMonsterFilterOptions(edition: $edition) {
      types
      sources
    }
  }
`;

export type SelectedMonster = {
  uid: string;
  name: string;
  size?: string | null;
  tokenUrl?: string | null;
};

type WrapItem = (
  monster: SelectedMonster,
  item: React.ReactElement,
) => React.ReactElement;

const CR_OPTIONS: Array<[label: string, value: number]> = [
  ["0", 0],
  ["1/8", 0.125],
  ["1/4", 0.25],
  ["1/2", 0.5],
  ...Array.from({ length: 30 }, (_, index): [string, number] => [
    String(index + 1),
    index + 1,
  ]),
];

const ANY = "any";

type Filter = {
  name: string;
  crMin: string;
  crMax: string;
  type: string;
  source: string;
};

const emptyFilter: Filter = {
  name: "",
  crMin: ANY,
  crMax: ANY,
  type: ANY,
  source: ANY,
};

const toQueryFilter = (filter: Filter): CompendiumMonsterFilter => ({
  name: filter.name.trim() || null,
  crMin: filter.crMin === ANY ? null : Number(filter.crMin),
  crMax: filter.crMax === ANY ? null : Number(filter.crMax),
  type: filter.type === ANY ? null : filter.type,
  source: filter.source === ANY ? null : filter.source,
});

const FilterSelect = (props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[label: string, value: string]>;
}) => (
  <Select value={props.value} onValueChange={props.onChange}>
    <SelectTrigger size="sm" aria-label={props.label} className="w-full">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value={ANY}>{props.label}: any</SelectItem>
      {props.options.map(([label, value]) => (
        <SelectItem key={value} value={value}>
          {label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

const MonsterList = (props: {
  data: monsterSearch_MonstersFragment$key;
  /** Marks 2014 creatures; set while the 2024 rules are in use. */
  showLegacyBadges: boolean;
  selectedUid: string | null;
  onSelect: (monster: SelectedMonster) => void;
  onActivate?: (monster: SelectedMonster) => void;
  wrapItem?: WrapItem;
  emptyMessage: React.ReactNode;
}) => {
  const pagination = usePaginationFragment(MonstersFragment, props.data);
  const edges = pagination.data.compendiumMonsters.edges;

  if (edges.length === 0) {
    return (
      <div className="flex-1 px-4 py-8 text-center text-sm text-muted-foreground">
        {props.emptyMessage}
      </div>
    );
  }

  return (
    <SelectableList
      aria-label="Monsters"
      onScroll={(event) => {
        const element = event.currentTarget;
        if (
          element.offsetHeight + element.scrollTop >=
            0.9 * element.scrollHeight &&
          pagination.hasNext &&
          !pagination.isLoadingNext
        ) {
          pagination.loadNext(50);
        }
      }}
    >
      {edges.map(({ node }) => {
        const item = (
          <SelectableListItem
            isActive={node.uid === props.selectedUid}
            onClick={() => props.onSelect(node)}
            onDoubleClick={() => props.onActivate?.(node)}
          >
            {node.tokenUrl ? (
              <img
                src={node.tokenUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="size-8 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span className="size-8 shrink-0 rounded-full bg-muted" />
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate">{node.name}</span>
                {props.showLegacyBadges && node.edition === "RULES_2014" ? (
                  <LegacyBadge />
                ) : null}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {[node.cr ? `CR ${node.cr}` : null, node.type, node.source]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </SelectableListItem>
        );
        return (
          <React.Fragment key={node.id}>
            {props.wrapItem ? props.wrapItem(node, item) : item}
          </React.Fragment>
        );
      })}
    </SelectableList>
  );
};

const MonsterResults = (props: {
  queryReference: PreloadedQuery<monsterSearchQuery>;
  filter: Filter;
  setFilter: React.Dispatch<React.SetStateAction<Filter>>;
  selectedUid: string | null;
  onSelect: (monster: SelectedMonster) => void;
  onActivate?: (monster: SelectedMonster) => void;
  wrapItem?: WrapItem;
  emptyMessage: React.ReactNode;
}) => {
  const data = usePreloadedQuery<monsterSearchQuery>(
    MonsterSearchQuery,
    props.queryReference,
  );
  const options = data.compendiumMonsterFilterOptions;
  const update = (changes: Partial<Filter>) =>
    props.setFilter((filter) => ({ ...filter, ...changes }));

  return (
    <>
      <div className="grid grid-cols-2 gap-2 px-3">
        <FilterSelect
          label="CR from"
          value={props.filter.crMin}
          onChange={(crMin) => update({ crMin })}
          options={CR_OPTIONS.map(([label, value]) => [label, String(value)])}
        />
        <FilterSelect
          label="CR to"
          value={props.filter.crMax}
          onChange={(crMax) => update({ crMax })}
          options={CR_OPTIONS.map(([label, value]) => [label, String(value)])}
        />
        <FilterSelect
          label="Type"
          value={props.filter.type}
          onChange={(type) => update({ type })}
          options={options.types.map((type) => [type, type])}
        />
        <FilterSelect
          label="Source"
          value={props.filter.source}
          onChange={(source) => update({ source })}
          options={options.sources.map((source) => [source, source])}
        />
      </div>
      <MonsterList
        data={data}
        showLegacyBadges={data.compendiumActiveEdition === "RULES_2024"}
        selectedUid={props.selectedUid}
        onSelect={props.onSelect}
        onActivate={props.onActivate}
        wrapItem={props.wrapItem}
        emptyMessage={props.emptyMessage}
      />
    </>
  );
};

/** A filterable, scrolling list of compendium monsters. */
export const MonsterSearch = (props: {
  selectedUid: string | null;
  onSelect: (monster: SelectedMonster) => void;
  /** Called on double click. */
  onActivate?: (monster: SelectedMonster) => void;
  /** Wraps the list item of a monster, e.g. in a context menu. */
  wrapItem?: WrapItem;
  /** Change to reload the results, e.g. after an import. */
  fetchKey?: number;
  emptyMessage?: React.ReactNode;
  /** Search text to start with, e.g. the title of the token being linked. */
  initialName?: string;
}): React.ReactElement => {
  const [filter, setFilter] = React.useState(() => ({
    ...emptyFilter,
    name: props.initialName ?? "",
  }));
  const [edition] = useCompendiumEdition();
  const [queryReference] = useQueryReference<monsterSearchQuery>(
    MonsterSearchQuery,
    { filter: toQueryFilter(filter), edition },
    { fetchKey: props.fetchKey },
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative px-3">
        <Search className="pointer-events-none absolute top-1/2 left-5.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Search monsters"
          placeholder="Search monsters"
          className="px-8"
          value={filter.name}
          onChange={(event) =>
            setFilter((filter) => ({ ...filter, name: event.target.value }))
          }
          onKeyDown={(event) => {
            if (event.key === "Escape" && filter.name !== "") {
              event.stopPropagation();
              setFilter((filter) => ({ ...filter, name: "" }));
            }
          }}
        />
        {filter.name !== "" ? (
          <IconButton
            label="Clear search"
            size="icon-xs"
            className="absolute top-1/2 right-4 -translate-y-1/2"
            onClick={() => setFilter((filter) => ({ ...filter, name: "" }))}
          >
            <X />
          </IconButton>
        ) : null}
      </div>
      <ErrorBoundary
        fallback={
          <p className="px-4 text-sm text-destructive">
            The monsters could not be loaded.
          </p>
        }
      >
        <React.Suspense fallback={<div className="flex-1" />}>
          {queryReference ? (
            <MonsterResults
              queryReference={queryReference}
              filter={filter}
              setFilter={setFilter}
              selectedUid={props.selectedUid}
              onSelect={props.onSelect}
              onActivate={props.onActivate}
              wrapItem={props.wrapItem}
              emptyMessage={props.emptyMessage ?? "No monsters found."}
            />
          ) : (
            <div className="flex-1" />
          )}
        </React.Suspense>
      </ErrorBoundary>
    </div>
  );
};
