import * as React from "react";
import {
  graphql,
  useFragment,
  useMutation,
  usePaginationFragment,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { ConnectionHandler } from "relay-runtime";
import { Check, MapIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SelectableList,
  SelectableListItem,
} from "@/components/selectable-list";
import { ErrorBoundary } from "../error-boundary";
import { useAsyncMutation, useQueryReference } from "../relay-utilities";
import { generateSHA256FileHash } from "../crypto";
import { useSelectFileDialog } from "../hooks/use-select-file-dialog";
import { useConfirmationDialog } from "../hooks/use-confirmation-dialog";
import { useInvokeOnScrollEnd } from "../hooks/use-invoke-on-scroll-end";
import { selectMapModal_MapsQuery } from "./__generated__/selectMapModal_MapsQuery.graphql";
import { selectMapModal_MapCreateMutation } from "./__generated__/selectMapModal_MapCreateMutation.graphql";
import { selectMapModal_MapImageRequestUploadMutation } from "./__generated__/selectMapModal_MapImageRequestUploadMutation.graphql";
import { selectMapModal_MapDeleteMutation } from "./__generated__/selectMapModal_MapDeleteMutation.graphql";
import { selectMapModal_MapUpdateTitleMutation } from "./__generated__/selectMapModal_MapUpdateTitleMutation.graphql";
import { selectMapModal_MapList_MapsFragment$key } from "./__generated__/selectMapModal_MapList_MapsFragment.graphql";
import { selectMapModal_ActiveMap_MapFragment$key } from "./__generated__/selectMapModal_ActiveMap_MapFragment.graphql";
import { selectMapModal_ActiveMapQuery } from "./__generated__/selectMapModal_ActiveMapQuery.graphql";

type ModalStates =
  | { type: "CREATE_MAP"; file: File }
  | { type: "EDIT_TITLE"; mapId: string; title: string };

type SelectMapModalProps = {
  closeModal: () => void;
  setLoadedMapId: (id: string) => void;
  liveMapId: null | string;
  loadedMapId: null | string;
  canClose: boolean;
};

const SelectMapModal_MapsQuery = graphql`
  query selectMapModal_MapsQuery($titleNeedle: String!) {
    ...selectMapModal_MapList_MapsFragment @arguments(titleNeedle: $titleNeedle)
  }
`;

const SelectMapModal_MapImageRequestUploadMutation = graphql`
  mutation selectMapModal_MapImageRequestUploadMutation(
    $input: MapImageRequestUploadInput!
  ) {
    mapImageRequestUpload(input: $input) {
      id
      uploadUrl
    }
  }
`;

const SelectMapModal_MapCreateMutation = graphql`
  mutation selectMapModal_MapCreateMutation($input: MapCreateInput!) {
    mapCreate(input: $input) {
      ... on MapCreateSuccess {
        __typename
        createdMap {
          id
          title
          mapImageUrl
        }
      }
      ... on MapCreateError {
        __typename
        reason
      }
    }
  }
`;

const SelectMapModal_MapDeleteMutation = graphql`
  mutation selectMapModal_MapDeleteMutation($input: MapDeleteInput!) {
    mapDelete(input: $input)
  }
`;

const SelectMapModal_MapUpdateTitleMutation = graphql`
  mutation selectMapModal_MapUpdateTitleMutation($input: MapUpdateTitleInput!) {
    mapUpdateTitle(input: $input) {
      updatedMap {
        id
        title
      }
    }
  }
`;

const SelectMapModal_MapList_MapsFragment = graphql`
  fragment selectMapModal_MapList_MapsFragment on Query
  @argumentDefinitions(
    first: { type: "Int", defaultValue: 20 }
    after: { type: "String" }
    titleNeedle: { type: "String!" }
  )
  @refetchable(queryName: "selectMapModal_MapList_MoreMapsQuery") {
    maps(first: $first, after: $after, titleNeedle: $titleNeedle)
      @connection(key: "selectMapModal_MapList_maps") {
      __id
      edges {
        node {
          id
          title
          mapImageUrl
        }
      }
    }
  }
`;

const CreateNewMapButton = (props: {
  onSelectFile: (file: File) => void;
}): React.ReactElement => {
  const [reactTreeNode, showFileDialog] = useSelectFileDialog(
    props.onSelectFile,
  );
  return (
    <>
      <Button className="w-full" onClick={showFileDialog}>
        <Plus /> Create New Map
      </Button>
      {reactTreeNode}
    </>
  );
};

const MapList = (props: {
  activeMapId: string | null;
  liveMapId: string | null;
  setActiveMapId: (mapId: string) => void;
  maps: selectMapModal_MapList_MapsFragment$key;
  reportMapsConnectionId: (mapsConnectionId: string) => void;
}): React.ReactElement => {
  const { data, isLoadingNext, hasNext, loadNext } = usePaginationFragment(
    SelectMapModal_MapList_MapsFragment,
    props.maps,
  );
  const onScroll = useInvokeOnScrollEnd(() => {
    if (isLoadingNext || !hasNext) {
      return;
    }
    loadNext(20);
  });

  React.useEffect(() => props.reportMapsConnectionId(data.maps.__id));

  return (
    <SelectableList className="py-0" onScroll={onScroll}>
      {data.maps.edges.map((item) => (
        <SelectableListItem
          key={item.node.id}
          isActive={item.node.id === props.activeMapId}
          onClick={() => {
            props.setActiveMapId(item.node.id);
          }}
        >
          <span className="truncate">{item.node.title}</span>
          {item.node.id === props.liveMapId ? (
            <span className="ml-auto shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">
              Live
            </span>
          ) : null}
        </SelectableListItem>
      ))}
    </SelectableList>
  );
};

const SelectMapModal_ActiveMap_MapFragment = graphql`
  fragment selectMapModal_ActiveMap_MapFragment on Map {
    id
    title
    mapImageUrl
  }
`;

const ActiveMap = (props: {
  activeMap: selectMapModal_ActiveMap_MapFragment$key;
  setModalState: React.Dispatch<React.SetStateAction<ModalStates | null>>;
  setLoadedMapId: (loadedMapId: string) => void;
  deleteMap: (mapId: string) => void;
}): React.ReactElement => {
  const activeMap = useFragment(
    SelectMapModal_ActiveMap_MapFragment,
    props.activeMap,
  );
  const [confirmationDialog, showConfirmationDialog] = useConfirmationDialog();

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b px-4 py-2">
        <h3 className="truncate font-medium">{activeMap.title}</h3>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Rename map"
          onClick={() => {
            props.setModalState({
              type: "EDIT_TITLE",
              mapId: activeMap.id,
              title: activeMap.title,
            });
          }}
        >
          <Pencil />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-muted">
        <img src={activeMap.mapImageUrl} alt="" className="w-full" />
      </div>
      <div className="flex items-center justify-between border-t p-4">
        <Button
          variant="ghost"
          className="text-destructive hover:text-destructive"
          onClick={() => {
            showConfirmationDialog({
              header: "Delete Map",
              body: `Do you really want to delete "${activeMap.title}"?`,
              confirmButtonText: "Delete",
              onConfirm: () => props.deleteMap(activeMap.id),
            });
          }}
        >
          <Trash2 /> Delete
        </Button>
        <Button
          onClick={() => {
            props.setLoadedMapId(activeMap.id);
          }}
        >
          <Check /> Load Map
        </Button>
      </div>
      {confirmationDialog}
    </div>
  );
};

