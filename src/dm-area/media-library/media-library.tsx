import * as React from "react";
import {
  ImageIcon,
  Maximize2,
  MessageCircle,
  Pencil,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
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
import { ISendRequestTask, sendRequest } from "../../http-request";
import useAsyncEffect from "@n1ru4l/use-async-effect";
import { buildApiUrl } from "../../public-url";
import { useGetIsMounted } from "../../hooks/use-get-is-mounted";
import { useInvokeOnScrollEnd } from "../../hooks/use-invoke-on-scroll-end";
import { ImageLightBoxModal } from "../../image-lightbox-modal";
import { useShareImageAction } from "../../hooks/use-share-image-action";
import { useSplashShareImageAction } from "../../hooks/use-splash-share-image-action";
import { useSelectFileDialog } from "../../hooks/use-select-file-dialog";
import { useAccessToken } from "../../hooks/use-access-token";

type MediaLibraryProps = {
  onClose: () => void;
};

type MediaLibraryItem = {
  id: string;
  path: string;
  title: string;
};

type MediaLibraryState =
  | {
      mode: "LOADING";
      items: null;
      selectedFileId: string | null;
    }
  | {
      mode: "LOADED";
      items: Array<MediaLibraryItem>;
      selectedFileId: string | null;
    }
  | {
      mode: "LOADING_MORE";
      items: Array<MediaLibraryItem>;
      selectedFileId: string | null;
    };

type MediaLibraryAction =
  | {
      type: "LOAD_INITIAL_RESULT";
      data: {
        items: Array<MediaLibraryItem>;
      };
    }
  | {
      type: "LOAD_MORE_RESULT";
      data: {
        items: Array<MediaLibraryItem>;
      };
    }
  | {
      type: "DELETE_ITEM_DONE";
      data: {
        deletedItemId: string;
      };
    }
  | {
      type: "UPDATE_ITEM_DONE";
      data: {
        item: MediaLibraryItem;
      };
    }
  | {
      type: "CREATE_ITEM_DONE";
      data: {
        item: MediaLibraryItem;
      };
    };

const stateReducer: React.Reducer<MediaLibraryState, MediaLibraryAction> = (
  state,
  action,
) => {
  switch (action.type) {
    case "LOAD_INITIAL_RESULT": {
      return {
        ...state,
        mode: "LOADED",
        items: action.data.items,
      };
    }
    case "DELETE_ITEM_DONE": {
      if (state.mode === "LOADING") return state;
      return {
        ...state,
        items: state.items.filter(
          (item) => item.id !== action.data.deletedItemId,
        ),
      };
    }
    case "LOAD_MORE_RESULT": {
      if (state.mode === "LOADING") return state;
      return {
        ...state,
        mode: "LOADED",
        items: [...state.items, ...action.data.items],
      };
    }
    case "UPDATE_ITEM_DONE": {
      if (state.mode === "LOADING") return state;
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.data.item.id ? action.data.item : item,
        ),
      };
    }
    case "CREATE_ITEM_DONE": {
      if (state.mode === "LOADING") return state;
      return {
        ...state,
        items: [action.data.item, ...state.items],
      };
    }
  }
};

const initialState: MediaLibraryState = {
  mode: "LOADING",
  items: null,
  selectedFileId: null,
};

