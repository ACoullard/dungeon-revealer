import express from "express";
import * as path from "path";
import type { EventEmitter } from "events";
import type { MapEntity, Maps } from "../maps";
import type { Settings } from "../settings";
import { resolveTilePath } from "../map-tiles";
import {
  handleUnexpectedError,
  receiveFileUpload,
  RequestWithRole,
  routeParam,
  RoleMiddleware,
} from "../util";

const respondMapDoesNotExist = (res: express.Response, mapId: string) =>
  res.status(404).json({
    data: null,
    error: {
      message: `Map with id '${mapId}' does not exist.`,
      code: "ERR_MAP_DOES_NOT_EXIST",
    },
  });

const respondNoFileSent = (res: express.Response) =>
  res.status(422).json({ data: null, error: "No file was sent." });

export default ({
  roleMiddleware,
  maps,
  settings,
  emitter,
}: {
  roleMiddleware: RoleMiddleware;
  maps: Maps;
  settings: Settings;
  emitter: EventEmitter;
}) => {
  const router = express.Router();

  router.get("/map/:id/map", roleMiddleware.pc, (req, res) => {
    const map = maps.get(routeParam(req, "id"));
    if (!map) {
      return respondMapDoesNotExist(res, routeParam(req, "id"));
    } else if (!map.mapPath) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${routeParam(req, "id")}' does not have a map image yet.`,
          code: "ERR_MAP_NO_IMAGE",
        },
      });
    }

    return res.sendFile(path.join(maps.getBasePath(map), map.mapPath));
  });

  router.get(
    "/map/:id/tiles/:version/:level/:file",
    roleMiddleware.pc,
    (req, res) => {
      const map = maps.get(routeParam(req, "id"));
      if (!map) {
        return respondMapDoesNotExist(res, routeParam(req, "id"));
      }
      const tilePath = resolveTilePath(
        maps.getBasePath(map),
        routeParam(req, "version"),
        routeParam(req, "level"),
        routeParam(req, "file"),
      );
      if (!tilePath) {
        return res.status(404).end();
      }
      // Tile URLs contain the image hash, so their content never changes.
      res.set("Cache-Control", "private, max-age=31536000, immutable");
      return res.sendFile(tilePath, { cacheControl: false }, (error) => {
        if (error && !res.headersSent) {
          res.status(404).end();
        }
      });
    },
  );

  router.get("/map/:id/fog", roleMiddleware.dm, (req, res) => {
    const map = maps.get(routeParam(req, "id"));
    if (!map) {
      return respondMapDoesNotExist(res, routeParam(req, "id"));
    } else if (!map.fogProgressPath) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${routeParam(req, "id")}' does not have a fog image yet.`,
          code: "ERR_MAP_NO_FOG",
        },
      });
    }
    return res.sendFile(path.join(maps.getBasePath(map), map.fogProgressPath));
  });

  router.get("/map/:id/fog-live", roleMiddleware.pc, (req, res) => {
    const map = maps.get(routeParam(req, "id"));
    if (!map) {
      return respondMapDoesNotExist(res, routeParam(req, "id"));
    } else if (!map.fogLivePath) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Map with id '${routeParam(req, "id")}' does not have a fog image yet.`,
          code: "ERR_MAP_NO_FOG",
        },
      });
    }

    return res.sendFile(path.join(maps.getBasePath(map), map.fogLivePath));
  });

  router.post("/map/:id/map", roleMiddleware.dm, (req, res) => {
    receiveFileUpload(req)
      .then(async (upload) => {
        if (upload === null) return respondNoFileSent(res);
        const map = await maps.updateMapImage(routeParam(req, "id"), {
          filePath: upload.filePath,
          fileExtension: upload.fileExtension,
        });
        res.status(200).json({ error: null, data: map });
      })
      .catch(handleUnexpectedError(res));
  });

  router.post("/map/:id/fog", roleMiddleware.dm, (req, res) => {
    receiveFileUpload(req)
      .then(async (upload) => {
        if (upload === null) return respondNoFileSent(res);
        const map = await maps.updateFogProgressImage(
          routeParam(req, "id"),
          upload.filePath,
        );
        emitter.emit("invalidate", `Map:${map.id}`);
        res.status(200).json({ error: null, data: map });
      })
      .catch(handleUnexpectedError(res));
  });

  router.post("/map/:id/send", roleMiddleware.dm, (req, res) => {
    receiveFileUpload(req)
      .then(async (upload) => {
        if (upload === null) return respondNoFileSent(res);
        const map = await maps.updateFogLiveImage(
          routeParam(req, "id"),
          upload.filePath,
        );
        settings.set("currentMapId", map.id);
        emitter.emit("invalidate", "Query.activeMap");
        res.json({ error: null, data: map });
      })
      .catch(handleUnexpectedError(res));
  });

  router.get("/map", roleMiddleware.pc, (req, res) => {
    res.json({
      error: null,
      data: {
        currentMapId: settings.get("currentMapId"),
        maps: maps.getAll(),
      },
    });
  });

  router.get("/map/:id", roleMiddleware.dm, (req, res) => {
    const map = maps.get(routeParam(req, "id"));
    if (!map) {
      return respondMapDoesNotExist(res, routeParam(req, "id"));
    }

    return res.status(200).json({
      data: map,
    });
  });

  router.patch("/map/:id", roleMiddleware.dm, (req, res) => {
    const map = maps.get(routeParam(req, "id"));
    if (!map) {
      return respondMapDoesNotExist(res, routeParam(req, "id"));
    }
    const updates: Partial<MapEntity> & { gridColor?: string } = {};

    if (req.body.title) {
      updates.title = req.body.title;
    }
    if (req.body.grid) {
      updates.grid = req.body.grid;
      updates.showGrid = true;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "showGrid")) {
      updates.showGrid = req.body.showGrid;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "showGridToPlayers")) {
      updates.showGridToPlayers = req.body.showGridToPlayers;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "gridColor")) {
      updates.gridColor = req.body.gridColor;
    }

    (Object.keys(updates).length > 0
      ? maps.updateMapSettings(map.id, updates)
      : Promise.resolve(map)
    )
      .then((map) => {
        res.json({
          error: null,
          data: {
            map,
          },
        });
      })
      .catch(handleUnexpectedError(res));
  });

  router.patch("/map/:id/token/:tokenId", roleMiddleware.pc, (req, res) => {
    const { role } = req as RequestWithRole;
    const map = maps.get(routeParam(req, "id"));
    if (!map) {
      return respondMapDoesNotExist(res, routeParam(req, "id"));
    }

    const token = map.tokens.find(
      (token) => token.id === routeParam(req, "tokenId"),
    );
    if (!token || (role === "PC" && token.isVisibleForPlayers === false)) {
      return res.status(404).json({
        data: null,
        error: {
          message: `Token with id '${routeParam(req, "tokenId")}' does not exist.`,
          code: "ERR_TOKEN_DOES_NOT_EXIST",
        },
      });
    }

    let updates = {};

    if (
      role === "DM" ||
      (role === "PC" &&
        token.isLocked === false &&
        token.isMovableByPlayers === true)
    ) {
      updates = { ...updates, x: req.body.x, y: req.body.y };
    }

    if (role === "DM") {
      updates = {
        ...updates,
        type: req.body.type,
        label: req.body.label,
        color: req.body.color,
        radius: req.body.radius,
        rotation: req.body.rotation,
        isVisibleForPlayers: req.body.isVisibleForPlayers,
        isLocked: req.body.isLocked,
        isMovableByPlayers: req.body.isMovableByPlayers,
        title: req.body.title,
        description: req.body.description,
        reference: req.body.reference,
        tokenImageId: req.body.tokenImageId,
      };
    }

    maps
      .updateToken(map.id, routeParam(req, "tokenId"), updates)
      .then(({ map }) => {
        res.json({
          error: null,
          data: {
            map,
          },
        });
        emitter.emit("invalidate", `Map:${map.id}`);
      })
      .catch(handleUnexpectedError(res));
  });

  return { router };
};
