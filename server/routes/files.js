"use strict";

const express = require("express");
const { handleUnexpectedError, receiveFileUpload } = require("../util");

module.exports = ({ roleMiddleware, fileStorage }) => {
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
    fileStorage
      .resolvePath(req.params.id)
      .then((result) => {
        if (result.error) {
          res.status(404).send("404 - Not found.");
          return;
        }
        res.sendFile(result.data.filePath);
      })
      .catch(handleUnexpectedError(res));
  });

  router.patch("/images/:id", (req, res) => {
    const { id } = req.params;

    fileStorage
      .updateById(id, req.body)
      .then((record) => {
        res.json({
          error: null,
          data: {
            image: record,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  router.delete("/images/:id", (req, res) => {
    const { id } = req.params;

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

  router.get("/images", (req, res) => {
    let offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
    if (Number.isNaN(offset)) {
      offset = 0;
    }

    fileStorage.list(offset).then((list) => {
      res.json({
        error: null,
        data: {
          list,
        },
      });
    });
  });

  return { router };
};
