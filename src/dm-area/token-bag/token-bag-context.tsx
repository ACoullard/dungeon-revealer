import * as React from "react";

export type TokenBagItemKind = "TEMPLATE" | "UNIQUE";

export type TokenBagItemValues = {
  title: string;
  label: string;
  color: string;
  sizeInCells: number;
  tokenImageId: string | null;
  notes: string;
  referenceId: string | null;
  monsterId: string | null;
  isVisibleForPlayers: boolean;
  isMovableByPlayers: boolean;
  isLocked: boolean;
  numberCopies: boolean;
};

export type TokenBagEditorState =
  | {
      type: "create";
      kind: TokenBagItemKind;
      initialValues?: Partial<TokenBagItemValues>;
    }
  | { type: "edit"; id: string };

type TokenBagContextValue = {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  editor: TokenBagEditorState | null;
  /** Opens the bag together with the editor, or closes the editor with `null`. */
  setEditor: (editor: TokenBagEditorState | null) => void;
};

export const TokenBagContext = React.createContext<TokenBagContextValue | null>(
  null,
);

export const TokenBagContextProvider = (props: {
  children: React.ReactNode;
}): React.ReactElement => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [editor, setEditorState] = React.useState<TokenBagEditorState | null>(
    null,
  );
  const value = React.useMemo(
    () => ({
      isOpen,
      setIsOpen,
      editor,
      setEditor: (editor: TokenBagEditorState | null) => {
        setEditorState(editor);
        if (editor) {
          setIsOpen(true);
        }
      },
    }),
    [isOpen, editor],
  );
  return (
    <TokenBagContext.Provider value={value}>
      {props.children}
    </TokenBagContext.Provider>
  );
};
