import * as React from "react";
import { z } from "zod";

const SoundMode = z.enum(["all", "dice-only", "none"]);
type SoundModeType = z.infer<typeof SoundMode>;

const STORAGE_KEY = "settings.sound";

const readSoundMode = (): SoundModeType => {
  try {
    return SoundMode.catch("all").parse(
      window.localStorage.getItem(STORAGE_KEY),
    );
  } catch {
    return "all";
  }
};

const writeSoundMode = (value: SoundModeType) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage may be unavailable (e.g. blocked by the browser).
  }
};

type ContextType = {
  value: SoundModeType;
  setValue: (value: SoundModeType) => void;
};

const Context = React.createContext<ContextType>({
  setValue: writeSoundMode,
  value: "all",
});

export const SoundSettingsProvider: React.FC<React.PropsWithChildren<{}>> = (
  props,
) => {
  const [state, setState] = React.useState<ContextType>(() => ({
    setValue: (value) => {
      writeSoundMode(value);
      setState((state) => ({
        ...state,
        value,
      }));
    },
    value: readSoundMode(),
  }));

  return <Context.Provider value={state}>{props.children}</Context.Provider>;
};

export const useSoundSettings = () => React.useContext(Context);
