import { expect, it } from "vitest";
import os from "os";
import * as lib from "./token-bag-db";
import { initialize } from "./database";

const prepareDB = () =>
  initialize({ dataPath: os.tmpdir(), databasePath: ":memory:" });

const props: lib.TokenBagItemProps = {
  title: "Goblin",
  label: "G",
  color: "#00ff00",
  sizeInCells: 1,
  tokenImageId: null,
  notes: "HP 7",
  noteReferenceId: "note-1",
  monsterId: "goblin|mm",
  isVisibleForPlayers: true,
  isMovableByPlayers: false,
  isLocked: false,
  numberCopies: true,
};

it("creates, updates and deletes items", () => {
  const deps = { db: prepareDB() };
  const id = lib.createTokenBagItem(deps, { kind: "template", props });
  expect(lib.getTokenBagItemById(deps, id)).toMatchObject({
    id,
    kind: "template",
    ...props,
  });

  lib.updateTokenBagItem(deps, {
    id,
    props: { ...props, title: "Hobgoblin", tokenImageId: "image-1" },
  });
  expect(lib.getTokenBagItemById(deps, id)).toMatchObject({
    title: "Hobgoblin",
    tokenImageId: "image-1",
    numberCopies: true,
  });

  lib.deleteTokenBagItem(deps, id);
  expect(lib.getTokenBagItemById(deps, id)).toBe(null);
});

it("lists items by title and filters them", () => {
  const deps = { db: prepareDB() };
  lib.createTokenBagItem(deps, {
    kind: "unique",
    props: { ...props, title: "strahd" },
  });
  lib.createTokenBagItem(deps, { kind: "template", props });
  lib.createTokenBagItem(deps, {
    kind: "template",
    props: { ...props, title: "Bat swarm" },
  });

  const titles = (titleFilter: string | null) =>
    lib.getTokenBagItems(deps, { titleFilter }).map((item) => item.title);
  expect(titles(null)).toEqual(["Bat swarm", "Goblin", "strahd"]);
  expect(titles("b")).toEqual(["Bat swarm", "Goblin"]);
});
