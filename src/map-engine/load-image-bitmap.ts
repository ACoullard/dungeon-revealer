import type {
  DecodeImageRequest,
  DecodeImageResponse,
  Size,
} from "./decode-image";

let worker: Worker | null = null;
let nextRequestId = 0;
const pendingRequests = new Map<
  number,
  (response: DecodeImageResponse) => void
>();

const decodeInWorker = (
  blob: Blob,
  maximumSideLength: number,
  size: Size | null,
) => {
  if (!worker) {
    worker = new Worker(new URL("./decode-image.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event: MessageEvent<DecodeImageResponse>) => {
      pendingRequests.get(event.data.id)?.(event.data);
      pendingRequests.delete(event.data.id);
    };
  }
  const request: DecodeImageRequest = {
    id: nextRequestId++,
    blob,
    maximumSideLength,
    size,
  };
  return new Promise<{ bitmap: ImageBitmap } & Size>((resolve, reject) => {
    pendingRequests.set(request.id, (response) =>
      "error" in response
        ? reject(new Error(response.error))
        : resolve(response),
    );
    worker!.postMessage(request);
  });
};

/**
 * Fetches and decodes an image off the main thread. Resolves with the bitmap
 * and the size of the source image. Images larger than `maximumSideLength`
 * are decoded at a reduced size; passing their known `size` saves decoding
 * them at full size first.
 */
export const loadImageBitmap = async (
  url: string,
  options: {
    authorization: string | null;
    signal?: AbortSignal;
    maximumSideLength?: number;
    size?: Size;
  },
): Promise<{ bitmap: ImageBitmap } & Size> => {
  const response = await fetch(url, {
    signal: options.signal,
    headers: options.authorization
      ? { Authorization: `Bearer ${options.authorization}` }
      : undefined,
  });
  if (!response.ok) {
    throw new Error(`Failed to load '${url}': ${response.status}`);
  }
  const blob = await response.blob();
  if (options.maximumSideLength === undefined) {
    const bitmap = await createImageBitmap(blob);
    return { bitmap, width: bitmap.width, height: bitmap.height };
  }
  return decodeInWorker(blob, options.maximumSideLength, options.size ?? null);
};
