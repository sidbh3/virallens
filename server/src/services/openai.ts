import OpenAI from "openai";
import { env, requireChatKey, requireEmbeddingKey } from "../config/env";

// Two separate OpenAI-compatible clients: chat answers and embeddings can
// run on different providers (deployed: Deploy for chat, OpenAI for
// embeddings — Deploy's catalogue has no embedding model).
let chatClient: OpenAI | null = null;
let embeddingClient: OpenAI | null = null;

export function getChatClient(): OpenAI {
  if (!chatClient) {
    chatClient = new OpenAI({
      apiKey: requireChatKey(),
      baseURL: env.chatBaseUrl || undefined,
    });
  }
  return chatClient;
}

export function getEmbeddingClient(): OpenAI {
  if (!embeddingClient) {
    embeddingClient = new OpenAI({
      apiKey: requireEmbeddingKey(),
      baseURL: env.embeddingBaseUrl || undefined,
    });
  }
  return embeddingClient;
}

/** Backwards-compatible alias (single-provider setups). */
export function getOpenAI(): OpenAI {
  return getChatClient();
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const client = getEmbeddingClient();
  const out: number[][] = [];
  // Providers cap a single embeddings request; batch in groups of 100.
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    let res;
    try {
      res = await client.embeddings.create({ model: env.embeddingModel, input: batch });
    } catch (err) {
      throw new Error(`Embedding generation failed: ${err instanceof Error ? err.message : "Embedding provider error"}`);
    }
    for (const item of res.data) {
      if (item.embedding.length !== env.embeddingDimensions) {
        throw new Error(
          `Embedding dimension mismatch: got ${item.embedding.length}, expected ${env.embeddingDimensions}. ` +
            `Check EMBEDDING_MODEL / EMBEDDING_DIMENSIONS.`
        );
      }
      out.push(item.embedding);
    }
  }
  return out;
}

export async function embedText(text: string): Promise<number[]> {
  return (await embedTexts([text]))[0];
}

export async function chatComplete(systemPrompt: string, userPrompt: string): Promise<string> {
  const client = getChatClient();
  try {
    const res = await client.chat.completions.create({
      model: env.chatModel,
      temperature: 0,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });
    return res.choices[0]?.message?.content?.trim() ?? "";
  } catch (err) {
    throw new Error(`Answer generation failed: ${err instanceof Error ? err.message : "Chat provider error"}`);
  }
}
