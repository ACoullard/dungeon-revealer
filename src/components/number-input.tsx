import * as React from "react";
import { Input } from "@/components/ui/input";

/** A number field that keeps incomplete input (such as "" or "1.") while typing. */
export const NumberInput = ({
  value,
  onValueChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (value: number) => void;
}): React.ReactElement => {
  const [text, setText] = React.useState(String(value));
  const [previousValue, setPreviousValue] = React.useState(value);
  if (value !== previousValue) {
    setPreviousValue(value);
    if (Number(text) !== value) {
      setText(String(value));
    }
  }

  return (
    <Input
      type="number"
      value={text}
      onChange={(ev) => {
        setText(ev.target.value);
        const parsed = ev.target.valueAsNumber;
        if (!Number.isNaN(parsed)) {
          onValueChange(parsed);
        }
      }}
      {...props}
    />
  );
};
