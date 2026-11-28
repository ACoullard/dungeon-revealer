import type { FogOperation } from "./fog-operations";

export type FogWorkerRequest =
  | {
      type: "load";
      id: number;
      width: number;
      height: number;
      image: Blob | null;
    }
  | { type: "apply"; operations: Array<FogOperation> }
  | { type: "export"; id: number };

export type FogWorkerResponse =
  | { type: "loaded"; id: number; bitmap: ImageBitmap }
  | { type: "exported"; id: number; image: Blob }
  | { type: "error"; id: number; message: string };
