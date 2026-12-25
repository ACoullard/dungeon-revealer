import * as React from "react";
import { graphql, usePreloadedQuery, type PreloadedQuery } from "react-relay";
import { BookMarked, ExternalLink, FolderOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ErrorBoundary } from "../error-boundary";
import { useAsyncMutation, useQueryReference } from "../relay-utilities";
import { useConfirmationDialog } from "../hooks/use-confirmation-dialog";
import { MonsterSearch, type SelectedMonster } from "./monster-search";
import { MonsterStatBlock } from "./monster-stat-block";
import { useStatBlockWindowActions } from "./stat-block-windows";
import { AddToTokenBagContextMenu } from "../dm-area/token-bag/add-to-token-bag-menu";
import { ServerFolderDialog } from "./server-folder-dialog";
import {
  EDITION_LABELS,
  parseEdition,
  useCompendiumEdition,
  type Edition,
} from "./compendium-edition";
import type { compendiumDialogSourcesQuery } from "./__generated__/compendiumDialogSourcesQuery.graphql";
import type { compendiumDialogUpdateMutation } from "./__generated__/compendiumDialogUpdateMutation.graphql";
import type { compendiumDialogImportMutation } from "./__generated__/compendiumDialogImportMutation.graphql";
import type { compendiumDialogRemoveMutation } from "./__generated__/compendiumDialogRemoveMutation.graphql";

const SourcesQuery = graphql`
  query compendiumDialogSourcesQuery {
    compendiumSources {
      id
      edition
      path
      pathExists
      importedAt
      entityCount
      monsterCount
      warningCount
      warnings
    }
  }
`;

const UpdateMutation = graphql`
  mutation compendiumDialogUpdateMutation(
    $input: CompendiumSourceUpdateInput!
  ) {
    compendiumSourceUpdate(input: $input) {
      id
      edition
      path
      pathExists
      importedAt
      entityCount
      monsterCount
      warningCount
      warnings
    }
  }
`;

const ImportMutation = graphql`
  mutation compendiumDialogImportMutation($input: CompendiumSourceInput!) {
    compendiumSourceImport(input: $input) {
      id
      edition
      path
      pathExists
      importedAt
      entityCount
      monsterCount
      warningCount
      warnings
    }
  }
`;

const RemoveMutation = graphql`
  mutation compendiumDialogRemoveMutation($input: CompendiumSourceInput!) {
    compendiumSourceRemove(input: $input) {
      id
      edition
      path
      pathExists
      importedAt
      entityCount
      monsterCount
      warningCount
      warnings
    }
  }
`;

const getErrorMessage = (error: unknown) =>
  Array.isArray(error) && typeof error[0]?.message === "string"
    ? (error[0].message as string)
    : error instanceof Error
      ? error.message
      : "Unknown error.";

type Source = Omit<
  compendiumDialogSourcesQuery["response"]["compendiumSources"][number],
  "edition"
> & { edition: Edition };

const formatImportStatus = (source: Source) =>
  source.importedAt == null
    ? "Not imported"
    : [
        `Imported ${new Date(source.importedAt).toLocaleString()}`,
        `${source.monsterCount.toLocaleString()} monsters`,
        `${source.entityCount.toLocaleString()} entries`,
      ].join(" · ");

