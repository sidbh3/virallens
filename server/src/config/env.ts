import dotenv from "dotenv";
dotenv.config();

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}
function num(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid numeric env var ${name}=${v}`);
  return n;
}

/** Validated at startup. AI keys are required only when the RAG pipeline
 *  runs — the server boots without them so auth/documents can be exercised,
 *  but any embedding/chat call fails with a clear error.
 *
 *  Chat and embeddings are separate clients so they can run on different
 *  providers. Deployed setup: Deploy (OpenAI-compatible API) for chat and
 *  LOCAL embeddings (Xenova/all-MiniLM-L6-v2, 384 dims, no API key) —
 *  Deploy's catalogue has no embedding model and the OpenAI account has no
 *  credits, so local embeddings are what let the app run on the Deploy key
 *  alone. Set EMBEDDING_PROVIDER=openai to use OpenAI embeddings instead. */
const embeddingProviderRaw = (process.env.EMBEDDING_PROVIDER || "local").toLowerCase();
const embeddingProvider = embeddingProviderRaw === "openai" ? "openai" : "local";

export const env = {
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cookieName: process.env.COOKIE_NAME || "virallens_token",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  // Chat provider (answers). Falls back to OPENAI_API_KEY / OPENAI_CHAT_MODEL.
  chatApiKey: process.env.CHAT_API_KEY || process.env.OPENAI_API_KEY || "",
  chatBaseUrl: process.env.CHAT_BASE_URL || "",
  chatModel: process.env.CHAT_MODEL || process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini",
  // Embedding provider: "local" (default, no key) or "openai" (needs key).
  embeddingProvider,
  embeddingApiKey: process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY || "",
  embeddingBaseUrl: process.env.EMBEDDING_BASE_URL || "",
  embeddingModel:
    process.env.EMBEDDING_MODEL ||
    (embeddingProvider === "local" ? "Xenova/all-MiniLM-L6-v2" : process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small"),
  openaiEmbeddingModel: process.env.EMBEDDING_MODEL || process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
  openaiChatModel: process.env.CHAT_MODEL || process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini",
  embeddingDimensions: num("EMBEDDING_DIMENSIONS", embeddingProvider === "local" ? 384 : 1536),
  port: num("PORT", 4000),
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  nodeEnv: process.env.NODE_ENV || "development",
  storagePath: process.env.STORAGE_PATH || "./storage",
  maxFileSizeMb: num("MAX_FILE_SIZE_MB", 20),
  chunkTokens: num("CHUNK_TOKENS", 700),
  chunkOverlap: num("CHUNK_OVERLAP", 100),
  retrievalTopK: num("RETRIEVAL_TOP_K", 6),
  retrievalMinSimilarity: Number(process.env.RETRIEVAL_MIN_SIMILARITY ?? "0.25"),
  // Multi-document fairness: how many candidates to fetch before the
  // per-document cap is applied, and the per-document cap itself.
  retrievalCandidates: num("RETRIEVAL_CANDIDATES", 18),
  retrievalPerDocMax: num("RETRIEVAL_PER_DOC_MAX", 3),
  // Lower floor for the per-document fill pass (see selectChunks): a chunk
  // below RETRIEVAL_MIN_SIMILARITY can still be included if it is among a
  // document's best chunks, so a comparison question never silently drops
  // a document whose most relevant passage scored modestly.
  retrievalPerDocFloor: num("RETRIEVAL_PER_DOC_FLOOR", 0.1),
  // Cleanup job (see services/cleanup.ts): FAILED documents older than
  // this, and inactive versions older than this, are deleted with their
  // chunks and stored files. Active versions and READY documents are never
  // touched. 0 disables that part of the cleanup.
  cleanupFailedAfterDays: num("CLEANUP_FAILED_AFTER_DAYS", 7),
  cleanupInactiveVersionAfterDays: num("CLEANUP_INACTIVE_VERSION_AFTER_DAYS", 30),
  rateLimitWindowMs: num("RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000),
  rateLimitMax: num("RATE_LIMIT_MAX", 300),
};

export function requireChatKey(): string {
  if (!env.chatApiKey) {
    throw new Error(
      "CHAT_API_KEY (or OPENAI_API_KEY) is not configured. Set it in the server environment (see .env.example) to use chat."
    );
  }
  return env.chatApiKey;
}

export function requireEmbeddingKey(): string {
  // Local embeddings need no key.
  if (env.embeddingProvider === "local") return "";
  if (!env.embeddingApiKey) {
    throw new Error(
      "EMBEDDING_API_KEY (or OPENAI_API_KEY) is not configured. Set it in the server environment (see .env.example) to use OpenAI embeddings, or set EMBEDDING_PROVIDER=local."
    );
  }
  return env.embeddingApiKey;
}

/** Backwards-compatible alias: the shared fallback key. */
export function requireOpenAIKey(): string {
  return requireChatKey();
}
