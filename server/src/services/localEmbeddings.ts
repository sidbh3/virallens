/**
 * Local embeddings — no API key, no per-token cost.
 *
 * Runs Xenova/all-MiniLM-L6-v2 (384 dimensions) in-process via
 * @xenova/transformers (ONNX Runtime). The model (~23 MB, quantized) is
 * downloaded from Hugging Face on first use and cached; on Render's free
 * tier the cache is ephemeral, so a cold instance downloads it once at
 * first upload (~30 s). Embeddings are mean-pooled and L2-normalized, so
 * pgvector cosine search works exactly as with API embeddings.
 *
 * This is the default embedding provider (EMBEDDING_PROVIDER=local).
 * Deploy has no embedding model and the OpenAI account has no credits, so
 * local embeddings are what let the app run on the Deploy key alone.
 */

let extractorPromise: Promise<unknown> | null = null;

async function getExtractor(): Promise<
  (texts: string[], opts: { pooling: string; normalize: boolean }) => Promise<{ tolist: () => number[][] | number[] }>
> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline, env: xfEnv } = await import("@xenova/transformers");
      // Never look for models on disk; always fetch (and cache) from the Hub.
      xfEnv.allowLocalModels = false;
      const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
      return extractor;
    })();
  }
  return extractorPromise as Promise<
    (texts: string[], opts: { pooling: string; normalize: boolean }) => Promise<{ tolist: () => number[][] | number[] }>
  >;
}

export async function embedTextsLocal(texts: string[]): Promise<number[][]> {
  const extractor = await getExtractor();
  const out = await extractor(texts, { pooling: "mean", normalize: true });
  const rows = out.tolist();
  // tolist() returns number[][] for batch input; guard the single-row shape.
  if (rows.length > 0 && typeof rows[0] === "number") return [rows as unknown as number[]];
  return rows as number[][];
}
