import * as React from "react";
import { graphql, useLazyLoadQuery } from "react-relay";
import { BookMarked, ExternalLink, Loader2 } from "lucide-react";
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
import { useAsyncMutation } from "../relay-utilities";
import { useConfirmationDialog } from "../hooks/use-confirmation-dialog";
import { MonsterSearch, type SelectedMonster } from "./monster-search";
import { MonsterStatBlock } from "./monster-stat-block";
import { useStatBlockWindowActions } from "./stat-block-windows";
import { AddToTokenBagContextMenu } from "../dm-area/token-bag/add-to-token-bag-menu";
import {
  EDITION_LABELS,
  parseEdition,
  useCompendiumEdition,
  type Edition,
} from "./compendium-edition";
import type { compendiumDialogDatasetsQuery } from "./__generated__/compendiumDialogDatasetsQuery.graphql";
import type { compendiumDialogImportMutation } from "./__generated__/compendiumDialogImportMutation.graphql";
import type { compendiumDialogRemoveMutation } from "./__generated__/compendiumDialogRemoveMutation.graphql";

const DatasetsQuery = graphql`
  query compendiumDialogDatasetsQuery {
    compendiumDatasets {
      id
      name
      folderExists
      edition
      importedAt
      entityCount
      monsterCount
      warningCount
      warnings
    }
  }
`;

const ImportMutation = graphql`
  mutation compendiumDialogImportMutation($input: CompendiumDatasetInput!) {
    compendiumDatasetImport(input: $input) {
      id
      edition
      importedAt
      entityCount
      monsterCount
      warningCount
      warnings
    }
  }
`;

const RemoveMutation = graphql`
  mutation compendiumDialogRemoveMutation($input: CompendiumDatasetInput!) {
    compendiumDatasetRemove(input: $input) {
      removedDatasetId
      dataset {
        id
        edition
        importedAt
        entityCount
        monsterCount
        warningCount
        warnings
      }
    }
  }
`;

const getErrorMessage = (error: unknown) =>
  Array.isArray(error) && typeof error[0]?.message === "string"
    ? (error[0].message as string)
    : error instanceof Error
      ? error.message
      : "Unknown error.";

type Dataset =
  compendiumDialogDatasetsQuery["response"]["compendiumDatasets"][number];

const formatImportStatus = (dataset: Dataset) => {
  if (dataset.importedAt == null) return "Not imported";
  const edition = parseEdition(dataset.edition);
  return [
    edition ? EDITION_LABELS[edition] : null,
    `Imported ${new Date(dataset.importedAt).toLocaleString()}`,
    `${dataset.monsterCount.toLocaleString()} monsters`,
    `${dataset.entityCount.toLocaleString()} entries`,
  ]
    .filter(Boolean)
    .join(" · ");
};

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

const DatasetList = (props: {
  fetchKey: number;
  onChanged: () => void;
}): React.ReactElement => {
  const { compendiumDatasets: datasets } =
    useLazyLoadQuery<compendiumDialogDatasetsQuery>(
      DatasetsQuery,
      {},
      { fetchPolicy: "store-and-network", fetchKey: props.fetchKey },
    );
  const [importDataset] =
    useAsyncMutation<compendiumDialogImportMutation>(ImportMutation);
  const [removeDataset] =
    useAsyncMutation<compendiumDialogRemoveMutation>(RemoveMutation);
  const [pending, setPending] = React.useState<string | null>(null);
  const [confirmationDialog, showConfirmationDialog] = useConfirmationDialog();

  const run = async (
    name: string,
    action: () => Promise<unknown>,
    success: string,
  ) => {
    setPending(name);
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

  if (datasets.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No compendium folders found. Put folders of 5etools-format data into the{" "}
        <code>compendium_data</code> folder of the data directory, then reopen
        this dialog.
      </p>
    );
  }

  const importedEditions = new Set(
    datasets.map((dataset) => parseEdition(dataset.edition)).filter(Boolean),
  );

  return (
    <>
      {importedEditions.size > 1 ? <EditionToggle /> : null}
      <ul className="flex flex-col divide-y rounded-md border">
        {datasets.map((dataset) => (
          <li key={dataset.id} className="flex flex-col gap-2 p-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-medium">{dataset.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {formatImportStatus(dataset)}
                  {dataset.folderExists ? "" : " · folder missing"}
                </p>
              </div>
              {pending === dataset.name ? (
                <Loader2 className="size-4 animate-spin text-muted-foreground" />
              ) : null}
              {dataset.folderExists ? (
                <Button
                  size="sm"
                  variant={dataset.importedAt == null ? "default" : "outline"}
                  disabled={pending !== null}
                  onClick={() =>
                    run(
                      dataset.name,
                      () =>
                        importDataset({
                          variables: { input: { name: dataset.name } },
                        }),
                      `Imported "${dataset.name}".`,
                    )
                  }
                >
                  {dataset.importedAt == null ? "Import" : "Re-import"}
                </Button>
              ) : null}
              {dataset.importedAt != null ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={pending !== null}
                  onClick={() =>
                    showConfirmationDialog({
                      header: `Remove "${dataset.name}"?`,
                      body: "Its imported data is deleted; the folder stays. Tokens keep their links and show the stat block again after a new import.",
                      confirmButtonText: "Remove",
                      onConfirm: () =>
                        run(
                          dataset.name,
                          () =>
                            removeDataset({
                              variables: { input: { name: dataset.name } },
                            }),
                          `Removed "${dataset.name}".`,
                        ),
                    })
                  }
                >
                  Remove
                </Button>
              ) : null}
            </div>
            {dataset.warningCount > 0 ? (
              <details className="text-xs">
                <summary className="cursor-pointer text-amber-700">
                  {dataset.warningCount} warning
                  {dataset.warningCount === 1 ? "" : "s"}
                </summary>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-muted-foreground">
                  {dataset.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
      {confirmationDialog}
    </>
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
            <ErrorBoundary
              fallback={
                <p className="text-sm text-destructive">
                  The compendium folders could not be loaded.
                </p>
              }
            >
              <React.Suspense fallback={null}>
                <DatasetList
                  fetchKey={fetchKey}
                  onChanged={() => setFetchKey((key) => key + 1)}
                />
              </React.Suspense>
            </ErrorBoundary>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
