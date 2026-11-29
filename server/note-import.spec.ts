import { expect, it } from "vitest";
import { parseNoteData } from "./note-import";

it("correctly parses some input", () => {
  const content = `---
id: dr-wiki-notes
title: Dungeon Revealer Notes
is_entry_point: false
---

foo
---
bar
`;
  expect(parseNoteData(content)).toMatchInlineSnapshot(`
    Object {
      "content": "foo
    ---
    bar
    ",
      "id": "dr-wiki-notes",
      "isEntryPoint": false,
      "sanitizedContent": "foo
    bar",
      "title": "Dungeon Revealer Notes",
    }
  `);
});
