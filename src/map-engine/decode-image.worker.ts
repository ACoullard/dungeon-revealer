import {
  decodeImage,
  DecodeImageRequest,
  DecodeImageResponse,
} from "./decode-image";

// Browsers resize images on the calling thread, so large images are decoded here.
self.onmessage = async (event: MessageEvent<DecodeImageRequest>) => {
  const { id, blob, maximumSideLength, size } = event.data;
  let response: DecodeImageResponse;
  try {
    response = { id, ...(await decodeImage(blob, maximumSideLength, size)) };
  } catch (error) {
    response = { id, error: String(error) };
  }
  self.postMessage(response, {
    transfer: "bitmap" in response ? [response.bitmap] : [],
  });
};
