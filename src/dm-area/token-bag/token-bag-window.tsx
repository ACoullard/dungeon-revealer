import * as React from "react";
import { graphql, useLazyLoadQuery } from "react-relay";
import { Backpack, Crosshair, MapPin, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/icon-button";
import { cn } from "@/lib/utils";
import { DraggableWindow } from "../../draggable-window";
import { ErrorBoundary } from "../../error-boundary";
import { useRequiredContext } from "../../hooks/use-required-context";
import { TokenStampContext } from "../../map-tools/token-stamp";
import { useTokenSelectionActions } from "../../shared-token-state";
import type { MapControlInterface } from "../../map-engine/map-control";
import { TokenBagContext } from "./token-bag-context";
import { TOKEN_BAG_ITEM_DRAG_TYPE } from "./token-bag-drop-target";
import type {
  tokenBagWindowItemsQuery,
  tokenBagWindowItemsQuery$data,
} from "./__generated__/tokenBagWindowItemsQuery.graphql";
import { usePlaceTokenBagItem } from "./use-place-token-bag-item";

type TokenBagItem = tokenBagWindowItemsQuery$data["tokenBagItems"][number];

const TokenBagItemsQuery = graphql`
  query tokenBagWindowItemsQuery($titleFilter: String) @live {
    tokenBagItems(titleFilter: $titleFilter) {
      id
      kind
      title
      label
      color
      sizeInCells
      tokenImage {
        id
        url
      }
      placements {
        mapId
        mapTitle
        tokenId
      }
    }
  }
`;

export const TokenBagItemAvatar = (props: {
  label: string;
  color: string;
  imageUrl: string | null;
}) =>
  props.imageUrl ? (
    <img
      src={props.imageUrl}
      alt=""
      className="size-8 shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-semibold text-white [text-shadow:0_0_2px_black]"
      style={{ backgroundColor: props.color }}
    >
      {props.label.slice(0, 3)}
    </span>
  );

/** The DM's Token Bag: stamps copies of templates and takes unique tokens out onto the map. */
export const TokenBagWindow = (props: {
  mapId: string;
  controlRef: React.RefObject<MapControlInterface | null>;
}): React.ReactElement => {
  const { setIsOpen, setEditor } = useRequiredContext(TokenBagContext);
  const { setStamp } = useRequiredContext(TokenStampContext);
  const [filter, setFilter] = React.useState("");
  const titleFilter = React.useDeferredValue(filter);

  return (
    <DraggableWindow
      initialRect={{
        x: 80,
        y: 80,
        width: 340,
        height: Math.min(520, window.innerHeight - 220),
      }}
      headerLeftContent={<Backpack className="ml-1 size-4" />}
      headerContent="Token Bag"
      onKeyDown={(ev) => ev.stopPropagation()}
      close={() => {
        setStamp(null);
        setIsOpen(false);
      }}
      bodyContent={
        <div className="flex h-full flex-col">
          <div className="flex gap-2 border-b p-2">
            <Input
              aria-label="Filter Token Bag"
              placeholder="Filter"
              className="h-8"
              value={filter}
              onChange={(ev) => setFilter(ev.target.value)}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus /> New
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() =>
                    setEditor({ type: "create", kind: "TEMPLATE" })
                  }
                >
                  Template
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setEditor({ type: "create", kind: "UNIQUE" })}
                >
                  Unique token
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <ErrorBoundary
              fallback={
                <p className="p-2 text-sm text-destructive">
                  Could not load the Token Bag.
                </p>
              }
            >
              <React.Suspense fallback={null}>
                <TokenBagItemList
                  titleFilter={titleFilter}
                  mapId={props.mapId}
                  controlRef={props.controlRef}
                />
              </React.Suspense>
            </ErrorBoundary>
          </div>
        </div>
      }
    />
  );
};

const TokenBagItemList = (props: {
  titleFilter: string;
  mapId: string;
  controlRef: React.RefObject<MapControlInterface | null>;
}) => {
  const data = useLazyLoadQuery<tokenBagWindowItemsQuery>(
    TokenBagItemsQuery,
    { titleFilter: props.titleFilter || null },
    { fetchPolicy: "store-and-network" },
  );
  const templates = data.tokenBagItems.filter(
    (item) => item.kind === "TEMPLATE",
  );
  const uniques = data.tokenBagItems.filter((item) => item.kind === "UNIQUE");

  return (
    <div className="flex flex-col gap-3">
      <TokenBagSection
        title="Templates"
        hint="Click a template, then click the map to stamp copies."
        emptyText="No templates yet."
      >
        {templates.map((item) => (
          <TemplateRow key={item.id} item={item} mapId={props.mapId} />
        ))}
      </TokenBagSection>
      <TokenBagSection
        title="Unique tokens"
        hint="Drag a unique token onto the map. Its name, label, color, image and notes are the same on every map."
        emptyText="No unique tokens yet."
      >
        {uniques.map((item) => (
          <UniqueRow
            key={item.id}
            item={item}
            mapId={props.mapId}
            controlRef={props.controlRef}
          />
        ))}
      </TokenBagSection>
    </div>
  );
};