const SelectMapModal_ActiveMapQuery = graphql`
  query selectMapModal_ActiveMapQuery($activeMapId: ID!) {
    map(id: $activeMapId) {
      ...selectMapModal_ActiveMap_MapFragment
    }
  }
`;

const MapListQueryRenderer = (
  props: Omit<React.ComponentProps<typeof MapList>, "maps"> & {
    queryReference: PreloadedQuery<selectMapModal_MapsQuery>;
  },
): React.ReactElement => {
  const { queryReference, ...mapListProps } = props;
  const maps = usePreloadedQuery<selectMapModal_MapsQuery>(
    SelectMapModal_MapsQuery,
    queryReference,
  );
  return <MapList {...mapListProps} maps={maps} />;
};

const ActiveMapQueryRenderer = (
  props: Omit<React.ComponentProps<typeof ActiveMap>, "activeMap"> & {
    queryReference: PreloadedQuery<selectMapModal_ActiveMapQuery>;
  },
): React.ReactElement | null => {
  const { queryReference, ...activeMapProps } = props;
  const { map } = usePreloadedQuery<selectMapModal_ActiveMapQuery>(
    SelectMapModal_ActiveMapQuery,
    queryReference,
  );
  return map ? <ActiveMap {...activeMapProps} activeMap={map} /> : null;
};

