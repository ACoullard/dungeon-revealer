import * as express from "express";
import * as fs from "fs-extra";
import * as unzipper from "unzipper";
import type { DatabaseSync } from "node:sqlite";
import * as notes from "../notes-lib";
import * as util from "../util";

type ImportNoteResult =
  | {
      data: null;
      error: {
        code: string;
        message: string;
      };
    }
  | { data: { message: string }; error: null };

const importNoteWithReport = async (
  deps: { db: DatabaseSync },
  name: string,
  content: string,
): Promise<ImportNoteResult> => {
  try {
    await notes.importNote(deps, content);
    return { data: { message: `Successfully imported ${name}.` }, error: null };
  } catch (err) {
    return {
      data: null,
      error: {
        code: "FAILED_IMPORT",
        message: `Failed importing '${name}': ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }
};

type Dependencies = {
  db: DatabaseSync;
  roleMiddleware: util.RoleMiddleware;
};

export default ({ db, roleMiddleware }: Dependencies) => {
  const router = express.Router();

  router.post("/notes/import", roleMiddleware.dm, (request, response) => {
    request.setTimeout(0);
    request.pipe(request.busboy);

    let hasFile = false;

    request.busboy.once(
      "file",
      (fieldname: string, file: fs.ReadStream, info: any) => {
        const filename = info.filename;
        hasFile = true;
        let amountOfImportedRecords = 0;
        let amountOfFailedRecords = 0;

        if (filename.endsWith(".md")) {
          const chunks = [] as Uint8Array[];
          file.on("data", (chunk) => {
            chunks.push(
              new Uint8Array(
                typeof chunk === "string" ? Buffer.from(chunk) : chunk,
              ),
            );
          });

          file.on("end", () => {
            const noteContents = Buffer.concat(chunks).toString();
            importNoteWithReport({ db }, filename, noteContents).then(
              (result) => {
                if (result.error === null) {
                  amountOfImportedRecords = amountOfImportedRecords + 1;
                } else {
                  amountOfFailedRecords = amountOfFailedRecords + 1;
                }

                response.write(
                  `\n` +
                    JSON.stringify({
                      amountOfImportedRecords,
                      amountOfFailedRecords,
                      latest: result,
                    }),
                );
                response.end();
              },
            );
          });
        } else if (filename.endsWith(".zip")) {
          const tmpFile = util.getTmpFile(".zip");
          file.pipe(fs.createWriteStream(tmpFile)).on("finish", async () => {
            const entries = fs
              .createReadStream(tmpFile)
              .pipe(unzipper.Parse({ forceStream: true }));

            for await (const entry of entries as AsyncIterable<unzipper.Entry>) {
              if (entry.type === "File" && entry.path.endsWith(".md")) {
                const noteContents = (await entry.buffer()).toString();

                const result = await importNoteWithReport(
                  { db },
                  entry.path,
                  noteContents,
                );
                if (result.error === null) {
                  amountOfImportedRecords = amountOfImportedRecords + 1;
                } else {
                  amountOfFailedRecords = amountOfFailedRecords + 1;
                }
                response.write(
                  `\n` +
                    JSON.stringify({
                      amountOfImportedRecords,
                      amountOfFailedRecords,
                      latest: result,
                    }),
                );
              } else {
                entry.autodrain();
              }
            }
            response.end();
            await fs.unlink(tmpFile);
          });
        }
      },
    );

    request.busboy.once("close", () => {
      if (hasFile) {
        return;
      }
      response.status(422).json({ data: null, error: "No file was sent." });
    });
  });

  return router;
};
