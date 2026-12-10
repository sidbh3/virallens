import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { env } from "../config/env";

/** Storage abstraction. The local implementation is the MVP; an S3
 *  implementation would implement the same interface (put/get/delete) and
 *  be selected by STORAGE_DRIVER. Storage keys are internal only — they are
 *  never exposed through the API and there are no public document URLs. */
export interface StorageService {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  /** Best-effort delete: logs and swallows failures so a missing file can
   *  never block a document deletion. Callers that need a guarantee retry. */
  deleteBestEffort(key: string): Promise<void>;
}

export class LocalStorageService implements StorageService {
  constructor(private baseDir = env.storagePath) {}
  private resolve(key: string): string {
    // Guard against path traversal in stored keys.
    const safe = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    return path.join(this.baseDir, safe);
  }
  async put(key: string, data: Buffer): Promise<void> {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  }
  async get(key: string): Promise<Buffer> {
    return fs.readFile(this.resolve(key));
  }
  async delete(key: string): Promise<void> {
    await fs.unlink(this.resolve(key));
  }
  async deleteBestEffort(key: string): Promise<void> {
    try {
      await this.delete(key);
    } catch (err) {
      console.error(`[storage] cleanup failed for key ${key}:`, err instanceof Error ? err.message : err);
    }
  }
}

export const storage: StorageService = new LocalStorageService();

/** Unique, unguessable storage key per version: <userId>/<uuid>.<ext> */
export function newStorageKey(userId: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase() || ".bin";
  return `${userId}/${crypto.randomUUID()}${ext}`;
}
