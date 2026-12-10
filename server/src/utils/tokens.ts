/** Rough token estimate used for chunking: ~4 chars per token (OpenAI rule
 *  of thumb). Documented approximation — see chunker.ts. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
export function truncate(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : text.slice(0, maxChars) + "…";
}