export const SelectMapModal = ({
  closeModal,
  setLoadedMapId,
  liveMapId,
  loadedMapId,
  canClose,
}: SelectMapModalProps): React.ReactElement => {
  const [activeMapId, setActiveMapId] = React.useState(loadedMapId);
  const [modalState, setModalState] = React.useState<ModalStates | null>(null);
  const [filter, setFilterValue] = React.useState("");
  const [mapsQueryReference] = useQueryReference<selectMapModal_MapsQuery>(
    SelectMapModal_MapsQuery,
    { titleNeedle: filter },
  );
  const [activeMapQueryReference] =
    useQueryReference<selectMapModal_ActiveMapQuery>(
      SelectMapModal_ActiveMapQuery,
      activeMapId === null ? null : { activeMapId },
    );

  const [mapImageRequestUpload] =
    useAsyncMutation<selectMapModal_MapImageRequestUploadMutation>(
      SelectMapModal_MapImageRequestUploadMutation,
    );
  const [mapCreate] = useAsyncMutation<selectMapModal_MapCreateMutation>(
    SelectMapModal_MapCreateMutation,
  );
  const [mapDelete] = useMutation<selectMapModal_MapDeleteMutation>(
    SelectMapModal_MapDeleteMutation,
  );
  const [mapUpdateTitle] = useMutation<selectMapModal_MapUpdateTitleMutation>(
    SelectMapModal_MapUpdateTitleMutation,
  );

  // TODO: find a better way of propagating the inner relay id to his level :)
  const mapsConnectionIdRef = React.useRef("");

  const deleteMap = (mapId: string) => {
    mapDelete({
      variables: { input: { mapId } },
      updater: (store) => {
        const mapsConnection = store.get(mapsConnectionIdRef.current);
        if (mapsConnection == null) {
          return;
        }
        ConnectionHandler.deleteNode(mapsConnection, mapId);
      },
      onCompleted: () => {
        setActiveMapId((activeMapId) =>
          activeMapId === mapId ? null : activeMapId,
        );
      },
    });
  };

  const createMap = async (file: File, title: string) => {
    const hash = await generateSHA256FileHash(file);
    // 1. request file upload
    const result = await mapImageRequestUpload({
      variables: {
        input: {
          sha256: hash,
          extension: file.name.split(".").pop() ?? "",
        },
      },
    });

    // 2. upload file
    const uploadResponse = await fetch(result.mapImageRequestUpload.uploadUrl, {
      method: "PUT",
      body: file,
    });

    if (uploadResponse.status !== 200) {
      const body = await uploadResponse.text();
      throw new Error(
        `Received invalid response code: ${uploadResponse.status}\n\n${body}`,
      );
    }

    // 3. create map
    const created = await mapCreate({
      variables: {
        input: {
          title,
          mapImageUploadId: result.mapImageRequestUpload.id,
        },
      },
      updater: (store, result) => {
        if (result?.mapCreate.__typename !== "MapCreateSuccess") {
          return;
        }

        const mapsConnection = store.get(mapsConnectionIdRef.current);
        if (mapsConnection == null) {
          return;
        }

        const createdMap = store.get(result.mapCreate.createdMap.id);

        if (createdMap == null) {
          return;
        }

        const edge = ConnectionHandler.createEdge(
          store,
          mapsConnection,
          createdMap,
          "Map",
        );

        ConnectionHandler.insertEdgeAfter(mapsConnection, edge);
      },
    });
    if (created.mapCreate.__typename === "MapCreateSuccess") {
      setActiveMapId(created.mapCreate.createdMap.id);
    }
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && canClose) {
            closeModal();
          }
        }}
      >
        <DialogContent
          showCloseButton={canClose}
          className="flex h-[80vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
        >
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="flex items-center gap-2 text-xl">
              <MapIcon className="size-5" /> Map Library
            </DialogTitle>
            <DialogDescription className="sr-only">
              Select a map to load, or create a new one.
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1">
            <div className="flex w-72 shrink-0 flex-col gap-2 border-r py-3">
              <div className="px-3">
                <Input
                  aria-label="Filter maps"
                  placeholder="Filter"
                  value={filter}
                  onChange={(ev) => setFilterValue(ev.target.value)}
                  onKeyDown={(ev) => {
                    if (ev.key === "Escape" && filter !== "") {
                      ev.stopPropagation();
                      setFilterValue("");
                    }
                  }}
                />
              </div>
              <ErrorBoundary fallback={null}>
                <React.Suspense fallback={<div className="flex-1" />}>
                  {mapsQueryReference ? (
                    <MapListQueryRenderer
                      queryReference={mapsQueryReference}
                      activeMapId={activeMapId}
                      liveMapId={liveMapId}
                      setActiveMapId={setActiveMapId}
                      reportMapsConnectionId={(mapsConnectionId) => {
                        mapsConnectionIdRef.current = mapsConnectionId;
                      }}
                    />
                  ) : (
                    <div className="flex-1" />
                  )}
                </React.Suspense>
              </ErrorBoundary>
              <div className="border-t px-3 pt-3">
                <CreateNewMapButton
                  onSelectFile={(file) => {
                    setModalState({ type: "CREATE_MAP", file });
                  }}
                />
              </div>
            </div>
            {activeMapId ? (
              <ErrorBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  {activeMapQueryReference ? (
                    <ActiveMapQueryRenderer
                      queryReference={activeMapQueryReference}
                      setLoadedMapId={setLoadedMapId}
                      setModalState={setModalState}
                      deleteMap={deleteMap}
                    />
                  ) : null}
                </React.Suspense>
              </ErrorBoundary>
            ) : (
              <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                Select a map from the list.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {modalState?.type === "EDIT_TITLE" ? (
        <MapTitleDialog
          title="Rename Map"
          submitLabel="Rename"
          initialValue={modalState.title}
          close={() => setModalState(null)}
          submit={(newTitle) =>
            mapUpdateTitle({
              variables: {
                input: {
                  mapId: modalState.mapId,
                  newTitle,
                },
              },
            })
          }
        />
      ) : modalState?.type === "CREATE_MAP" ? (
        <MapTitleDialog
          title="Create New Map"
          submitLabel="Create Map"
          initialValue={extractDefaultTitleFromFileName(modalState.file.name)}
          close={() => setModalState(null)}
          submit={(title) => {
            createMap(modalState.file, title).catch(console.error);
          }}
        />
      ) : null}
    </>
  );
};

const extractDefaultTitleFromFileName = (fileName: string) => {
  const parts = fileName.split(".");
  if (parts.length < 2) return fileName;
  parts.pop();
  return parts.join(".");
};

const MapTitleDialog = (props: {
  title: string;
  submitLabel: string;
  initialValue: string;
  close: () => void;
  submit: (title: string) => void;
}): React.ReactElement => {
  const [value, setValue] = React.useState(props.initialValue);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.close();
        }
      }}
    >
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (value.trim().length === 0) {
              setError("Please enter a map title.");
              return;
            }
            props.submit(value);
            props.close();
          }}
        >
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Enter a title for the map.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="map-title">Title</Label>
            <Input
              id="map-title"
              autoFocus
              value={value}
              aria-invalid={error !== null}
              onChange={(ev) => {
                setValue(ev.target.value);
                setError(null);
              }}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.close}>
              Cancel
            </Button>
            <Button type="submit">{props.submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
