import { Router } from "express";
import multer from "multer";
import { env } from "../config/env";
import { authMiddleware } from "../middleware/auth";
import { uploadHandler, listHandler, getHandler, statusHandler, uploadVersionHandler, deleteHandler } from "../controllers/documentController";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxFileSizeMb * 1024 * 1024, files: 1 },
});

export const documentsRouter = Router();
documentsRouter.use(authMiddleware);
documentsRouter.post("/upload", upload.single("file"), uploadHandler);
documentsRouter.get("/", listHandler);
documentsRouter.get("/:id", getHandler);
documentsRouter.get("/:id/status", statusHandler);
documentsRouter.post("/:id/versions", upload.single("file"), uploadVersionHandler);
documentsRouter.delete("/:id", deleteHandler);
