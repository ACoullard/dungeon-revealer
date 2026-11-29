import express from "express";
import type { FileStorage } from "../file-storage";
import {
  handleUnexpectedError,
  receiveFileUpload,
  RoleMiddleware,
  routeParam,
} from "../util";

export default ({
  roleMiddleware,
  fileStorage,
}: {
  roleMiddleware: RoleMiddleware;
  fileStorage: FileStorage;
}) => {
  const router = express.Router();

  router.post("/images", roleMiddleware.dm, (req, res) => {
    receiveFileUpload(req)
      .then(async (upload) => {
        if (upload === null) {
          return res
            .status(422)
            .json({ data: null, error: "No file was sent." });
        }
        const record = await fileStorage.store(upload);
        res.json({ error: null, data: { item: record } });
      })
      .catch(handleUnexpectedError(res));
  });

  router.get("/images/:id", (req, res) => {
    try {
      const result = fileStorage.resolvePath(req.params.id);
      if (result.error) {
        res.status(404).send("404 - Not found.");
        return;
      }
      res.sendFile(result.data.filePath);
    } catch (error) {
      handleUnexpectedError(res)(error);
    }
  });

  router.patch("/images/:id", roleMiddleware.dm, (req, res) => {
    const id = routeParam(req, "id");

    try {
      const record = fileStorage.updateById(id, req.body);
      res.json({ error: null, data: { image: record } });
    } catch (error) {
      handleUnexpectedError(res)(error);
    }
  });

  router.delete("/images/:id", roleMiddleware.dm, (req, res) => {
    const id = routeParam(req, "id");

    fileStorage
      .deleteById(id)
      .then(() => {
        res.json({
          error: null,
          data: {
            deletedImageId: id,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  router.get("/images", roleMiddleware.dm, (req, res) => {
    const offsetParam = req.query.offset;
    let offset =
      typeof offsetParam === "string" ? parseInt(offsetParam, 10) : 0;
    if (Number.isNaN(offset)) {
      offset = 0;
    }

    try {
      res.json({ error: null, data: { list: fileStorage.list(offset) } });
    } catch (error) {
      handleUnexpectedError(res)(error);
    }
  });

  return { router };
};