export const MediaLibrary = ({
  onClose,
}: MediaLibraryProps): React.ReactElement => {
  const [state, dispatch] = React.useReducer(stateReducer, initialState);
  const getIsMounted = useGetIsMounted();
  const accessToken = useAccessToken();

  useAsyncEffect(function* (onCancel, cast) {
    const task = sendRequest({
      method: "GET",
      headers: {
        Authorization: accessToken ? `Bearer ${accessToken}` : null,
      },
      url: buildApiUrl("/images"),
    });
    onCancel(task.abort);
    const result = yield* cast(task.done);
    if (result.type === "success") {
      const jsonResponse = JSON.parse(result.data);
      dispatch({
        type: "LOAD_INITIAL_RESULT",
        data: {
          items: jsonResponse.data.list,
        },
      });
    }
  }, []);

  const fetchMoreTask = React.useRef<ISendRequestTask | null>(null);
  React.useEffect(() => fetchMoreTask?.current?.abort, []);

  const fetchMore = React.useCallback(() => {
    if (state.mode !== "LOADED") return;
    fetchMoreTask.current?.abort();

    const task = sendRequest({
      method: "GET",
      headers: {
        Authorization: accessToken ? `Bearer ${accessToken}` : null,
      },
      url: buildApiUrl(`/images?offset=${state.items.length}`),
    });
    fetchMoreTask.current = task;

    task.done.then((result) => {
      if (getIsMounted() === false) return;
      if (result.type === "success") {
        const jsonResponse = JSON.parse(result.data);
        dispatch({
          type: "LOAD_MORE_RESULT",
          data: {
            items: jsonResponse.data.list,
          },
        });
      }
    });
  }, [state]);

  const deleteImageAction = React.useCallback((id: string) => {
    const task = sendRequest({
      method: "DELETE",
      headers: {
        Authorization: accessToken ? `Bearer ${accessToken}` : null,
      },
      url: buildApiUrl(`/images/${id}`),
    });

    task.done.then((result) => {
      if (getIsMounted() === false) return;
      if (result.type === "success") {
        const jsonResponse = JSON.parse(result.data);
        dispatch({
          type: "DELETE_ITEM_DONE",
          data: {
            deletedItemId: jsonResponse.data.deletedImageId,
          },
        });
      }
    });
  }, []);

  const updateImageAction = React.useCallback(
    (id: string, { title }: { title: string }) => {
      const task = sendRequest({
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: accessToken ? `Bearer ${accessToken}` : null,
        },
        url: buildApiUrl(`/images/${id}`),
        body: JSON.stringify({
          title,
        }),
      });

      task.done.then((result) => {
        if (getIsMounted() === false) return;
        if (result.type === "success") {
          const jsonResponse = JSON.parse(result.data);
          dispatch({
            type: "UPDATE_ITEM_DONE",
            data: {
              item: jsonResponse.data.image,
            },
          });
        }
      });
    },
    [],
  );

  const onScroll = useInvokeOnScrollEnd(
    React.useCallback(() => {
      if (state.mode === "LOADED") {
        fetchMore();
      }
    }, [state]),
  );

  const [reactTreeNode, showSelectFileDialog] = useSelectFileDialog(
    React.useCallback((file) => {
      const formData = new FormData();
      formData.append("file", file);

      const task = sendRequest({
        url: buildApiUrl("/images"),
        method: "POST",
        body: formData,
        headers: {
          Authorization: accessToken ? `Bearer ${accessToken}` : null,
        },
      });

      task.done.then((response) => {
        if (getIsMounted() === false) return;
        if (response.type === "success") {
          const result = JSON.parse(response.data);
          dispatch({
            type: "CREATE_ITEM_DONE",
            data: {
              item: result.data.item,
            },
          });
        }
      });
    }, []),
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent className="flex h-[90vh] w-[90vw] max-w-[1600px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1600px]">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <ImageIcon className="size-5" /> Media Library
          </DialogTitle>
          <DialogDescription className="sr-only">
            Images you can share with the players.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-6" onScroll={onScroll}>
          {state.mode !== "LOADING" && state.items.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No images yet. Upload one to share it with your players.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {state.mode === "LOADING"
                ? null
                : state.items.map((item) => (
                    <Item
                      item={item}
                      key={item.id}
                      deleteItem={() => deleteImageAction(item.id)}
                      updateItem={(opts) => updateImageAction(item.id, opts)}
                    />
                  ))}
            </ul>
          )}
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button onClick={showSelectFileDialog}>
            <Upload /> Upload Image
          </Button>
        </DialogFooter>
        {reactTreeNode}
      </DialogContent>
    </Dialog>
  );
};

const Item = (props: {
  item: MediaLibraryItem;
  deleteItem: () => void;
  updateItem: (opts: { title: string }) => void;
}): React.ReactElement => {
  const { item } = props;
  const [showLightboxImage, setShowLightBoxImage] = React.useState(false);
  const [showEditModal, setShowEditModal] = React.useState(false);
  const shareImage = useShareImageAction();
  const splashShareImage = useSplashShareImageAction();
  const imageUrl = buildApiUrl(`/images/${item.id}`);

  const actions = [
    { label: "Edit", icon: <Pencil />, onClick: () => setShowEditModal(true) },
    {
      label: "Splash Share",
      icon: <Share2 />,
      onClick: () => splashShareImage(item.id),
    },
    {
      label: "Share To Chat",
      icon: <MessageCircle />,
      onClick: () => shareImage(item.id),
    },
    {
      label: "Maximize",
      icon: <Maximize2 />,
      onClick: () => setShowLightBoxImage(true),
    },
  ];

  return (
    <li className="group relative flex flex-col gap-2">
      <button
        type="button"
        className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onClick={() => setShowLightBoxImage(true)}
      >
        <img
          src={imageUrl}
          alt={item.title}
          loading="lazy"
          className="max-h-full max-w-full object-contain"
        />
      </button>
      <span className="truncate text-center text-sm">{item.title}</span>
      <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        {actions.map((action) => (
          <Button
            key={action.label}
            size="icon-sm"
            variant="secondary"
            className="shadow-sm"
            aria-label={action.label}
            title={action.label}
            onClick={action.onClick}
          >
            {action.icon}
          </Button>
        ))}
      </div>
      {showLightboxImage ? (
        <ImageLightBoxModal
          src={imageUrl}
          title={item.title}
          close={() => setShowLightBoxImage(false)}
        />
      ) : null}
      {showEditModal ? (
        <EditImageModal
          title={item.title}
          onClose={() => setShowEditModal(false)}
          onDelete={props.deleteItem}
          onConfirm={props.updateItem}
        />
      ) : null}
    </li>
  );
};

const EditImageModal = (props: {
  title: string;
  onClose: () => void;
  onDelete: () => void;
  onConfirm: (opts: { title: string }) => void;
}): React.ReactElement => {
  const [title, setTitle] = React.useState(props.title);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.onClose();
        }
      }}
    >
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            props.onClose();
            props.onConfirm({ title });
          }}
        >
          <DialogHeader>
            <DialogTitle>Edit Image</DialogTitle>
            <DialogDescription className="sr-only">
              Rename or delete the image.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="image-title">Title</Label>
            <Input
              id="image-title"
              autoFocus
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
            />
          </div>
          <DialogFooter className="sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                props.onClose();
                props.onDelete();
              }}
            >
              <Trash2 /> Delete
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={props.onClose}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
