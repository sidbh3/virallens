import OpenAI from "openai";
import { env, requireOpenAIKey } from "../config/env";

let client: OpenAI | null = null;
export function getOpenAI(): OpenAI {
  if (!client) client = new OpenAI({ apiKey: requireOpenAIKey() });
  return client;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const openai = getOpenAI();
  const out: number[][] = [];
  // OpenAI caps a single embeddings request; batch in groups of 100.
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    let res;
    try {
      res = await openai.embeddings.create({ model: env.openaiEmbeddingModel, input: batch });
    } catch (err) {
      throw new Error(`Embedding generation failed: ${err instanceof Error ? err.message : "OpenAI error"}`);
    }
    for (const item of res.data) {
      if (item.embedding.length !== env.embeddingDimensions) {
        throw new Error(
          `Embedding dimension mismatch: got ${item.embedding.length}, expected ${env.embeddingDimensions}. ` +
            `Check OPENAI_EMBEDDING_MODEL / EMBEDDING_DIMENSIONS.`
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
  const openai = getOpenAI();
  try {
    const res = await openai.chat.completions.create({
      model: env.openaiChatModel,
      temperature: 0,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });
    return res.choices[0]?.message?.content?.trim() ?? "";
  } catch (err) {
    throw new Error(`Answer generation failed: ${err instanceof Error ? err.message : "OpenAI error"}`);
  }
}
