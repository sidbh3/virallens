import { Router } from "express";
import multer from "multer";
import { env } from "../config/env";
import { authMiddleware } from "../middleware/auth";
import { uploadHandler, listHandler, getHandler, statusHandler, uploadVersionHandler, deleteHandler } from "../controllers/documentController";
import { asyncHandler } from "../utils/asyncHandler";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxFileSizeMb * 1024 * 1024, files: 1 },
});

export const documentsRouter = Router();
documentsRouter.use(authMiddleware);
documentsRouter.post("/upload", upload.single("file"), asyncHandler(uploadHandler));
documentsRouter.get("/", asyncHandler(listHandler));
documentsRouter.get("/:id", asyncHandler(getHandler));
documentsRouter.get("/:id/status", asyncHandler(statusHandler));
documentsRouter.post("/:id/versions", upload.single("file"), asyncHandler(uploadVersionHandler));
documentsRouter.delete("/:id", asyncHandler(deleteHandler));
