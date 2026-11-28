export type Size = { width: number; height: number };

export type DecodeImageRequest = {
  id: number;
  blob: Blob;
  maximumSideLength: number;
  size: Size | null;
};

export type DecodeImageResponse =
  ({ id: number; bitmap: ImageBitmap } & Size) | { id: number; error: string };

const fitInto = (size: Size, maximumSideLength: number): Size | null => {
  const scale = maximumSideLength / Math.max(size.width, size.height);
  return scale < 1
    ? {
        width: Math.round(size.width * scale),
        height: Math.round(size.height * scale),
      }
    : null;
};

/**
 * Decodes an image no larger than `maximumSideLength`. Passing the known image
 * size avoids decoding large images at full size first. Resolves with the
 * bitmap and the size of the source image.
 */
export const decodeImage = async (
  blob: Blob,
  maximumSideLength: number,
  size: Size | null,
): Promise<{ bitmap: ImageBitmap } & Size> => {
  const knownTarget = size && fitInto(size, maximumSideLength);
  if (size && knownTarget) {
    const bitmap = await createImageBitmap(blob, {
      resizeWidth: knownTarget.width,
      resizeHeight: knownTarget.height,
      resizeQuality: "high",
    });
    return { bitmap, ...size };
  }

  const source = await createImageBitmap(blob);
  const sourceSize = { width: source.width, height: source.height };
  const target = fitInto(sourceSize, maximumSideLength);
  if (!target) {
    return { bitmap: source, ...sourceSize };
  }
  try {
    const bitmap = await createImageBitmap(source, {
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: "high",
    });
    return { bitmap, ...sourceSize };
  } finally {
    source.close();
  }
};
