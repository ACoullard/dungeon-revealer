import { applyFogOperation } from "./fog-operations";
import type {
  FogWorkerRequest,
  FogWorkerResponse,
} from "./fog-worker-protocol";

/**
 * Keeps a copy of the fog on a canvas by replaying the edits made on the GPU,
 * so the fog can be encoded without reading it back on the main thread.
 */
let context: OffscreenCanvasRenderingContext2D | null = null;
let queue = Promise.resolve();

const respond = (response: FogWorkerResponse) =>
  self.postMessage(response, {
    transfer: response.type === "loaded" ? [response.bitmap] : [],
  });

const handle = async (request: FogWorkerRequest) => {
  switch (request.type) {
    case "load": {
      const canvas = new OffscreenCanvas(request.width, request.height);
      context = canvas.getContext("2d")!;
      if (request.image) {
        const image = await createImageBitmap(request.image);
        // Fog images saved at another resolution are resampled.
        context.drawImage(image, 0, 0, request.width, request.height);
        image.close();
      }
      respond({
        type: "loaded",
        id: request.id,
        bitmap: await createImageBitmap(canvas),
      });
      return;
    }
    case "apply": {
      for (const operation of request.operations) {
        applyFogOperation(context!, operation);
      }
      return;
    }
    case "export": {
      const image = await (context!.canvas as OffscreenCanvas).convertToBlob({
        type: "image/png",
      });
      respond({ type: "exported", id: request.id, image });
      return;
    }
  }
};

self.onmessage = (event: MessageEvent<FogWorkerRequest>) => {
  const request = event.data;
  queue = queue
    .then(() => handle(request))
    .catch((error) => {
      if ("id" in request) {
        respond({ type: "error", id: request.id, message: String(error) });
      } else {
        console.error(error);
      }
    });
};
