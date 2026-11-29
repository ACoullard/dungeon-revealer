import * as React from "react";
import { graphql } from "react-relay";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { CircleCheck, FileArchive, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAsyncMutation } from "../relay-utilities";
import { useAsyncTask } from "../hooks/use-async-task";
import { sendRequest, ISendRequestTask } from "../http-request";
import { buildApiUrl } from "../public-url";
import { useAccessToken } from "../hooks/use-access-token";
import { generateSHA256FileHash } from "../crypto";
import { importFileModal_MapImageRequestUploadMutation } from "./__generated__/importFileModal_MapImageRequestUploadMutation.graphql";
import { importFileModal_MapCreateMutation } from "./__generated__/importFileModal_MapCreateMutation.graphql";

const extractDefaultTitleFromFileName = (fileName: string) => {
  const parts = fileName.split(".");
  if (parts.length < 2) return fileName;
  parts.pop();
  return parts.join(".");
};

const isImageFile = (file: File) =>
  ["image/png", "image/jpeg"].includes(file.type);

// Browsers report zip archives inconsistently (e.g. "application/x-zip-compressed"
// on Windows) and often leave the type of markdown files empty.
const isNoteImportFile = (file: File) =>
  ["application/zip", "text/markdown"].includes(file.type) ||
  /\.(zip|md)$/i.test(file.name);

const ImportFileModal_MapImageRequestUploadMutation = graphql`
  mutation importFileModal_MapImageRequestUploadMutation(
    $input: MapImageRequestUploadInput!
  ) {
    mapImageRequestUpload(input: $input) {
      id
      uploadUrl
    }
  }
`;

