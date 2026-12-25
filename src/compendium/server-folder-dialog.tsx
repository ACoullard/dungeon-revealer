import * as React from "react";
import { graphql, usePreloadedQuery, type PreloadedQuery } from "react-relay";
import { ArrowUp, Folder, Loader2 } from "lucide-react";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IconButton } from "@/components/icon-button";
import { cn } from "@/lib/utils";
import { ErrorBoundary } from "../error-boundary";
import { useQueryReference } from "../relay-utilities";
import type { serverFolderDialogQuery } from "./__generated__/serverFolderDialogQuery.graphql";

const FolderQuery = graphql`
  query serverFolderDialogQuery($path: String) {
    compendiumFolder(path: $path) {
      path
      parent
      folders {
        name
        path
      }
      roots
      error
    }
  }
`;

const FolderBrowser = (props: {
  queryReference: PreloadedQuery<serverFolderDialogQuery>;
  isPending: boolean;
  isSaving: boolean;
  onNavigate: (path: string) => void;
  onSelect: (path: string) => void;
  onCancel: () => void;
}) => {
  const { compendiumFolder: folder } =
    usePreloadedQuery<serverFolderDialogQuery>(
      FolderQuery,
      props.queryReference,
    );
  const root = folder.roots.find((root) =>
    folder.path.toLowerCase().startsWith(root.toLowerCase()),
  );
  const hasBestiary = folder.folders.some(
    (entry) => entry.name.toLowerCase() === "bestiary",
  );

  return (
    <>
      <div className="flex items-center gap-2">
        <IconButton
          label="Parent folder"
          variant="outline"
          size="icon"
          disabled={folder.parent === null}
          onClick={() => folder.parent && props.onNavigate(folder.parent)}
        >
          <ArrowUp />
        </IconButton>
        {folder.roots.length > 1 ? (
          <Select value={root ?? ""} onValueChange={props.onNavigate}>
            <SelectTrigger className="w-20" aria-label="Drive">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {folder.roots.map((root) => (
                <SelectItem key={root} value={root}>
                  {root}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <form
          key={folder.path}
          className="flex-1"
          onSubmit={(ev) => {
            ev.preventDefault();
            const value = new FormData(ev.currentTarget).get("path");
            if (typeof value === "string" && value.trim()) {
              props.onNavigate(value.trim());
            }
          }}
        >
          <Input
            name="path"
            aria-label="Folder path"
            defaultValue={folder.path}
            spellCheck={false}
          />
        </form>
      </div>
      <ScrollArea
        className={cn(
          "min-h-0 flex-1 rounded-md border",
          props.isPending && "opacity-60",
        )}
      >
        {folder.error ? (
          <p className="p-3 text-sm text-destructive">{folder.error}</p>
        ) : folder.folders.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">No subfolders.</p>
        ) : (
          <ul aria-label="Folders" className="p-1">
            {folder.folders.map((entry) => (
              <li key={entry.path}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onClick={() => props.onNavigate(entry.path)}
                >
                  <Folder className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{entry.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>
      <p
        className={cn(
          "text-xs",
          hasBestiary ? "text-emerald-700" : "text-muted-foreground",
        )}
      >
        {hasBestiary
          ? "This folder has a bestiary folder, so it looks like 5etools data."
          : "Choose the folder that holds the bestiary folder, e.g. data in a copy of 5etools."}
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={props.onCancel}>
          Cancel
        </Button>
        <Button
          disabled={folder.error !== null || props.isPending || props.isSaving}
          onClick={() => props.onSelect(folder.path)}
        >
          {props.isSaving ? <Loader2 className="animate-spin" /> : null}
          Use This Folder
        </Button>
      </DialogFooter>
    </>
  );
};

/** Browses the folders of the server, which may not be the DM's computer. */
export const ServerFolderDialog = (props: {
  title: string;
  initialPath: string | null;
  isSaving: boolean;
  onSelect: (path: string) => void;
  close: () => void;
}): React.ReactElement => {
  const [path, setPath] = React.useState(props.initialPath);
  const [queryReference, isPending] =
    useQueryReference<serverFolderDialogQuery>(FolderQuery, { path });
  const spinner = (
    <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
  );
  return (
    <Dialog open onOpenChange={(open) => !open && props.close()}>
      <DialogContent className="flex h-[70vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>
            Folders on the server that runs dungeon-revealer. In Docker, mount
            the folder into the container first.
          </DialogDescription>
        </DialogHeader>
        <ErrorBoundary
          fallback={
            <p className="text-sm text-destructive">
              The folders could not be loaded.
            </p>
          }
        >
          <React.Suspense fallback={spinner}>
            {queryReference ? (
              <FolderBrowser
                queryReference={queryReference}
                isPending={isPending}
                isSaving={props.isSaving}
                onNavigate={setPath}
                onSelect={props.onSelect}
                onCancel={props.close}
              />
            ) : (
              spinner
            )}
          </React.Suspense>
        </ErrorBoundary>
      </DialogContent>
    </Dialog>
  );
};
