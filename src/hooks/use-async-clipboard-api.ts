import * as React from "react";

type ClipboardApi = {
  clipboard: Clipboard;
  ClipboardItem: typeof ClipboardItem;
};

export const getAsyncClipboardApi: () => ClipboardApi | null = () => {
  if (
    typeof window === "undefined" ||
    typeof window.navigator.clipboard?.write !== "function" ||
    typeof window.ClipboardItem === "undefined"
  ) {
    return null;
  }
  return {
    ClipboardItem: window.ClipboardItem,
    clipboard: window.navigator.clipboard,
  };
};

/**
 * React hook for feature detecting the AsyncClipboard API which allows copying blobs to the clipboard.
 * learn more here: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/write
 */
export const useAsyncClipboardApi = () => {
  const api = React.useMemo(() => getAsyncClipboardApi(), []);
  return api;
};
