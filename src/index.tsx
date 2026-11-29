import * as React from "react";
import { loader } from "@monaco-editor/react";
import { createRoot } from "react-dom/client";
import { CacheProvider } from "@emotion/react";
import createCache from "@emotion/cache";
import { ChakraProvider } from "@chakra-ui/react";
import { getUrlPrefix, buildUrl } from "./public-url";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { chakraTheme } from "./chakra-compat";
import { Modal } from "./modal";
import * as UserStyleSheetOrchestrator from "./user-style-sheet-orchestrator";
import { registerSoundPlayback } from "./register-sound-playback";
import "./index.css";

loader.config({
  paths: {
    vs: buildUrl(`/monaco-editor/${import.meta.env.VITE_MONACO_VERSION}/vs`),
  },
});

const emotionCache = createCache({ key: "chache" });
emotionCache.compat = true;

const element = document.querySelector("#root");

// Listen to tab events to enable outlines (accessibility improvement)
document.body.addEventListener("keyup", (ev) => {
  /* tab */
  if (ev.keyCode === 9) {
    document.body.classList.remove("no-focus-outline");
  }
});

const pathname = window.location.pathname.replace(getUrlPrefix(), "");

const urlSearchParameter = new URLSearchParams(window.location.search);

const main = async () => {
  let component: React.ReactElement;
  switch (pathname) {
    case "/dm": {
      const { DmArea } = await import("./dm-area/dm-area");
      component = <DmArea />;
      break;
    }
    default: {
      const isMapOnly = urlSearchParameter.get("map_only") !== null;
      const password = urlSearchParameter.get("password");

      const { PlayerArea } = await import("./player-area");
      component = (
        <PlayerArea isMapOnly={isMapOnly} password={password || ""} />
      );
    }
  }
  if (element) {
    createRoot(element).render(
      <React.StrictMode>
        <CacheProvider value={emotionCache}>
          <ChakraProvider theme={chakraTheme} resetCSS={false}>
            <UserStyleSheetOrchestrator.Provider>
              <Modal.Provider>
                <TooltipProvider delayDuration={300}>
                  {component}
                  <Toaster position="top-center" closeButton richColors />
                </TooltipProvider>
              </Modal.Provider>
            </UserStyleSheetOrchestrator.Provider>
          </ChakraProvider>
        </CacheProvider>
      </React.StrictMode>,
    );
  }
};

registerSoundPlayback();
main();
