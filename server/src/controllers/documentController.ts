import type { Response } from "express";
import { prisma } from "../config/prisma";
import type { AuthRequest } from "../middleware/auth";
import { requireUserId } from "../middleware/auth";
import { ok } from "../utils/response";
import { badRequest, notFound } from "../utils/errors";
import { storage, newStorageKey } from "../services/storage";
import { assertUploadable, getDocumentForUser, deleteDocumentForUser, processVersion } from "../services/documentProcessing";
import { detectKind } from "../services/extractor";

function publicDocument(d: {
  id: string; filename: string; originalName: string; mimeType: string; fileSize: number;
  status: string; errorMessage: string | null; activeVersionId: string | null;
  createdAt: Date; updatedAt: Date;
  versions?: Array<{ id: string; version: number; status: string; pageCount: number | null; scannedPages: number; createdAt: Date; errorMessage: string | null }>;
}) {
  // Never expose storage keys / paths.
  return {
    id: d.id, filename: d.filename, originalName: d.originalName, mimeType: d.mimeType,
    fileSize: d.fileSize, status: d.status, errorMessage: d.errorMessage,
    activeVersionId: d.activeVersionId, createdAt: d.createdAt, updatedAt: d.updatedAt,
    versions: d.versions?.map((v) => ({ id: v.id, version: v.version, status: v.status, pageCount: v.pageCount, scannedPages: v.scannedPages, createdAt: v.createdAt, errorMessage: v.errorMessage })),
  };
}

export async function uploadHandler(req: AuthRequest, res: Response) {
  const userId = requireUserId(req);
  const file = (req as AuthRequest & { file?: Express.Multer.File }).file;
  if (!file) throw badRequest("No file uploaded. Choose a PDF, DOCX, TXT or CSV file.");
  assertUploadable(file.mimetype, file.originalname, file.size);
  const kind = detectKind(file.mimetype, file.originalname);
  if (!kind) throw badRequest("Unsupported file type.");
  const storageKey = newStorageKey(userId, file.originalname);
  await storage.put(storageKey, file.buffer);
  const doc = await prisma.document.create({
    data: {
      userId, filename: file.originalname, originalName: file.originalname,
      mimeType: file.mimetype, fileSize: file.size, status: "UPLOADED",
      versions: { create: { version: 1, storageKey, fileSize: file.size, status: "UPLOADED" } },
    },
    include: { versions: true },
  });
  const version = doc.versions[0];
  // Fire-and-forget processing; the client polls GET /:id/status.
  void processVersion(version.id);
  return ok(res, { document: publicDocument(doc) }, 201);
}

export async function listHandler(req: AuthRequest, res: Response) {
  const userId = requireUserId(req);
  const docs = await prisma.document.findMany({
    where: { userId }, orderBy: { createdAt: "desc" },
    include: { versions: { orderBy: { version: "desc" } } },
  });
  return ok(res, { documents: docs.map(publicDocument) });
}

export async function getHandler(req: AuthRequest, res: Response) {
  const doc = await getDocumentForUser(req.params.id, requireUserId(req));
  return ok(res, { document: publicDocument(doc) });
}

export async function statusHandler(req: AuthRequest, res: Response) {
  const doc = await getDocumentForUser(req.params.id, requireUserId(req));
  const active = doc.versions.find((v) => v.id === doc.activeVersionId);
  return ok(res, {
    status: doc.status,
    documentId: doc.id,
    activeVersion: active ? { version: active.version, status: active.status, pageCount: active.pageCount, scannedPages: active.scannedPages } : null,
    errorMessage: doc.errorMessage,
  });
}

export async function uploadVersionHandler(req: AuthRequest, res: Response) {
  const userId = requireUserId(req);
  const doc = await getDocumentForUser(req.params.id, userId);
  const file = (req as AuthRequest & { file?: Express.Multer.File }).file;
  if (!file) throw badRequest("No file uploaded.");
  assertUploadable(file.mimetype, file.originalname, file.size);
  const nextVersion = Math.max(...doc.versions.map((v) => v.version), 0) + 1;
  const storageKey = newStorageKey(userId, file.originalname);
  await storage.put(storageKey, file.buffer);
  const version = await prisma.documentVersion.create({
    data: { documentId: doc.id, version: nextVersion, storageKey, fileSize: file.size, status: "UPLOADED" },
  });
  // Old version stays active until the new one succeeds (see processVersion).
  await prisma.document.update({ where: { id: doc.id }, data: { status: "PROCESSING" } });
  void processVersion(version.id);
  // Return the updated document (same shape as the upload and get endpoints),
  // so the client can swap it into its list. Returning only `{ version }` here
  // used to crash the dashboard: the client read `document.id` of undefined.
  const updated = await prisma.document.findUnique({
    where: { id: doc.id },
    include: { versions: { orderBy: { version: "desc" } } },
  });
  if (!updated) throw notFound("Document not found");
  return ok(res, { document: publicDocument(updated) }, 201);
}

export async function deleteHandler(req: AuthRequest, res: Response) {
  await deleteDocumentForUser(req.params.id, requireUserId(req));
  return ok(res, { deleted: true });
}

export function notFoundDoc(_req: AuthRequest, _res: Response) {
  throw notFound("Document not found");
}
