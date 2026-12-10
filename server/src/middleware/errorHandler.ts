import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/errors";
import { fail } from "../utils/response";

/** Safe error messages only — never leak stack traces, SQL, or document
 *  content to the client. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) return fail(res, err.status, err.message);
  // Multer file-size / upload errors
  const anyErr = err as { code?: string; message?: string };
  if (anyErr?.code === "LIMIT_FILE_SIZE") {
    return fail(res, 413, "File is too large. See the upload limit shown on the upload form.");
  }
  if (anyErr?.code === "LIMIT_UNEXPECTED_FILE") {
    return fail(res, 400, "Unexpected file field. Upload a single document file.");
  }
  console.error("[error]", err instanceof Error ? err.message : err);
  return fail(res, 500, "Something went wrong. Please try again.");
}