const ImportFileModal_MapCreateMutation = graphql`
  mutation importFileModal_MapCreateMutation($input: MapCreateInput!) {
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

const ImportDialog = (props: {
  title: string;
  description: string;
  close: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  className?: string;
}): React.ReactElement => (
  <Dialog
    open
    onOpenChange={(open) => {
      if (!open) {
        props.close();
      }
    }}
  >
    <DialogContent className={props.className}>
      <DialogHeader>
        <DialogTitle>{props.title}</DialogTitle>
        <DialogDescription>{props.description}</DialogDescription>
      </DialogHeader>
      {props.children}
      <DialogFooter>{props.footer}</DialogFooter>
    </DialogContent>
  </Dialog>
);

const ImageImportModal = (props: {
  file: File;
  close: () => void;
}): React.ReactElement => {
  const { file, close } = props;
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);
  const accessToken = useAccessToken();

  const [mapImageRequestUpload] =
    useAsyncMutation<importFileModal_MapImageRequestUploadMutation>(
      ImportFileModal_MapImageRequestUploadMutation,
    );
  const [mapCreate] = useAsyncMutation<importFileModal_MapCreateMutation>(
    ImportFileModal_MapCreateMutation,
  );

  React.useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setObjectUrl(objectUrl);

    return () => {
      setObjectUrl(null);
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const title = extractDefaultTitleFromFileName(file.name);

  const [isCreatingMap, onClickCreateMap] = useAsyncTask(
    React.useCallback(async () => {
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
      const uploadResponse = await fetch(
        result.mapImageRequestUpload.uploadUrl,
        {
          method: "PUT",
          body: file,
        },
      );

      if (uploadResponse.status !== 200) {
        const body = await uploadResponse.text();
        throw new Error(
          `Received invalid response code: ${uploadResponse.status}\n\n${body}`,
        );
      }

      // 3. create map
      await mapCreate({
        variables: {
          input: {
            title,
            mapImageUploadId: result.mapImageRequestUpload.id,
          },
        },
      });
      close();
    }, [file, title, close, mapImageRequestUpload, mapCreate]),
  );

  const [isImportingMediaLibraryItem, onClickImportMediaLibraryItem] =
    useAsyncTask(
      React.useCallback(async () => {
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

        await task.done;
        close();
      }, [file, close, accessToken]),
    );

  const isBusy = isImportingMediaLibraryItem || isCreatingMap;

  return (
    <ImportDialog
      title="Import Image"
      description={`Create a map from "${title}" or add it to the media library.`}
      close={close}
      className="sm:max-w-3xl"
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            disabled={isBusy}
            onClick={onClickImportMediaLibraryItem}
          >
            {isImportingMediaLibraryItem ? (
              <Loader2 className="animate-spin" />
            ) : null}
            Import into Media Library
          </Button>
          <Button disabled={isBusy} onClick={onClickCreateMap}>
            {isCreatingMap ? <Loader2 className="animate-spin" /> : null}
            Create Map
          </Button>
        </>
      }
    >
      <div className="flex justify-center rounded-lg bg-muted">
        {objectUrl ? (
          <img
            src={objectUrl}
            alt={title}
            className="max-h-[50vh] w-auto object-contain"
          />
        ) : null}
      </div>
    </ImportDialog>
  );
};

type ImportFileLogRecord = { type: "error" | "success"; message: string };
type LogFilter = "all" | "success" | "failure";

const NoteImportLogRenderer = (props: {
  logs: ImportFileLogRecord[];
}): React.ReactElement => {
  const virtuosoRef = React.useRef<VirtuosoHandle | null>(null);
  const [filter, setFilter] = React.useState<LogFilter>("failure");

  const logs = React.useMemo(() => {
    switch (filter) {
      case "all":
        return props.logs;
      case "success":
        return props.logs.filter((log) => log.type === "success");
      case "failure":
        return props.logs.filter((log) => log.type === "error");
    }
  }, [props.logs, filter]);

  React.useEffect(() => {
    setTimeout(() => virtuosoRef.current?.scrollToIndex(logs.length - 1));
  }, [logs]);

  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={filter}
        aria-label="Show log entries"
        onValueChange={(value) => {
          if (value) {
            setFilter(value as LogFilter);
          }
        }}
      >
        <ToggleGroupItem value="all" className="px-3">
          All
        </ToggleGroupItem>
        <ToggleGroupItem value="success" className="px-3">
          Successful
        </ToggleGroupItem>
        <ToggleGroupItem value="failure" className="px-3">
          Failed
        </ToggleGroupItem>
      </ToggleGroup>
      <div className="h-64 overflow-hidden rounded-md bg-neutral-950 font-mono text-xs text-neutral-100">
        {logs.length === 0 ? (
          <p className="p-3 text-neutral-400">No entries.</p>
        ) : (
          <Virtuoso
            ref={virtuosoRef}
            initialTopMostItemIndex={logs.length - 1}
            followOutput={true}
            data={logs}
            itemContent={(_, logRow) => (
              <div
                className={
                  logRow.type === "error"
                    ? "px-3 py-1 text-red-300"
                    : "px-3 py-1"
                }
              >
                {logRow.message}
              </div>
            )}
          />
        )}
      </div>
    </div>
  );
};

const NoteImportModal = (props: {
  file: File;
  close: () => void;
}): React.ReactElement => {
  const [state, setState] = React.useState<
    "notStarted" | "inProgress" | "finished"
  >("notStarted");
  const [logs, setLogs] = React.useState([] as ImportFileLogRecord[]);
  const [importedFilesCount, setImportedFilesCount] = React.useState(0);
  const [failedFilesCount, setFailedFilesCount] = React.useState(0);
  const [showLogs, setShowLogs] = React.useState(false);

  const accessToken = useAccessToken();
  const onClose = () => {
    if (state === "inProgress") {
      return;
    }
    props.close();
  };

  const request = React.useRef<ISendRequestTask | null>(null);

  React.useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );

  const onClickImport = () => {
    if (state === "inProgress") {
      return;
    }
    setState("inProgress");
    const data = new FormData();
    data.append("file", props.file);
    request.current = sendRequest({
      method: "POST",
      url: buildApiUrl("/notes/import"),
      body: data,
      headers: {
        Authorization: accessToken ? `Bearer ${accessToken}` : null,
      },
      onProgress: (data: string) => {
        const lines = data.split("\n").filter(Boolean);
        lines.forEach((line) => {
          const data = JSON.parse(line);
          if (data.latest.error) {
            setLogs((logs) => [
              ...logs,
              {
                type: "error",
                message: data.latest.error.message,
              },
            ]);
          } else {
            setLogs((logs) => [
              ...logs,
              {
                type: "success",
                message: data.latest.data.message,
              },
            ]);
          }
        });
        const lastLine = lines.pop();
        if (lastLine?.trim()) {
          const data = JSON.parse(lastLine.trim());
          if (data.amountOfImportedRecords) {
            setImportedFilesCount(data.amountOfImportedRecords);
          }
          if (data.amountOfFailedRecords) {
            setFailedFilesCount(data.amountOfFailedRecords);
          }
        }
      },
    });
    request.current.done.then(() => {
      setState("finished");
    });
  };

  const status =
    state === "notStarted"
      ? "Ready to import."
      : state === "finished"
        ? `Imported ${importedFilesCount} note${importedFilesCount === 1 ? "" : "s"}${
            failedFilesCount > 0 ? ` (${failedFilesCount} failed)` : ""
          }.`
        : importedFilesCount === 0
          ? "Uploading…"
          : `Importing… ${importedFilesCount} imported`;

  return (
    <ImportDialog
      title="Import Notes"
      description={props.file.name}
      close={onClose}
      footer={
        state === "notStarted" ? (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={onClickImport}>Start Import</Button>
          </>
        ) : state === "inProgress" ? (
          <Button disabled>
            <Loader2 className="animate-spin" />
            {importedFilesCount === 0 ? "Uploading" : "Importing"}
          </Button>
        ) : (
          <>
            <Button variant="outline" onClick={() => setShowLogs(!showLogs)}>
              {showLogs ? "Hide logs" : "Show logs"}
            </Button>
            <Button onClick={onClose}>Close</Button>
          </>
        )
      }
    >
      <div className="flex flex-col items-center gap-3 py-4" role="status">
        {state === "notStarted" ? (
          <FileArchive className="size-12 text-muted-foreground" />
        ) : state === "inProgress" ? (
          <Loader2 className="size-12 animate-spin text-primary" />
        ) : (
          <CircleCheck className="size-12 text-emerald-600" />
        )}
        <p className="font-medium">{status}</p>
      </div>
      {showLogs ? <NoteImportLogRenderer logs={logs} /> : null}
    </ImportDialog>
  );
};

export const ImportFileModal = (props: {
  file: File;
  close: () => void;
}): React.ReactElement => {
  if (isImageFile(props.file)) {
    return <ImageImportModal file={props.file} close={props.close} />;
  }
  if (isNoteImportFile(props.file)) {
    return <NoteImportModal file={props.file} close={props.close} />;
  }
  return (
    <ImportDialog
      title="Unsupported File"
      description="Only images (PNG, JPEG), zip archives and markdown files can be imported."
      close={props.close}
      footer={<Button onClick={props.close}>OK</Button>}
    >
      {null}
    </ImportDialog>
  );
};
