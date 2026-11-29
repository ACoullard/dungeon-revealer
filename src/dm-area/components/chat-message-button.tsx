import * as React from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NumberInput } from "@/components/number-input";
import { z } from "zod";
import { useMessageAddMutation } from "../../chat/message-add-mutation";
import { TemplateContext } from "./html-container";

const ComplexOptionModel = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("select"),
    options: z.array(z.object({ label: z.string(), value: z.unknown() })),
    label: z.string().optional(),
  }),
  z.object({
    type: z.literal("number"),
    value: z.number(),
    label: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().optional(),
  }),
  z.object({
    type: z.literal("text"),
    value: z.string(),
    label: z.string().optional(),
  }),
]);

const parseComplexOption = (key: string, input: string) => {
  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    return null;
  }
  const result = ComplexOptionModel.safeParse(json);
  if (!result.success) return null;
  const value = result.data;
  switch (value.type) {
    case "number":
      return {
        ...value,
        label: value.label ?? key,
        min: value.min ?? value.value - 10,
        max: value.max ?? value.value + 10,
        step: value.step ?? 1,
      };
    case "text":
    case "select":
      return {
        ...value,
        label: value.label ?? key,
      };
  }
};

type ComplexOption = Exclude<ReturnType<typeof parseComplexOption>, null>;

const getVariableProps = (props: { [key: string]: any }) =>
  Object.entries(props)
    .filter(
      ([key, value]) => key.startsWith("var-") && typeof value === "string",
    )
    .map(([name, value]) => ({
      name: name.replace("var-", ""),
      value,
    }));

type VariablesMap = Map<string, string>;

export const ChatMessageButton = ({
  children,
  templateId,
  ...props
}: {
  message?: string;
  templateId?: string;
  children?: React.ReactNode;
  [key: string]: unknown;
}): React.ReactElement => {
  const templateMap = React.useContext(TemplateContext);
  let message = props.message;

  const controls = new Map<string, ComplexOption>();
  const variables: VariablesMap = new Map();

  if (templateId) {
    const template = templateMap.get(templateId);
    if (template == null) {
      message = "ERROR: Cannot find template";
    } else {
      for (const [name, variable] of template.variables.entries()) {
        if (variable.value.type === "plainAttributeValue") {
          const maybeJSONValue = parseComplexOption(name, variable.value.value);
          if (maybeJSONValue) {
            controls.set(name, maybeJSONValue);
          }
        } else if (variable.value.type === "stringAttributeValue") {
          variables.set(name, variable.value.value);
        }
      }
      message = template.content;

      const replaceVariables = getVariableProps(props);

      for (const { name, value } of replaceVariables) {
        message = message.replace(new RegExp(`{{${name}}}`, "g"), value);
      }
    }
  } else if (!message) {
    message = "ERROR: Cannot find template";
  }

  return (
    <ComplexChatMessageButton
      message={message}
      controls={controls}
      variables={variables}
    >
      {children}
    </ComplexChatMessageButton>
  );
};

type ControlValue = string | number | { label: string; value: unknown };

const getInitialValue = (control: ComplexOption): ControlValue => {
  switch (control.type) {
    case "select":
      return control.options[0];
    case "number":
    case "text":
      return control.value;
  }
};

const ControlInput = (props: {
  id: string;
  control: ComplexOption;
  value: ControlValue;
  onChange: (value: ControlValue) => void;
}): React.ReactElement => {
  const { control } = props;
  switch (control.type) {
    case "select":
      return (
        <Select
          value={String(
            control.options.findIndex((option) => option === props.value),
          )}
          onValueChange={(index) =>
            props.onChange(control.options[Number(index)])
          }
        >
          <SelectTrigger id={props.id} size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {control.options.map((option, index) => (
              <SelectItem key={index} value={String(index)}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case "number":
      return (
        <NumberInput
          id={props.id}
          className="h-8"
          min={control.min}
          max={control.max}
          step={control.step}
          value={props.value as number}
          onValueChange={props.onChange}
        />
      );
    case "text":
      return (
        <Input
          id={props.id}
          className="h-8"
          value={props.value as string}
          onChange={(ev) => props.onChange(ev.target.value)}
        />
      );
  }
};

const ComplexChatMessageButton = (props: {
  message: string;
  controls: Map<string, ComplexOption>;
  children?: React.ReactNode;
  variables: VariablesMap;
}) => {
  const messageAdd = useMessageAddMutation();
  const idPrefix = React.useId();
  const [state, setState] = React.useState((): Record<string, ControlValue> =>
    Object.fromEntries(
      Array.from(props.controls, ([name, control]) => [
        name,
        getInitialValue(control),
      ]),
    ),
  );

  const send = () => {
    if (!props.message) {
      return;
    }
    messageAdd({
      rawContent: props.message,
      variables: JSON.stringify({
        ...Object.fromEntries(props.variables.entries()),
        ...state,
      }),
    });
  };

  return (
    <span className="inline-flex align-middle">
      <Button
        variant="outline"
        size="xs"
        className={props.controls.size > 0 ? "rounded-r-none" : undefined}
        onClick={send}
      >
        {props.children}
      </Button>
      {props.controls.size > 0 ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon-xs"
              className="rounded-l-none border-l-0"
              aria-label="Roll with options"
            >
              <ChevronRight />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="right" className="flex w-60 flex-col gap-3">
            {Array.from(props.controls, ([name, control]) => (
              <div key={name} className="flex flex-col gap-1.5">
                <Label htmlFor={`${idPrefix}-${name}`}>{control.label}</Label>
                <ControlInput
                  id={`${idPrefix}-${name}`}
                  control={control}
                  value={state[name]}
                  onChange={(value) =>
                    setState((state) => ({ ...state, [name]: value }))
                  }
                />
              </div>
            ))}
            <Button size="sm" onClick={send}>
              Roll with Modification
            </Button>
          </PopoverContent>
        </Popover>
      ) : null}
    </span>
  );
};
