import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { storage } from "./storage";

export interface CleanupResult {
  failedDocumentsRemoved: number;
  inactiveVersionsRemoved: number;
  chunksRemoved: number;
  filesRemoved: number;
  errors: string[];
}

/** Last cleanup run, exposed via /api/health so it can be verified without
 *  reading server logs. */
export const cleanupState: { lastRunAt: string | null; lastResult: CleanupResult | null } = {
  lastRunAt: null,
  lastResult: null,
};

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

/**
 * Delete stale data so FAILED documents and superseded versions do not pile
 * up forever. SAFETY RULES:
 * - Only FAILED documents older than CLEANUP_FAILED_AFTER_DAYS are removed.
 * - Only versions that are NOT the document's active version, are READY or
 *   FAILED (never PROCESSING/UPLOADED), and are older than
 *   CLEANUP_INACTIVE_VERSION_AFTER_DAYS are removed.
 * - READY documents and active versions are never touched.
 * - Chunks cascade-delete with their version/document; stored files are
 *   removed best-effort afterwards (a missing file is not an error).
 * Idempotent: running it twice in a row removes nothing the second time.
 */
export async function runCleanup(now = new Date()): Promise<CleanupResult> {
  const result: CleanupResult = {
    failedDocumentsRemoved: 0,
    inactiveVersionsRemoved: 0,
    chunksRemoved: 0,
    filesRemoved: 0,
    errors: [],
  };
  try {
    // 1. Old FAILED documents (whole document incl. all its versions).
    if (env.cleanupFailedAfterDays > 0) {
      const cutoff = daysAgo(env.cleanupFailedAfterDays);
      const failedDocs = await prisma.document.findMany({
        where: { status: "FAILED", updatedAt: { lt: cutoff } },
        select: { id: true, versions: { select: { storageKey: true } } },
      });
      for (const doc of failedDocs) {
        try {
          const chunkCount = await prisma.documentChunk.count({ where: { documentId: doc.id } });
          await prisma.document.delete({ where: { id: doc.id } });
          result.failedDocumentsRemoved += 1;
          result.chunksRemoved += chunkCount;
          for (const v of doc.versions) {
            await storage.deleteBestEffort(v.storageKey);
            result.filesRemoved += 1;
          }
        } catch (err) {
          result.errors.push(`document ${doc.id}: ${err instanceof Error ? err.message : "delete failed"}`);
        }
      }
    }

    // 2. Old inactive versions of otherwise healthy documents.
    if (env.cleanupInactiveVersionAfterDays > 0) {
      const cutoff = daysAgo(env.cleanupInactiveVersionAfterDays);
      const staleVersions = await prisma.documentVersion.findMany({
        where: {
          status: { in: ["READY", "FAILED"] },
          createdAt: { lt: cutoff },
        },
        include: { document: { select: { activeVersionId: true } } },
      });
      for (const version of staleVersions) {
        // Never the active version, and never a version of a document whose
        // active version is missing (that document is mid-recovery).
        if (!version.document.activeVersionId) continue;
        if (version.id === version.document.activeVersionId) continue;
        try {
          const chunkCount = await prisma.documentChunk.count({ where: { versionId: version.id } });
          await prisma.documentVersion.delete({ where: { id: version.id } });
          result.inactiveVersionsRemoved += 1;
          result.chunksRemoved += chunkCount;
          await storage.deleteBestEffort(version.storageKey);
          result.filesRemoved += 1;
        } catch (err) {
          result.errors.push(`version ${version.id}: ${err instanceof Error ? err.message : "delete failed"}`);
        }
      }
    }
  } catch (err) {
    result.errors.push(err instanceof Error ? err.message : "cleanup failed");
  }
  cleanupState.lastRunAt = now.toISOString();
  cleanupState.lastResult = result;
  console.log(
    `[cleanup] failedDocs=${result.failedDocumentsRemoved} inactiveVersions=${result.inactiveVersionsRemoved} ` +
      `chunks=${result.chunksRemoved} files=${result.filesRemoved} errors=${result.errors.length}`
  );
  return result;
}
