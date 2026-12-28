import * as React from "react";
import { graphql, usePreloadedQuery, type PreloadedQuery } from "react-relay";
import { useSplashShareImageAction } from "./hooks/use-splash-share-image-action";
import type { splashShareImageSharedSplashImageQuery } from "./__generated__/splashShareImageSharedSplashImageQuery.graphql";
import { buildApiUrl } from "./public-url";
import { toast } from "sonner";
import { useViewerRole } from "./authenticated-app-shell";
import { useLiveQueryReference } from "./relay-utilities";

const SplashShareImage_SplashShareImageQuery = graphql`
  query splashShareImageSharedSplashImageQuery @live {
    sharedSplashImage {
      id
      url
    }
  }
`;

export const SplashShareImage = (): React.ReactElement | null => {
  const [queryReference] =
    useLiveQueryReference<splashShareImageSharedSplashImageQuery>(
      SplashShareImage_SplashShareImageQuery,
      {},
    );
  return queryReference ? (
    <SharedSplashImage queryReference={queryReference} />
  ) : null;
};

const SharedSplashImage = (props: {
  queryReference: PreloadedQuery<splashShareImageSharedSplashImageQuery>;
}): React.ReactElement | null => {
  const { sharedSplashImage } =
    usePreloadedQuery<splashShareImageSharedSplashImageQuery>(
      SplashShareImage_SplashShareImageQuery,
      props.queryReference,
    );
  const splashShareImage = useSplashShareImageAction();
  const role = useViewerRole();

  if (sharedSplashImage) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
        onClick={() => {
          if (role === "Player") {
            toast.info("Only a DM can dismiss this view.");
          } else if (role === "DM") {
            splashShareImage(null);
          }
        }}
      >
        <img
          src={buildApiUrl(sharedSplashImage.url)}
          alt="Shared by the DM"
          className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl"
          onClick={(ev) => ev.stopPropagation()}
        />
      </div>
    );
  }

  return null;
};
