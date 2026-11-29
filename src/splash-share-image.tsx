import * as React from "react";
import { graphql, useLazyLoadQuery } from "react-relay";
import { useSplashShareImageAction } from "./hooks/use-splash-share-image-action";
import type { splashShareImageSharedSplashImageQuery } from "./__generated__/splashShareImageSharedSplashImageQuery.graphql";
import { StyledModalBackdrop } from "./modal";
import styled from "@emotion/styled";
import { buildApiUrl } from "./public-url";
import { toast } from "sonner";
import { useViewerRole } from "./authenticated-app-shell";

const SplashShareImage_SplashShareImageQuery = graphql`
  query splashShareImageSharedSplashImageQuery @live {
    sharedSplashImage {
      id
      url
    }
  }
`;
const LightBoxImage = styled.img`
  max-width: 90vw;
  max-height: 90vh;
  overflow: scroll;
`;

export const SplashShareImage = (): React.ReactElement | null => {
  const { sharedSplashImage } =
    useLazyLoadQuery<splashShareImageSharedSplashImageQuery>(
      SplashShareImage_SplashShareImageQuery,
      {},
      { fetchPolicy: "store-and-network" },
    );
  const splashShareImage = useSplashShareImageAction();
  const role = useViewerRole();

  if (sharedSplashImage) {
    return (
      <StyledModalBackdrop
        onClick={() => {
          if (role === "Player") {
            toast.info("Only a DM can dismiss this view.");
          } else if (role === "DM") {
            splashShareImage(null);
          }
        }}
      >
        <LightBoxImage
          src={buildApiUrl(sharedSplashImage.url)}
          onClick={(ev) => ev.stopPropagation()}
        />
      </StyledModalBackdrop>
    );
  }

  return null;
};
