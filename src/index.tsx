import * as React from "react";
import { loader } from "@monaco-editor/react";
import { createRoot } from "react-dom/client";
import { getUrlPrefix, buildUrl } from "./public-url";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { registerSoundPlayback } from "./register-sound-playback";
import "./index.css";

loader.config({
  paths: {
    vs: buildUrl(`/monaco-editor/${import.meta.env.VITE_MONACO_VERSION}/vs`),
  },
});

const element = document.querySelector("#root");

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
    case "/display": {
      const { DisplayArea } = await import("./display-area");
      component = (
        <DisplayArea password={urlSearchParameter.get("password") || null} />
      );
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
        <TooltipProvider delayDuration={300}>
          {component}
          <Toaster position="top-center" closeButton richColors />
        </TooltipProvider>
      </React.StrictMode>,
    );
  }
};

registerSoundPlayback();
main();
