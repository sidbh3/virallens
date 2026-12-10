import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { storage } from "./storage";
import { extractDocument, detectKind } from "./extractor";
import { chunkPages } from "./chunker";
import { embedTexts } from "./openai";
import { badRequest, notFound } from "../utils/errors";

/**
 * Full processing pipeline for one document version. Runs async (fire and
 * forget from the upload handler) and is the ONLY place a version becomes
 * READY. Any failure marks the version (and the document, when it has no
 * active version) FAILED — never partially READY.
 */
export async function processVersion(versionId: string): Promise<void> {
  const version = await prisma.documentVersion.findUnique({
    where: { id: versionId },
    include: { document: true },
  });
  if (!version) return;
  const documentId = version.documentId;
  const userId = version.document.userId;
  try {
    await prisma.documentVersion.update({ where: { id: versionId }, data: { status: "PROCESSING" } });
    await prisma.document.update({ where: { id: documentId }, data: { status: "PROCESSING" } });

    const buffer = await storage.get(version.storageKey);
    const kind = detectKind(version.document.mimeType, version.document.originalName);
    if (!kind) throw new Error("Unsupported document type");
    const extraction = await extractDocument(kind, buffer);
    if (!extraction.text || extraction.text.trim().length === 0) {
      throw new Error("No readable text could be extracted from this document. It may be empty or fully scanned — see the scanned-pages note.");
    }
    const chunks = chunkPages(extraction.pages, { maxTokens: env.chunkTokens, overlapTokens: env.chunkOverlap });
    if (chunks.length === 0) throw new Error("No readable text could be extracted from this document.");
    const embeddings = await embedTexts(chunks.map((c) => c.content));

    // Store chunks + embeddings, then atomically switch the active version.
    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = embeddings[i];
        const vectorLiteral = `[${embedding.join(",")}]`;
        // Insert via raw SQL: Prisma cannot write the vector column.
        const created = await tx.documentChunk.create({
          data: {
            userId,
            documentId,
            versionId,
            content: chunk.content,
            pageNumber: chunk.pageNumber,
            chunkIndex: chunk.chunkIndex,
          },
        });
        await tx.$executeRaw`UPDATE "DocumentChunk" SET embedding = ${vectorLiteral}::vector WHERE id = ${created.id}::uuid`;
      }
      await tx.documentVersion.update({
        where: { id: versionId },
        data: { status: "READY", pageCount: extraction.pageCount, scannedPages: extraction.scannedPages },
      });
      await tx.document.update({
        where: { id: documentId },
        data: { status: "READY", activeVersionId: versionId },
      });
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Document processing failed";
    console.error(`[processing] version ${versionId} failed:`, message);
    await prisma.documentVersion.update({
      where: { id: versionId },
      data: { status: "FAILED", errorMessage: message.slice(0, 500) },
    }).catch(() => undefined);
    // Only mark the document FAILED if it has no working active version.
    const doc = await prisma.document.findUnique({ where: { id: documentId } });
    if (doc && !doc.activeVersionId) {
      await prisma.document.update({ where: { id: documentId }, data: { status: "FAILED", errorMessage: message.slice(0, 500) } }).catch(() => undefined);
    }
  }
}

export async function getDocumentForUser(documentId: string, userId: string) {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    include: { versions: { orderBy: { version: "desc" } }, activeVersion: true },
  });
  if (!doc) throw notFound("Document not found");
  return doc;
}

export async function deleteDocumentForUser(documentId: string, userId: string): Promise<void> {
  const doc = await getDocumentForUser(documentId, userId);
  const storageKeys = doc.versions.map((v) => v.storageKey);
  // Void citations pointing at this document in chat history, keeping the
  // message text. (Messages themselves belong to the user's conversations
  // and are not deleted — only the document reference is removed.)
  const conversations = await prisma.conversation.findMany({ where: { userId }, select: { id: true } });
  const convIds = conversations.map((c) => c.id);
  if (convIds.length) {
    const messages = await prisma.chatMessage.findMany({
      where: { conversationId: { in: convIds }, role: "assistant" },
    });
    for (const m of messages) {
      const cites = m.citations as Array<Record<string, unknown>> | null;
      if (Array.isArray(cites) && cites.some((c) => c.documentId === documentId)) {
        const kept = cites.filter((c) => c.documentId !== documentId);
        await prisma.chatMessage.update({ where: { id: m.id }, data: { citations: kept as unknown as Prisma.InputJsonValue } });
      }
    }
  }
  // Cascade (Prisma schema onDelete: Cascade) removes versions + chunks.
  await prisma.document.delete({ where: { id: documentId } });
  // Storage cleanup is best-effort with a retry: a storage failure must
  // never resurrect the document or crash the delete request. Retried once.
  for (const key of storageKeys) {
    await storage.deleteBestEffort(key);
    // Second attempt if the file still exists (best-effort; errors logged).
    try {
      await storage.get(key);
      await storage.deleteBestEffort(key);
    } catch {
      // get() threw => file is gone. Good.
    }
  }
}

export function assertUploadable(mimeType: string, filename: string, size: number): void {
  const kind = detectKind(mimeType, filename);
  if (!kind) throw badRequest("Unsupported file type. Upload a PDF, DOCX, TXT or CSV file.");
  const maxBytes = env.maxFileSizeMb * 1024 * 1024;
  if (size > maxBytes) throw badRequest(`File is too large. Maximum size is ${env.maxFileSizeMb} MB.`);
}
