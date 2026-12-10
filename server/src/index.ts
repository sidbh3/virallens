import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { authRouter } from "./routes/auth";
import { documentsRouter } from "./routes/documents";
import { chatRouter } from "./routes/chat";
import { errorHandler } from "./middleware/errorHandler";

const app = express();
// Behind Render's proxy (and any other reverse proxy): trust X-Forwarded-*
// so secure cookies and rate limiting see the real client.
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(rateLimit({ windowMs: env.rateLimitWindowMs, max: env.rateLimitMax, standardHeaders: true, legacyHeaders: false }));

app.get("/api/health", (_req, res) =>
  res.json({
    success: true,
    data: {
      status: "ok",
      openaiConfigured: Boolean(env.chatApiKey && (env.embeddingProvider === "local" || env.embeddingApiKey)),
      chatConfigured: Boolean(env.chatApiKey),
      embeddingConfigured: env.embeddingProvider === "local" ? true : Boolean(env.embeddingApiKey),
      embeddingProvider: env.embeddingProvider,
      chatModel: env.chatModel,
      embeddingModel: env.embeddingModel,
    },
  })
);
app.use("/api/auth", authRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/chat", chatRouter);
app.use(errorHandler);

// Last-resort guard: a rejection that escapes every handler must not kill
// the process (and the user's request with a 502). Log it loudly; the
// asyncHandler wrapper above is the real fix for route errors.
process.on("unhandledRejection", (reason) => {
  console.error("[fatal] unhandledRejection", reason instanceof Error ? reason.stack ?? reason.message : reason);
});

app.listen(env.port, () => {
  console.log(`ViralLens server listening on http://localhost:${env.port}`);
  if (!env.chatApiKey) console.warn("[warn] CHAT_API_KEY is not set — chat answers will fail until it is configured.");
  if (env.embeddingProvider === "openai" && !env.embeddingApiKey) console.warn("[warn] EMBEDDING_API_KEY is not set — document processing will fail until it is configured.");
});
export default app;
