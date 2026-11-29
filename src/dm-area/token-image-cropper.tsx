import * as React from "react";
import type { Area } from "react-easy-crop/types";
import type CropperType from "react-easy-crop";
import useMeasure from "react-use-measure";
import { graphql, useLazyLoadQuery } from "react-relay";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { loadImage } from "../util";
import { tokenImageCropper_TokenLibraryImagesQuery } from "./__generated__/tokenImageCropper_TokenLibraryImagesQuery.graphql";

const TokenLibraryImagesQuery = graphql`
  query tokenImageCropper_TokenLibraryImagesQuery($sourceImageSha256: String!) {
    tokenImages(first: 20, sourceImageSha256: $sourceImageSha256) {
      edges {
        node {
          id
          title
          url
        }
      }
    }
  }
`;

type CropSize = {
  width: number;
  height: number;
  minZoom: number;
  maxZoom: number;
};

/** A square crop that fits the container, with zoom limits relative to the image. */
const computeCropSize = (
  image: { width: number; height: number },
  bounds: { width: number; height: number },
): CropSize => {
  const minBoundSide = Math.min(bounds.width - 30, bounds.height - 30);
  const sideLength = Math.min(
    minBoundSide,
    image.width > image.height ? image.height : image.width,
  );
  return {
    width: sideLength,
    height: sideLength,
    minZoom:
      sideLength / (image.width > image.height ? image.height : image.width),
    maxZoom: (image.width * 4) / sideLength,
  };
};

export const TokenImageCropper = (props: {
  imageUrl: string;
  initialImageTitle: string;
  sourceImageHash: string;
  onConfirm: (
    params:
      | {
          type: "File";
          file: File;
          title: string;
        }
      | {
          type: "TokenImage";
          tokenImageId: string;
        },
  ) => unknown;
  onClose: () => void;
}): React.ReactElement => {
  const [crop, setCrop] = React.useState({ x: 0, y: 0 });
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = React.useState<Area | null>(
    null,
  );
  const [title, setTitle] = React.useState(props.initialImageTitle);
  const { tokenImages } =
    useLazyLoadQuery<tokenImageCropper_TokenLibraryImagesQuery>(
      TokenLibraryImagesQuery,
      { sourceImageSha256: props.sourceImageHash },
    );

  const [imageDimensions, setImageDimensions] = React.useState<{
    width: number;
    height: number;
  } | null>(null);
  const [ref, bounds] = useMeasure();
  const cropperRef = React.useRef<CropperType | null>();

  const cropSize = React.useMemo(() => {
    const image = cropperRef.current?.imageRef;
    if (!imageDimensions || !image || bounds.height === 0) {
      return null;
    }
    return computeCropSize(
      { width: image.width, height: image.height },
      bounds,
    );
  }, [imageDimensions, bounds]);

  React.useEffect(() => {
    if (cropSize) {
      setZoom((zoom) =>
        Math.min(Math.max(zoom, cropSize.minZoom), cropSize.maxZoom),
      );
    }
  }, [cropSize]);

  const existingImages = tokenImages?.edges ?? [];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.onClose();
        }
      }}
    >
      <DialogContent className="flex h-[90vh] w-[95vw] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl md:flex-row">
        <div ref={ref} className="relative min-h-64 flex-1 bg-neutral-900">
          <React.Suspense fallback={null}>
            <Cropper
              // @ts-expect-error: react-easy-crop's class type has no ref in its props.
              ref={cropperRef}
              image={props.imageUrl}
              crop={crop}
              rotation={rotation}
              minZoom={cropSize?.minZoom ?? 1}
              maxZoom={cropSize?.maxZoom ?? 1}
              zoom={zoom}
              onRotationChange={setRotation}
              onCropChange={setCrop}
              onCropComplete={(_: Area, croppedAreaPixels: Area) => {
                setCroppedAreaPixels(croppedAreaPixels);
              }}
              onZoomChange={setZoom}
              onMediaLoaded={(size: { width: number; height: number }) => {
                setImageDimensions(size);
              }}
              cropSize={cropSize ?? undefined}
            />
          </React.Suspense>
        </div>
        <div className="flex w-full flex-col gap-5 overflow-y-auto border-l p-6 md:w-80">
          <DialogHeader>
            <DialogTitle>Token Image</DialogTitle>
            <DialogDescription>
              Choose the square part of the image to use for the token.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Label htmlFor="token-image-zoom">Zoom</Label>
            <Slider
              id="token-image-zoom"
              min={cropSize?.minZoom ?? 1}
              max={cropSize?.maxZoom ?? 1}
              step={0.01}
              value={[zoom]}
              onValueChange={([zoom]) => setZoom(zoom)}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="token-image-rotation">Rotation</Label>
            <Slider
              id="token-image-rotation"
              min={0}
              max={360}
              step={1}
              value={[rotation]}
              onValueChange={([rotation]) => setRotation(rotation)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="token-image-title">Title</Label>
            <Input
              id="token-image-title"
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
            />
          </div>
          {existingImages.length ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">
                Token images from this source
              </h3>
              <ul className="flex flex-col gap-2">
                {existingImages.map((edge) => (
                  <li key={edge.node.id} className="flex items-center gap-3">
                    <img
                      src={edge.node.url}
                      alt=""
                      className="size-12 shrink-0 rounded-full border object-cover"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {edge.node.title}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        props.onConfirm({
                          type: "TokenImage",
                          tokenImageId: edge.node.id,
                        });
                      }}
                    >
                      Use
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <DialogFooter className="mt-auto">
            <Button variant="outline" onClick={props.onClose}>
              Cancel
            </Button>
            <Button
              disabled={croppedAreaPixels === null}
              onClick={async () => {
                if (!croppedAreaPixels) {
                  return;
                }
                const file = await cropImage(
                  props.imageUrl,
                  croppedAreaPixels,
                  rotation,
                );
                props.onConfirm({ type: "File", file, title });
              }}
            >
              Confirm
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const Cropper = React.lazy(() => import("react-easy-crop"));

const cropImage = async (imageUrl: string, crop: Area, rotation: number) => {
  const image = await loadImage(imageUrl).promise;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  const maxSize = Math.max(image.width, image.height);
  const safeArea = 2 * ((maxSize / 2) * Math.sqrt(2));

  // set each dimensions to double largest dimension to allow for a safe area for the
  // image to rotate in without being clipped by canvas context
  canvas.width = safeArea;
  canvas.height = safeArea;

  // translate canvas context to a central location on image to allow rotating around the center.
  ctx.translate(safeArea / 2, safeArea / 2);
  ctx.rotate(degreeToRadian(rotation));
  ctx.translate(-safeArea / 2, -safeArea / 2);

  ctx.drawImage(
    image,
    safeArea / 2 - image.width * 0.5,
    safeArea / 2 - image.height * 0.5,
  );
  const data = ctx.getImageData(0, 0, safeArea, safeArea);

  // set canvas width to final desired crop size - this will clear existing context
  canvas.width = crop.width;
  canvas.height = crop.height;

  // paste generated rotate image with correct offsets for x,y crop values.
  ctx.putImageData(
    data,
    Math.round(0 - safeArea / 2 + image.width * 0.5 - crop.x),
    Math.round(0 - safeArea / 2 + image.height * 0.5 - crop.y),
  );

  return await new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        return reject(new Error("Unexpected error."));
      }
      resolve(new File([blob], "image.webp"));
    }, "image/webp");
  });
};

const degreeToRadian = (degree: number) => (degree * Math.PI) / 180;
