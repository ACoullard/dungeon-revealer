import * as React from "react";
import { RgbaStringColorPicker } from "react-colorful";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { isColor } from "./color-lib";
import { useResetState } from "./hooks/use-reset-state";

export const ColorPickerInput = (props: {
  id?: string;
  color: string;
  onChange: (color: string) => void;
}): React.ReactElement => {
  const [value, setValue] = useResetState(props.color, [props.color]);

  return (
    <div className="flex">
      <Input
        id={props.id}
        className="rounded-r-none"
        value={value}
        onChange={(ev) => {
          const value = ev.target.value;
          if (isColor(value)) {
            props.onChange(value);
          }
          setValue(value);
        }}
      />
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Pick a color"
            className="w-12 shrink-0 rounded-r-md border border-l-0 shadow-xs"
            style={{ backgroundColor: value }}
          />
        </PopoverTrigger>
        <PopoverContent className="w-auto p-2">
          <RgbaStringColorPicker
            color={value}
            onChange={(value: string) => {
              setValue(value);
              props.onChange(value);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
};
