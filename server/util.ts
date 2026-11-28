import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import { randomUUID } from "crypto";
import once from "lodash/once";
import * as express from "express";

/**
 * Helper function for retrieving the correct data directory.
 * In the bundled pkg "binary" we use the execPath.
 */
export const getDefaultDataDirectory = () => {
  const isCaxa = process.argv.includes("--caxa");
  if (isCaxa) {
    return path.resolve(process.cwd(), "data");
  } else {
    return path.resolve(__dirname, "..", "data");
  }
};

export const getTmpDirectory = once(() => fs.realpathSync(os.tmpdir()));

export const getTmpFile = (extension = "") =>
  path.join(getTmpDirectory(), randomUUID() + extension);

export const parseFileExtension = (fileName: string) => {
  const parts = fileName.split(".");
  if (parts.length < 2) return null;
  return parts.pop() || null;
};

export type ReceivedFileUpload = {
  filePath: string;
  fileName: string;
  fileExtension: string | null;
};

/**
 * Pipes the request into busboy and stores the first uploaded file in a tmp file.
 * Resolves once busboy has finished parsing AND the file is fully written to disk.
 * Resolves with `null` if the request contained no file.
 */
export const receiveFileUpload = (
  request: express.Request,
): Promise<ReceivedFileUpload | null> =>
  new Promise((resolve, reject) => {
    let upload: Promise<ReceivedFileUpload> | null = null;

    request.busboy.once(
      "file",
      (
        _fieldName: string,
        file: NodeJS.ReadableStream,
        info: { filename: string },
      ) => {
        const filePath = getTmpFile();
        const writeStream = fs.createWriteStream(filePath);
        upload = new Promise((resolveUpload, rejectUpload) => {
          writeStream.once("close", () =>
            resolveUpload({
              filePath,
              fileName: info.filename,
              fileExtension: parseFileExtension(info.filename),
            }),
          );
          writeStream.once("error", rejectUpload);
          file.once("error", rejectUpload);
        });
        file.pipe(writeStream);
      },
    );
    request.busboy.once("error", reject);
    request.busboy.once("close", () => {
      if (upload === null) {
        resolve(null);
        return;
      }
      upload.then(resolve, reject);
    });

    request.pipe(request.busboy);
  });

/**
 * utility that ensures tasks on a given resource are executed in sequence in order to prevent race conditions etc.
 */
export const createResourceTaskProcessor = () => {
  const queueMap = new Map();
  return (operationIdentifier: string, process: () => unknown) => {
    const queue = (queueMap.get(operationIdentifier) || Promise.resolve())
      .catch(() => undefined)
      .then(process);
    queueMap.set(operationIdentifier, queue);

    // delete inactive queues if no futher task has been added
    // (failures are surfaced to the caller via the returned queue; the cleanup chain must not reject)
    queue
      .catch(() => undefined)
      .finally(() =>
        setTimeout(() => {
          if (queueMap.get(operationIdentifier) === queue) {
            queueMap.delete(operationIdentifier);
          }
        }, 500).unref(),
      );

    return queue;
  };
};

export type RequestWithRole = express.Request & { role: "DM" | "PC" | null };

/** Named route parameters are always strings; only wildcards (`*name`) yield arrays. */
export const routeParam = (request: express.Request, name: string): string => {
  const value = request.params[name];
  if (typeof value !== "string") {
    throw new Error(`Route parameter "${name}" is not a string.`);
  }
  return value;
};

export type RoleMiddleware = {
  dm: express.RequestHandler;
  pc: express.RequestHandler;
};

export const handleUnexpectedError =
  (response: express.Response) => (thrownThing: any) => {
    console.error(thrownThing);
    response.status(500).send({
      data: null,
      error: {
        message: "An unexpected error occured.",
        code: "ERR_UNEXPECTED",
      },
    });
  };
