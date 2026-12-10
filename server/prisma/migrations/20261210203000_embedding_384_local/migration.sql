-- Switch embeddings from OpenAI text-embedding-3-small (1536 dims) to the
-- local Xenova/all-MiniLM-L6-v2 model (384 dims). No document ever reached
-- READY with OpenAI embeddings (the account had no credits), so no stored
-- vectors exist to migrate — existing values, if any, are safely discarded.
DROP INDEX IF EXISTS "DocumentChunk_embedding_idx";
ALTER TABLE "DocumentChunk" ALTER COLUMN "embedding" TYPE vector(384) USING NULL;
CREATE INDEX "DocumentChunk_embedding_idx" ON "DocumentChunk" USING ivfflat ("embedding" vector_cosine_ops) WITH (lists = 100);
