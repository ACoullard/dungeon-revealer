import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getTagUrl, parseTags, stripTags, TagText } from "./tag-text";

const render = (text: string) => renderToStaticMarkup(<TagText text={text} />);

describe("parseTags", () => {
  it("splits text and top-level tags", () => {
    expect(parseTags("Cast {@spell fire {@b bolt}} now")).toEqual([
      { kind: "text", text: "Cast " },
      { kind: "tag", tag: "spell", content: "fire {@b bolt}" },
      { kind: "text", text: " now" },
    ]);
  });

  it("keeps unterminated tags as text", () => {
    expect(parseTags("broken {@spell")).toEqual([
      { kind: "text", text: "broken {@spell" },
    ]);
  });
});

describe("TagText", () => {
  it("formats attacks like the book", () => {
    expect(
      render(
        "{@atk mw} {@hit 4} to hit. {@h}5 ({@damage 1d6 + 2}) slashing damage. {@dc 13}",
      ),
    ).toBe(
      "<i>Melee Weapon Attack:</i> +4 to hit. <i>Hit: </i>5 (1d6 + 2) slashing damage. DC 13",
    );
    expect(render("{@atk mw,rw}")).toBe(
      "<i>Melee or Ranged Weapon Attack:</i>",
    );
    expect(render("{@recharge 5} {@recharge}")).toBe(
      "(Recharge 5–6) (Recharge 6)",
    );
  });

  it("formats 2024 attack rolls and saving throw effects", () => {
    expect(render("{@atkr m,r} {@hit 4}")).toBe(
      "<i>Melee or Ranged Attack Roll:</i> +4",
    );
    expect(
      render(
        "{@actSave con} {@dc 12}. {@actSaveFail 1} A. {@actSaveFail 2} B. {@actSaveFailBy 5} C. {@actSaveSuccess} D. {@actSaveSuccessOrFail} E.",
      ),
    ).toBe(
      "<i>Constitution Saving Throw:</i> DC 12. <i>First Failure:</i> A. <i>Second Failure:</i> B. <i>Failure by 5 or More:</i> C. <i>Success:</i> D. <i>Failure or Success:</i> E.",
    );
    expect(render("{@actTrigger} Hit. {@actResponse d}{@actSave wis}")).toBe(
      "<i>Trigger:</i> Hit. <i>Response—</i><i>Wisdom Saving Throw:</i>",
    );
  });

  it("links tags with a known 5e.tools page and shows the display text", () => {
    expect(render("{@spell fireball|PHB|big boom}")).toBe(
      '<a href="https://5e.tools/spells.html#fireball_phb" target="_blank" rel="noreferrer noopener" class="italic underline decoration-dotted underline-offset-2 hover:decoration-solid">big boom</a>',
    );
  });

  it("shows other tags as text", () => {
    expect(render("{@class wizard|PHB}")).toBe("wizard");
  });
});

describe("getTagUrl", () => {
  it("falls back to the default source", () => {
    expect(getTagUrl("creature", "Hill Giant's Pet")).toBe(
      "https://5e.tools/bestiary.html#hill%20giant%27s%20pet_mm",
    );
    expect(getTagUrl("class", "wizard")).toBe(null);
  });
});

describe("stripTags", () => {
  it("keeps the display text of nested tags", () => {
    expect(stripTags("A {@b {@spell light||glowing}} orb")).toBe(
      "A glowing orb",
    );
  });
});
