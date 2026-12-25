import * as React from "react";
import {
  graphql,
  usePaginationFragment,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { Search, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { IconButton } from "@/components/icon-button";
import { ErrorBoundary } from "./error-boundary";
import { useQueryReference } from "./relay-utilities";
import { useTokenImageUpload } from "./dm-area/token-image-upload";
import { tokenImagePicker_TokenImagesFragment$key } from "./__generated__/tokenImagePicker_TokenImagesFragment.graphql";
import { tokenImagePicker_TokenImagesQuery } from "./__generated__/tokenImagePicker_TokenImagesQuery.graphql";

const TokenImagesFragment = graphql`
  fragment tokenImagePicker_TokenImagesFragment on Query
  @argumentDefinitions(
    count: { type: "Int", defaultValue: 12 }
    cursor: { type: "String" }
    titleFilter: { type: "String" }
  )
  @refetchable(queryName: "tokenImagePicker_MoreTokenImagesQuery") {
    tokenImages(first: $count, after: $cursor, titleFilter: $titleFilter)
      @connection(key: "tokenImagePicker_tokenImages") {
      __id
      edges {
        node {
          id
          title
          url
        }
      }
      pageInfo {
        hasNextPage
      }
    }
  }
`;

const TokenImagesQuery = graphql`
  query tokenImagePicker_TokenImagesQuery($count: Int, $titleFilter: String) {
    ...tokenImagePicker_TokenImagesFragment
      @arguments(count: $count, titleFilter: $titleFilter)
  }
`;

const TokenImageList = (props: {
  data: tokenImagePicker_TokenImagesFragment$key;
  onSelect: (tokenImageId: string) => void;
  onSelectFile: (file: File, connection: string) => void;
}) => {
  const pagination = usePaginationFragment(TokenImagesFragment, props.data);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const edges = pagination.data.tokenImages?.edges ?? [];

  return (
    <>
      <div
        className="grid h-52 grid-cols-4 content-start gap-2 overflow-y-auto"
        onScroll={(ev) => {
          const element = ev.currentTarget;
          if (
            element.offsetHeight + element.scrollTop >=
              0.95 * element.scrollHeight &&
            pagination.hasNext &&
            !pagination.isLoadingNext
          ) {
            pagination.loadNext(16);
          }
        }}
      >
        {edges.length === 0 ? (
          <p className="col-span-4 py-8 text-center text-xs text-muted-foreground">
            No token images found.
          </p>
        ) : null}
        {edges.map((edge) => (
          <button
            key={edge.node.id}
            type="button"
            className="flex flex-col items-center gap-1 rounded-md p-1 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => props.onSelect(edge.node.id)}
          >
            <img
              className="size-12 rounded-full object-cover"
              src={edge.node.url}
              alt=""
            />
            <span className="w-full truncate text-xs">{edge.node.title}</span>
          </button>
        ))}
      </div>
      <input
        hidden
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(ev) => {
          const file = ev.target.files?.[0];
          ev.target.value = "";
          const connection = pagination.data.tokenImages?.__id;
          if (file && connection) {
            props.onSelectFile(file, connection);
          }
        }}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          inputRef.current?.click();
        }}
      >
        <Upload /> Upload new image
      </Button>
    </>
  );
};

const TokenImageResults = (props: {
  queryReference: PreloadedQuery<tokenImagePicker_TokenImagesQuery>;
  onSelect: (tokenImageId: string) => void;
  onSelectFile: (file: File, connection: string) => void;
}) => {
  const data = usePreloadedQuery<tokenImagePicker_TokenImagesQuery>(
    TokenImagesQuery,
    props.queryReference,
  );

  return (
    <TokenImageList
      data={data}
      onSelect={props.onSelect}
      onSelectFile={props.onSelectFile}
    />
  );
};

/** Picks a token image from the library or uploads (and crops) a new one. */
export const TokenImagePicker = (props: {
  value: string | null;
  onChange: (tokenImageId: string | null) => void;
}): React.ReactElement => {
  const [cropperNode, selectFile] = useTokenImageUpload();
  const [isOpen, setIsOpen] = React.useState(false);
  const [titleFilter, setTitleFilter] = React.useState("");
  const [queryReference] = useQueryReference<tokenImagePicker_TokenImagesQuery>(
    TokenImagesQuery,
    isOpen
      ? { count: 12, titleFilter: titleFilter === "" ? null : titleFilter }
      : null,
  );

  const select = (tokenImageId: string) => {
    setIsOpen(false);
    props.onChange(tokenImageId);
  };

  return (
    <div className="flex gap-2">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button size="xs" variant="outline">
            {props.value ? "Change" : "Add"}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          className="flex w-96 flex-col gap-3"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Filter token images"
              placeholder="Filter"
              className="h-8 px-8"
              value={titleFilter}
              onChange={(ev) => setTitleFilter(ev.target.value)}
            />
            {titleFilter !== "" ? (
              <IconButton
                label="Clear filter"
                size="icon-xs"
                className="absolute top-1/2 right-1 -translate-y-1/2"
                onClick={() => setTitleFilter("")}
              >
                <X />
              </IconButton>
            ) : null}
          </div>
          <ErrorBoundary fallback={null}>
            <React.Suspense fallback={<div className="h-52" />}>
              {queryReference ? (
                <TokenImageResults
                  queryReference={queryReference}
                  onSelect={select}
                  onSelectFile={(file, connection) => {
                    setIsOpen(false);
                    selectFile(file, [connection], ({ tokenImageId }) =>
                      props.onChange(tokenImageId),
                    );
                  }}
                />
              ) : (
                <div className="h-52" />
              )}
            </React.Suspense>
          </ErrorBoundary>
        </PopoverContent>
      </Popover>
      {props.value ? (
        <Button size="xs" variant="ghost" onClick={() => props.onChange(null)}>
          Remove
        </Button>
      ) : null}
      {cropperNode}
    </div>
  );
};
