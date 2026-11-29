import * as React from "react";
import { Textarea } from "@/components/ui/textarea";
import { useMessageAddMutation } from "./message-add-mutation";
import { usePersistedState } from "../hooks/use-persisted-state";

const useRawChatHistory = () =>
  usePersistedState<Array<string>>("chat.history", {
    encode: (value) => JSON.stringify(value),
    decode: (rawValue) => {
      if (typeof rawValue !== "string") {
        return [];
      }
      try {
        const value = JSON.parse(rawValue);
        if (
          Array.isArray(value) &&
          value.every((value) => typeof value === "string")
        ) {
          return value;
        }
      } catch {}
      return [];
    },
  });

const useChatHistory = (size = 10): [string[], (text: string) => void] => {
  const [data, setData] = useRawChatHistory();

  const pushValue = React.useCallback(
    (text: string) => {
      setData((data) => {
        const newData = [text, ...data];
        if (newData.length > size) {
          newData.splice(size, newData.length - size);
        }
        return newData;
      });
    },
    [size],
  );

  return [data, pushValue];
};

export const ChatTextArea = (): React.ReactElement => {
  const [value, setValue] = React.useState("");
  const [chatHistory, pushToHistory] = useChatHistory();
  const offset = React.useRef(-1);

  const messageAdd = useMessageAddMutation();

  const submit = () => {
    if (value.trim() === "") return;
    messageAdd({
      rawContent: value,
    });
    setValue("");
    pushToHistory(value);
    offset.current = -1;
  };

  return (
    <Textarea
      aria-label="Chat message"
      placeholder="Write something!"
      className="field-sizing-fixed h-28 shrink-0 resize-none bg-muted/50 text-sm"
      value={value}
      onChange={(ev) => setValue(ev.currentTarget.value)}
      onKeyDown={(ev) => {
        // Keeps typing from triggering global keyboard shortcuts.
        ev.stopPropagation();
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          submit();
        } else if (ev.key === "ArrowUp" && ev.shiftKey) {
          offset.current = Math.min(offset.current + 1, chatHistory.length - 1);
          setValue((value) => chatHistory[offset.current] || value);
        } else if (ev.key === "ArrowDown" && ev.shiftKey) {
          offset.current = Math.max(offset.current - 1, -1);
          if (offset.current === -1) {
            setValue("");
          } else {
            setValue((value) => chatHistory[offset.current] || value);
          }
        }
      }}
    />
  );
};
