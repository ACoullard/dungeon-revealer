import * as React from "react";
import useAsyncEffect from "@n1ru4l/use-async-effect";
import { ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { buildApiUrl } from "../../public-url";
import { sendRequest, ISendRequestTask } from "../../http-request";
import { useGetIsMounted } from "../../hooks/use-get-is-mounted";
import { useAccessToken } from "../../hooks/use-access-token";
import { useInvokeOnScrollEnd } from "../../hooks/use-invoke-on-scroll-end";

type MediaLibraryItem = {
  id: string;
  path: string;
  title: string;
};

type SelectLibraryImageState =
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

type SelectLibraryImageAction =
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
  | { type: "SET_SELECTED_FILE_ID"; data: { selectedFileId: string } };

const stateReducer: React.Reducer<
  SelectLibraryImageState,
  SelectLibraryImageAction
> = (state, action) => {
  switch (action.type) {
    case "LOAD_INITIAL_RESULT": {
      return {
        ...state,
        mode: "LOADED",
        items: action.data.items,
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
    case "SET_SELECTED_FILE_ID": {
      return {
        ...state,
        selectedFileId: action.data.selectedFileId,
      };
    }
  }
};

const initialState: SelectLibraryImageState = {
  mode: "LOADING",
  items: null,
  selectedFileId: null,
};

export const SelectLibraryImageModal = ({
  close,
  onSelect,
}: {
  close: () => void;
  onSelect: (mediaId: string) => void;
}): React.ReactElement => {
  const [state, dispatch] = React.useReducer(stateReducer, initialState);
  const getIsMounted = useGetIsMounted();
  const accessToken = useAccessToken();

  const selectedFile = React.useMemo(() => {
    if (state.mode === "LOADING") return null;
    return state.items.find((item) => item.id === state.selectedFileId) || null;
  }, [state]);

  useAsyncEffect(
    function* (onCancel, cast) {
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
    },
    [accessToken],
  );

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
  }, [state, accessToken]);

  const onScroll = useInvokeOnScrollEnd(
    React.useCallback(() => {
      if (state.mode === "LOADED") {
        fetchMore();
      }
    }, [state]),
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <DialogContent className="flex h-[90vh] w-[90vw] max-w-[1600px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1600px]">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <ImageIcon className="size-5" /> Select Image
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose an image from the media library.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-6" onScroll={onScroll}>
          <div
            role="radiogroup"
            aria-label="Images"
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
          >
            {state.mode === "LOADING"
              ? null
              : state.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedFile === item}
                    className={cn(
                      "flex flex-col gap-2 rounded-lg p-2 text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      selectedFile === item &&
                        "bg-accent font-medium ring-2 ring-primary",
                    )}
                    onClick={() =>
                      dispatch({
                        type: "SET_SELECTED_FILE_ID",
                        data: { selectedFileId: item.id },
                      })
                    }
                    onDoubleClick={() => onSelect(item.id)}
                  >
                    <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md border bg-muted">
                      <img
                        src={buildApiUrl(`/images/${item.id}`)}
                        alt=""
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                    </span>
                    <span className="truncate">{item.title}</span>
                  </button>
                ))}
          </div>
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={selectedFile === null}
            onClick={() => selectedFile && onSelect(selectedFile.id)}
          >
            Select Image
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
