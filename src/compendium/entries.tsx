import * as React from "react";
import { cn } from "@/lib/utils";
import { asArray, isRecord, type EntryRecord } from "./entry-data";
import { TagText } from "./tag-text";

/** Renders 5etools "entries": strings with inline tags and typed blocks. */

const getEntries = (entry: EntryRecord) =>
  asArray(entry.entries ?? entry.entry ?? entry.items);

const EntryName = (props: { name: unknown }) =>
  typeof props.name === "string" && props.name !== "" ? (
    <b className="italic">
      <TagText text={props.name} />.{" "}
    </b>
  ) : null;

/** Entries whose first paragraph starts with a bold-italic name, as stat block features do. */
export const NamedEntries = (props: {
  name: unknown;
  entries: unknown[];
}): React.ReactElement => {
  const [first, ...rest] = props.entries;
  return (
    <div className="flex flex-col gap-1">
      {typeof first === "string" ? (
        <p>
          <EntryName name={props.name} />
          <TagText text={first} />
        </p>
      ) : (
        <>
          <p>
            <EntryName name={props.name} />
          </p>
          {first === undefined ? null : <Entry entry={first} />}
        </>
      )}
      {rest.map((entry, index) => (
        <Entry key={index} entry={entry} />
      ))}
    </div>
  );
};

export const Entries = (props: {
  entries: unknown[];
  className?: string;
}): React.ReactElement => (
  <div className={cn("flex flex-col gap-1", props.className)}>
    {props.entries.map((entry, index) => (
      <Entry key={index} entry={entry} />
    ))}
  </div>
);

const TableCell = (props: { cell: unknown }) => {
  if (isRecord(props.cell) && props.cell.type === "cell") {
    const roll = isRecord(props.cell.roll) ? props.cell.roll : null;
    if (roll) {
      return (
        <>
          {roll.exact !== undefined
            ? String(roll.exact)
            : `${String(roll.min)}–${String(roll.max)}`}
        </>
      );
    }
    return <Entry entry={props.cell.entry} inline />;
  }
  return <Entry entry={props.cell} inline />;
};

const Table = (props: { entry: EntryRecord }) => {
  const labels = asArray(props.entry.colLabels);
  return (
    <table className="my-1 w-full border-collapse text-left text-[0.95em]">
      {typeof props.entry.caption === "string" ? (
        <caption className="text-left font-bold">
          <TagText text={props.entry.caption} />
        </caption>
      ) : null}
      {labels.length > 0 ? (
        <thead>
          <tr>
            {labels.map((label, index) => (
              <th key={index} className="px-1 font-bold">
                {typeof label === "string" ? <TagText text={label} /> : null}
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {asArray(props.entry.rows).map((row, rowIndex) => (
          <tr key={rowIndex} className="odd:bg-black/5">
            {asArray(isRecord(row) ? row.row : row).map((cell, cellIndex) => (
              <td key={cellIndex} className="px-1 align-top">
                <TableCell cell={cell} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const ListItem = (props: { item: unknown }) => {
  if (isRecord(props.item) && (props.item.type === "item" || props.item.name)) {
    return (
      <NamedEntries name={props.item.name} entries={getEntries(props.item)} />
    );
  }
  return <Entry entry={props.item} />;
};

export const Entry = (props: {
  entry: unknown;
  /** Renders text without a paragraph, e.g. inside table cells. */
  inline?: boolean;
}): React.ReactElement | null => {
  const { entry } = props;
  if (typeof entry === "string") {
    return props.inline ? (
      <TagText text={entry} />
    ) : (
      <p>
        <TagText text={entry} />
      </p>
    );
  }
  if (typeof entry === "number") {
    return <>{entry}</>;
  }
  if (!isRecord(entry)) return null;

  switch (entry.type) {
    case "list":
      return (
        <ul
          className={cn(
            "flex flex-col gap-1 pl-5",
            String(entry.style ?? "").includes("hang")
              ? "list-none pl-2"
              : "list-disc",
          )}
        >
          {asArray(entry.items).map((item, index) => (
            <li key={index}>
              <ListItem item={item} />
            </li>
          ))}
        </ul>
      );
    case "table":
      return <Table entry={entry} />;
    case "inset":
    case "insetReadaloud":
    case "variant":
    case "variantInner":
    case "variantSub":
      return (
        <aside className="my-1 flex flex-col gap-1 rounded-sm border border-stat-block-rule/40 bg-stat-block-inset px-3 py-2">
          {typeof entry.name === "string" ? (
            <h4 className="font-bold">
              {entry.type.startsWith("variant") ? "Variant: " : null}
              <TagText text={entry.name} />
            </h4>
          ) : null}
          <Entries entries={getEntries(entry)} />
        </aside>
      );
    case "quote":
      return (
        <blockquote className="my-1 flex flex-col gap-1 italic">
          <Entries entries={getEntries(entry)} />
          {typeof entry.by === "string" ? (
            <footer className="text-right not-italic">— {entry.by}</footer>
          ) : null}
        </blockquote>
      );
    case "inline":
    case "inlineBlock":
      return (
        <p>
          {getEntries(entry).map((child, index) => (
            <Entry key={index} entry={child} inline />
          ))}
        </p>
      );
    case "link":
      return typeof entry.text === "string" ? <span>{entry.text}</span> : null;
    case "hr":
      return <hr className="my-1 border-stat-block-rule/40" />;
    case "abilityDc":
    case "abilityAttackMod": {
      const attributes = asArray(entry.attributes).join(" or ");
      return (
        <p className="text-center">
          <b>{String(entry.name)} </b>
          {entry.type === "abilityDc"
            ? `save DC = 8 + your proficiency bonus + your ${attributes} modifier`
            : `attack modifier = your proficiency bonus + your ${attributes} modifier`}
        </p>
      );
    }
    case "image":
      return null;
    default:
      if (entry.entries !== undefined || entry.entry !== undefined) {
        return entry.name !== undefined ? (
          <NamedEntries name={entry.name} entries={getEntries(entry)} />
        ) : (
          <Entries entries={getEntries(entry)} />
        );
      }
      return null;
  }
};
