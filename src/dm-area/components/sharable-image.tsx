import * as React from "react";
import { Maximize2, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildApiUrl } from "../../public-url";
import { useShareImageAction } from "../../hooks/use-share-image-action";
import { ImageLightBoxModal } from "../../image-lightbox-modal";
import { useSplashShareImageAction } from "../../hooks/use-splash-share-image-action";
import { useViewerRole } from "../../authenticated-app-shell";

export const SharableImage = (props: { id: string }): React.ReactElement => {
  const [showLightboxImage, setShowLightBoxImage] = React.useState(false);
  const shareImage = useShareImageAction();
  const splashShareImage = useSplashShareImageAction();
  const role = useViewerRole();
  const imageUrl = buildApiUrl(`/images/${props.id}`);

  const actions = [
    ...(role === "DM"
      ? [
          {
            label: "Splash Share",
            icon: <Share2 />,
            onClick: () => splashShareImage(props.id),
          },
        ]
      : []),
    {
      label: "Share to Chat",
      icon: <MessageCircle />,
      onClick: () => shareImage(props.id),
    },
    {
      label: "Maximize",
      icon: <Maximize2 />,
      onClick: () => setShowLightBoxImage(true),
    },
  ];

  return (
    <span className="group relative block">
      <img
        src={imageUrl}
        alt=""
        className="inline-block max-w-full"
        onDoubleClick={(ev) => {
          ev.preventDefault();
          setShowLightBoxImage(true);
        }}
      />
      <span className="absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        {actions.map((action) => (
          <Button
            key={action.label}
            size="icon-xs"
            variant="secondary"
            className="shadow-sm"
            aria-label={action.label}
            title={action.label}
            onClick={action.onClick}
          >
            {action.icon}
          </Button>
        ))}
      </span>
      {showLightboxImage ? (
        <ImageLightBoxModal
          src={imageUrl}
          close={() => setShowLightBoxImage(false)}
        />
      ) : null}
    </span>
  );
};