const TokenBagSection = (props: {
  title: string;
  hint: string;
  emptyText: string;
  children: React.ReactNode[];
}) => {
  const titleId = React.useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-1">
      <h3 id={titleId} className="px-1 text-xs font-semibold uppercase">
        {props.title}
      </h3>
      <p className="px-1 text-xs text-muted-foreground">{props.hint}</p>
      {props.children.length ? (
        <ul className="flex flex-col gap-0.5">{props.children}</ul>
      ) : (
        <p className="px-1 py-2 text-sm text-muted-foreground">
          {props.emptyText}
        </p>
      )}
    </section>
  );
};

const TemplateRow = (props: { item: TokenBagItem; mapId: string }) => {
  const { item } = props;
  const { setEditor } = useRequiredContext(TokenBagContext);
  const { stamp, setStamp } = useRequiredContext(TokenStampContext);
  const isArmed = stamp?.bagItemId === item.id;
  const copiesOnMap = item.placements.filter(
    (placement) => placement.mapId === props.mapId,
  ).length;

  return (
    <li
      className={cn(
        "flex items-center gap-1 rounded-md pr-1 hover:bg-accent/60",
        isArmed && "bg-accent ring-1 ring-primary",
      )}
    >
      <button
        type="button"
        aria-pressed={isArmed}
        className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
        onClick={() =>
          setStamp(
            isArmed
              ? null
              : {
                  bagItemId: item.id,
                  title: item.title,
                  color: item.color,
                  sizeInCells: item.sizeInCells,
                },
          )
        }
      >
        <TokenBagItemAvatar
          label={item.label}
          color={item.color}
          imageUrl={item.tokenImage?.url ?? null}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {item.title}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {copiesOnMap === 0
              ? "No copies on this map"
              : `${copiesOnMap} on this map`}
          </span>
        </span>
      </button>
      <IconButton
        label={`Edit ${item.title}`}
        onClick={() => setEditor({ type: "edit", id: item.id })}
      >
        <Pencil />
      </IconButton>
    </li>
  );
};

const UniqueRow = (props: {
  item: TokenBagItem;
  mapId: string;
  controlRef: React.RefObject<MapControlInterface | null>;
}) => {
  const { item } = props;
  const { setEditor } = useRequiredContext(TokenBagContext);
  const selection = useTokenSelectionActions();
  const place = usePlaceTokenBagItem();
  const placementOnMap = item.placements.find(
    (placement) => placement.mapId === props.mapId,
  );
  const mapTitles = item.placements.map((placement) => placement.mapTitle);

  const placeInView = () => {
    const control = props.controlRef.current;
    if (!control) {
      return;
    }
    const [x, y] = control.getViewCenter();
    place({ id: item.id, mapId: props.mapId, x, y }, (mapTokenId) =>
      selection?.select(mapTokenId),
    );
  };

  return (
    <li
      draggable
      className="flex cursor-grab items-center gap-1 rounded-md pr-1 hover:bg-accent/60 active:cursor-grabbing"
      onDragStart={(ev) => {
        ev.dataTransfer.setData(TOKEN_BAG_ITEM_DRAG_TYPE, item.id);
        ev.dataTransfer.effectAllowed = "copyMove";
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5">
        <TokenBagItemAvatar
          label={item.label}
          color={item.color}
          imageUrl={item.tokenImage?.url ?? null}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {item.title}
          </span>
          <span
            className="block truncate text-xs text-muted-foreground"
            title={mapTitles.join(", ")}
          >
            {mapTitles.length === 0
              ? "In the bag"
              : `On ${mapTitles.join(", ")}`}
          </span>
        </span>
      </div>
      {placementOnMap ? (
        <IconButton
          label={`Select ${item.title} on the map`}
          onClick={() => selection?.select(placementOnMap.tokenId)}
        >
          <Crosshair />
        </IconButton>
      ) : (
        <IconButton
          label={`Place ${item.title} on this map`}
          onClick={placeInView}
        >
          <MapPin />
        </IconButton>
      )}
      <IconButton
        label={`Edit ${item.title}`}
        onClick={() => setEditor({ type: "edit", id: item.id })}
      >
        <Pencil />
      </IconButton>
    </li>
  );
};
