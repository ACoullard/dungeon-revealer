import * as React from "react";
import { cn } from "@/lib/utils";
import { DiceRollResultContext, DiceRollType } from "./chat-message";

export const FormattedDiceRoll = (props: {
  index: string;
  reference?: string;
}) => {
  const index = parseInt(props.index, 10);
  const isReference = !!props.reference;
  const diceRoll = React.useContext(DiceRollResultContext)[
    isReference ? "referencedDiceRolls" : "diceRolls"
  ][index];
  return <DiceRoll diceRoll={diceRoll} />;
};

const boxClassName = "rounded-sm border bg-background px-1 py-0.5";

export const DiceRoll = (props: { diceRoll: DiceRollType }) => {
  return (
    <span className="pr-1">
      <span className={boxClassName}>
        {props.diceRoll.detail.map((node) => {
          switch (node.__typename) {
            case "DiceRollDiceRollNode":
              return node.rollResults.map((result, index) => (
                <span key={index}>
                  <span className={cn(result.crossedOut && "line-through")}>
                    <span
                      className={cn(
                        result.category !== "DEFAULT" && "font-bold",
                        result.category === "MIN" && "text-red-800",
                        result.category === "MAX" && "text-green-700",
                      )}
                    >
                      {result.result}
                    </span>{" "}
                    ({result.dice})
                  </span>
                  {index + 1 === node.rollResults.length ? null : " + "}{" "}
                </span>
              ));
            case "%other":
              return null;
            default:
              return node.content + " ";
          }
        })}
      </span>
      <span className="py-0.5 pl-0.5">{" = "}</span>
      <span className={cn(boxClassName, "font-bold")}>
        {props.diceRoll.result}
      </span>
    </span>
  );
};