const EditionToggle = () => {
  const [edition, setEdition] = useCompendiumEdition();
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border p-4">
      <div className="min-w-0 flex-1">
        <h3 className="font-medium">Rules edition</h3>
        <p className="text-xs text-muted-foreground">
          Data for both editions is imported. Monster search and linked stat
          blocks use the folders of this edition.
        </p>
      </div>
      <ToggleGroup
        type="single"
        variant="outline"
        aria-label="Rules edition"
        value={edition}
        onValueChange={(value) => {
          if (value) setEdition(value as Edition);
        }}
      >
        {(Object.keys(EDITION_LABELS) as Edition[]).map((value) => (
          <ToggleGroupItem key={value} value={value}>
            {EDITION_LABELS[value]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
};

const SourceList = (props: {
  queryReference: PreloadedQuery<compendiumDialogSourcesQuery>;
  onChanged: () => void;
}): React.ReactElement => {
  const data = usePreloadedQuery<compendiumDialogSourcesQuery>(
    SourcesQuery,
    props.queryReference,
  );
  const sources = data.compendiumSources.flatMap((source): Source[] => {
    const edition = parseEdition(source.edition);
    return edition ? [{ ...source, edition }] : [];
  });
  const [updateSource, isUpdating] =
    useAsyncMutation<compendiumDialogUpdateMutation>(UpdateMutation);
  const [importSource] =
    useAsyncMutation<compendiumDialogImportMutation>(ImportMutation);
  const [removeSource] =
    useAsyncMutation<compendiumDialogRemoveMutation>(RemoveMutation);
  const [pending, setPending] = React.useState<Edition | null>(null);
  const [choosing, setChoosing] = React.useState<Source | null>(null);
  const [confirmationDialog, showConfirmationDialog] = useConfirmationDialog();

  const run = async (
    edition: Edition,
    action: () => Promise<unknown>,
    success: string,
  ) => {
    setPending(edition);
    try {
      await action();
      toast.success(success);
      props.onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setPending(null);
    }
  };

  const chooseFolder = async (source: Source, path: string) => {
    try {
      await updateSource({
        variables: { input: { edition: source.edition, path } },
      });
      setChoosing(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const importedCount = sources.filter(
    (source) => source.importedAt != null,
  ).length;

  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        Choose a folder of 5etools-format data on the server for each edition,
        e.g. the data folder of a copy of 5etools, then import it. Re-import
        after changing its files.
      </p>
      {importedCount > 1 ? <EditionToggle /> : null}
      <ul className="flex flex-col divide-y rounded-md border">
        {sources.map((source) => {
          const label = EDITION_LABELS[source.edition];
          return (
            <li
              key={source.id}
              aria-label={label}
              className="flex flex-col gap-2 p-4"
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium">{label}</h3>
                  <p className="text-xs break-all text-muted-foreground">
                    {source.path ?? "No folder chosen"}
                    {source.path && !source.pathExists
                      ? " · folder missing"
                      : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatImportStatus(source)}
                  </p>
                </div>
                {pending === source.edition ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending !== null}
                  onClick={() => setChoosing(source)}
                >
                  <FolderOpen /> Choose Folder
                </Button>
                <Button
                  size="sm"
                  variant={source.importedAt == null ? "default" : "outline"}
                  disabled={pending !== null || !source.pathExists}
                  onClick={() =>
                    run(
                      source.edition,
                      () =>
                        importSource({
                          variables: { input: { edition: source.edition } },
                        }),
                      `Imported the ${label} data.`,
                    )
                  }
                >
                  {source.importedAt == null ? "Import" : "Re-import"}
                </Button>
                {source.importedAt != null ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={pending !== null}
                    onClick={() =>
                      showConfirmationDialog({
                        header: `Remove the ${label} data?`,
                        body: "Its imported data is deleted; the folder stays. Tokens keep their links and show the stat block again after a new import.",
                        confirmButtonText: "Remove",
                        onConfirm: () =>
                          run(
                            source.edition,
                            () =>
                              removeSource({
                                variables: {
                                  input: { edition: source.edition },
                                },
                              }),
                            `Removed the ${label} data.`,
                          ),
                      })
                    }
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
              {source.warningCount > 0 ? (
                <details className="text-xs">
                  <summary className="cursor-pointer text-amber-700">
                    {source.warningCount} warning
                    {source.warningCount === 1 ? "" : "s"}
                  </summary>
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-muted-foreground">
                    {source.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
      {choosing ? (
        <ServerFolderDialog
          title={`Choose the ${EDITION_LABELS[choosing.edition]} Folder`}
          initialPath={choosing.path ?? null}
          isSaving={isUpdating}
          onSelect={(path) => void chooseFolder(choosing, path)}
          close={() => setChoosing(null)}
        />
      ) : null}
      {confirmationDialog}
    </>
  );
};

const DataTab = (props: { onChanged: () => void }) => {
  const [queryReference] = useQueryReference<compendiumDialogSourcesQuery>(
    SourcesQuery,
    {},
  );
  return (
    <ErrorBoundary
      fallback={
        <p className="text-sm text-destructive">
          The compendium folders could not be loaded.
        </p>
      }
    >
      <React.Suspense fallback={null}>
        {queryReference ? (
          <SourceList
            queryReference={queryReference}
            onChanged={props.onChanged}
          />
        ) : null}
      </React.Suspense>
    </ErrorBoundary>
  );
};

const MonsterBrowser = (props: { fetchKey: number }) => {
  const [selected, setSelected] = React.useState<SelectedMonster | null>(null);
  const windowActions = useStatBlockWindowActions();
  const openWindow = (monster: SelectedMonster) =>
    windowActions.open(monster.uid);

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex w-80 shrink-0 flex-col border-r py-3">
        <MonsterSearch
          selectedUid={selected?.uid ?? null}
          onSelect={setSelected}
          onActivate={openWindow}
          wrapItem={(monster, item) => (
            <AddToTokenBagContextMenu
              source={{ type: "monster", uid: monster.uid }}
            >
              {item}
            </AddToTokenBagContextMenu>
          )}
          fetchKey={props.fetchKey}
          emptyMessage="No monsters found. Import a compendium folder in the Data tab."
        />
      </div>
      {selected ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-end border-b px-4 py-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => openWindow(selected)}
            >
              <ExternalLink /> Open in window
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-stat-block">
            <ErrorBoundary
              fallback={
                <p className="p-4 text-sm text-destructive">
                  The stat block could not be loaded.
                </p>
              }
            >
              <React.Suspense fallback={null}>
                <MonsterStatBlock uid={selected.uid} />
              </React.Suspense>
            </ErrorBoundary>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Select a monster from the list.
        </div>
      )}
    </div>
  );
};

/** Manages imported compendium folders and browses their monsters. */
export const CompendiumDialog = (props: {
  close: () => void;
}): React.ReactElement => {
  const [fetchKey, setFetchKey] = React.useState(0);
  return (
    <Dialog open onOpenChange={(open) => !open && props.close()}>
      <DialogContent className="flex h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
        <Tabs defaultValue="monsters" className="flex min-h-0 flex-1 gap-0">
          <DialogHeader className="flex-row items-center gap-6 border-b px-6 py-3">
            <DialogTitle className="flex items-center gap-2 text-xl">
              <BookMarked className="size-5" /> Compendium
            </DialogTitle>
            <DialogDescription className="sr-only">
              Browse compendium monsters and manage imported data.
            </DialogDescription>
            <TabsList>
              <TabsTrigger value="monsters">Monsters</TabsTrigger>
              <TabsTrigger value="data">Data</TabsTrigger>
            </TabsList>
          </DialogHeader>
          <TabsContent value="monsters" className="flex min-h-0 flex-1">
            <MonsterBrowser fetchKey={fetchKey} />
          </TabsContent>
          <TabsContent
            value="data"
            className="min-h-0 flex-1 overflow-y-auto p-6"
          >
            <DataTab onChanged={() => setFetchKey((key) => key + 1)} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
