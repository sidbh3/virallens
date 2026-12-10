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

/** Validated at startup. OPENAI_API_KEY is required only when the RAG
 *  pipeline runs — the server boots without it so auth/documents can be
 *  exercised, but any embedding/chat call fails with a clear error. */
export const env = {
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cookieName: process.env.COOKIE_NAME || "virallens_token",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
  openaiChatModel: process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini",
  embeddingDimensions: num("EMBEDDING_DIMENSIONS", 1536),
  port: num("PORT", 4000),
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  nodeEnv: process.env.NODE_ENV || "development",
  storagePath: process.env.STORAGE_PATH || "./storage",
  maxFileSizeMb: num("MAX_FILE_SIZE_MB", 20),
  chunkTokens: num("CHUNK_TOKENS", 700),
  chunkOverlap: num("CHUNK_OVERLAP", 100),
  retrievalTopK: num("RETRIEVAL_TOP_K", 6),
  retrievalMinSimilarity: Number(process.env.RETRIEVAL_MIN_SIMILARITY ?? "0.25"),
  rateLimitWindowMs: num("RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000),
  rateLimitMax: num("RATE_LIMIT_MAX", 300),
};

export function requireOpenAIKey(): string {
  if (!env.openaiApiKey) {
    throw new Error(
      "OPENAI_API_KEY is not configured. Set it in the server environment (see .env.example) to use document processing and chat."
    );
  }
  return env.openaiApiKey;
}
