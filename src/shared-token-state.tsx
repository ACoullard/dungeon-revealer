import * as React from "react";
import create from "zustand";
import shallow from "zustand/shallow";

export type SharedTokenStateStore = {
  /** Ids of the selected tokens. */
  selectedItems: ReadonlySet<string>;
  toggleSelectItem: (tokenId: string) => void;
  setSelectedItem: (tokenId: string) => void;
  setSelectedItems: (tokenIds: ReadonlyArray<string>) => void;
  addSelectedItems: (tokenIds: ReadonlyArray<string>) => void;
  clearSelectedItems: () => void;
  removeSelectItem: (tokenId: string) => void;
};

const createStore = () =>
  create<SharedTokenStateStore>((set, get) => ({
    selectedItems: new Set(),
    toggleSelectItem: (tokenId) => {
      const selectedItems = new Set(get().selectedItems);
      if (selectedItems.has(tokenId)) {
        selectedItems.delete(tokenId);
      } else {
        selectedItems.add(tokenId);
      }
      set({ selectedItems });
    },
    setSelectedItem: (tokenId) => {
      set({ selectedItems: new Set([tokenId]) });
    },
    setSelectedItems: (tokenIds) => {
      set({ selectedItems: new Set(tokenIds) });
    },
    addSelectedItems: (tokenIds) => {
      set({ selectedItems: new Set([...get().selectedItems, ...tokenIds]) });
    },
    clearSelectedItems: () => {
      const state = get();
      if (state.selectedItems.size) {
        set({ selectedItems: new Set() });
      }
    },
    removeSelectItem: (tokenId) => {
      const state = get();
      if (state.selectedItems.has(tokenId)) {
        const selectedItems = new Set(state.selectedItems);
        selectedItems.delete(tokenId);
        set({ selectedItems });
      }
    },
  }));

export const SharedTokenStateStoreContext = React.createContext<ReturnType<
  typeof createStore
> | null>(null);

type ArrayOrOne<T> = T | Array<T>;

export const SharedTokenStateProvider = (props: {
  children: ArrayOrOne<React.ReactElement | React.ReactNode | null>;
}) => {
  const [store] = React.useState(createStore);
  return (
    <SharedTokenStateStoreContext.Provider value={store}>
      {props.children}
    </SharedTokenStateStoreContext.Provider>
  );
};

const useSharedTokenStateStore = () =>
  React.useContext(SharedTokenStateStoreContext);

const useSharedTokenStateStoreStrict = () => {
  const store = useSharedTokenStateStore();
  if (!store) {
    throw new Error("Store is not present.");
  }

  return store;
};

type TokenSelectionSelectorResult = {
  isSelected: boolean;
  toggleItem: SharedTokenStateStore["toggleSelectItem"];
  setSelectedItem: SharedTokenStateStore["setSelectedItem"];
  clearSelectedItems: SharedTokenStateStore["clearSelectedItems"];
};

const createTokenSelectionSelector =
  (tokenId: string) =>
  (store: SharedTokenStateStore): TokenSelectionSelectorResult => ({
    isSelected: store.selectedItems.has(tokenId),
    toggleItem: store.toggleSelectItem,
    setSelectedItem: store.setSelectedItem,
    clearSelectedItems: store.clearSelectedItems,
  });
const noop = () => undefined;
const noopTokenSelection: TokenSelectionSelectorResult = {
  isSelected: false,
  toggleItem: noop,
  setSelectedItem: noop,
  clearSelectedItems: noop,
};

export const useTokenSelection = (
  tokenId: string,
): TokenSelectionSelectorResult => {
  const selector = React.useMemo(
    () => createTokenSelectionSelector(tokenId),
    [tokenId],
  );
  const store = useSharedTokenStateStore();

  // ensure cleanup when the token is unmounted.
  React.useEffect(
    () => () => {
      if (store) {
        store.getState().removeSelectItem(tokenId);
      }
    },
    [tokenId],
  );
  return store ? store(selector, shallow) : noopTokenSelection;
};

const clearTokenSelectionSelector = (store: SharedTokenStateStore) =>
  store.clearSelectedItems;

export const useClearTokenSelection = () =>
  useSharedTokenStateStore()?.(clearTokenSelectionSelector) ?? noop;

const selectedItemsSelector = (store: SharedTokenStateStore) =>
  [store.selectedItems, store.clearSelectedItems] as const;
export const useSelectedItems = () =>
  useSharedTokenStateStoreStrict()(selectedItemsSelector, shallow);

const emptySelection: ReadonlySet<string> = new Set();
const selectionSelector = (store: SharedTokenStateStore) => store.selectedItems;

/** The selected token ids; empty where tokens cannot be selected. */
export const useTokenSelectionIds = () =>
  useSharedTokenStateStore()?.(selectionSelector) ?? emptySelection;

const selectionActionsSelector = (store: SharedTokenStateStore) => ({
  select: store.setSelectedItem,
  selectMany: store.setSelectedItems,
  addMany: store.addSelectedItems,
  toggle: store.toggleSelectItem,
  clear: store.clearSelectedItems,
});

/** `null` where tokens cannot be selected. */
export const useTokenSelectionActions = () =>
  useSharedTokenStateStore()?.(selectionActionsSelector, shallow) ?? null;
