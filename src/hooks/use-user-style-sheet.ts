import * as React from "react";

export type UserStyleSheet = {
  /** Replaces the rules of the style sheet. */
  setRules: (rules: Array<string>) => void;
};

/**
 * A `<style>` element for CSS that users write in notes, removed on unmount.
 * The rules are unlayered, so they take precedence over the app's Tailwind styles.
 */
export const useUserStyleSheet = (key: string): UserStyleSheet => {
  const elementRef = React.useRef<HTMLStyleElement | null>(null);

  React.useEffect(
    () => () => {
      elementRef.current?.remove();
      elementRef.current = null;
    },
    [key],
  );

  const setRules = React.useCallback(
    (rules: Array<string>) => {
      let element = elementRef.current;
      if (element === null) {
        if (rules.length === 0) {
          return;
        }
        element = document.createElement("style");
        element.dataset.userStyleSheet = key;
        document.head.append(element);
        elementRef.current = element;
      }
      const sheet = element.sheet;
      if (sheet === null) {
        return;
      }
      while (sheet.cssRules.length > 0) {
        sheet.deleteRule(0);
      }
      for (const rule of rules) {
        try {
          sheet.insertRule(rule, sheet.cssRules.length);
        } catch (err) {
          console.warn("Invalid user style rule.", rule, err);
        }
      }
    },
    [key],
  );

  return React.useMemo(() => ({ setRules }), [setRules]);
};
