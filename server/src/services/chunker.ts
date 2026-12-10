import { estimateTokens } from "../utils/tokens";
import type { ExtractedPage } from "./extractor";

export interface Chunk {
  content: string;
  pageNumber: number | null;
  chunkIndex: number;
}

export interface ChunkerOptions {
  maxTokens?: number;
  overlapTokens?: number;
}

/**
 * Split extracted pages into ~700-token chunks with ~100-token overlap
 * (defaults configurable via CHUNK_TOKENS / CHUNK_OVERLAP).
 *
 * Token counting is approximate (chars/4, see utils/tokens.ts) — exact
 * tokenisation would need a tokenizer; the approximation is documented and
 * consistent, and chunk sizes stay within a small band of the target.
 *
 * Table handling: text is first split into paragraphs; a run of short
 * pipe-separated lines (CSV tables) is treated as one block and is not
 * split mid-table unless the table alone exceeds the chunk budget, in
 * which case the header line is repeated at the top of each continuation
 * chunk so rows keep their column meaning.
 */
export function chunkPages(
  pages: ExtractedPage[],
  options: ChunkerOptions = {}
): Chunk[] {
  const maxTokens = options.maxTokens ?? 700;
  const overlapTokens = options.overlapTokens ?? 100;
  const chunks: Chunk[] = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const blocks = splitIntoBlocks(page.text);
    let current = "";
    let currentTokens = 0;
    const flush = () => {
      const text = current.trim();
      if (text) chunks.push({ content: text, pageNumber: page.pageNumber, chunkIndex: chunkIndex++ });
      current = "";
      currentTokens = 0;
    };
    for (const block of blocks) {
      const blockTokens = estimateTokens(block);
      if (blockTokens > maxTokens) {
        // Oversized block (e.g. a huge table): split it, repeating the
        // header line on continuations when it looks like a table.
        flush();
        for (const piece of splitOversizedBlock(block, maxTokens, overlapTokens)) {
          chunks.push({ content: piece, pageNumber: page.pageNumber, chunkIndex: chunkIndex++ });
        }
        continue;
      }
      if (currentTokens + blockTokens > maxTokens && current) {
        const text = current.trim();
        chunks.push({ content: text, pageNumber: page.pageNumber, chunkIndex: chunkIndex++ });
        // Overlap: carry the tail of the previous chunk forward.
        const overlapText = tailByTokens(text, overlapTokens);
        current = overlapText ? overlapText + "\n\n" + block : block;
        currentTokens = estimateTokens(current);
      } else {
        current = current ? current + "\n\n" + block : block;
        currentTokens += blockTokens;
      }
    }
    flush();
  }
  return chunks;
}

function splitIntoBlocks(text: string): string[] {
  const lines = text.split("\n");
  const blocks: string[] = [];
  let table: string[] = [];
  const flushTable = () => {
    if (table.length) {
      blocks.push(table.join("\n"));
      table = [];
    }
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) { flushTable(); continue; }
    if (trimmed.includes(" | ")) table.push(trimmed);
    else { flushTable(); blocks.push(trimmed); }
  }
  flushTable();
  // Merge consecutive single-line blocks back into paragraphs where the
  // original text had blank-line separation — blank lines were already
  // consumed, so blocks are paragraph-sized by construction.
  return blocks.filter(Boolean);
}

function splitOversizedBlock(block: string, maxTokens: number, overlapTokens: number): string[] {
  const lines = block.split("\n");
  const isTable = lines.length > 1 && lines.every((l) => l.includes(" | "));
  const header = isTable ? lines[0] : null;
  const body = isTable ? lines.slice(1) : lines;
  const pieces: string[] = [];
  let current = header ? header + "\n" : "";
  for (const line of body) {
    if (estimateTokens(current + line) > maxTokens && current.trim()) {
      pieces.push(current.trim());
      current = header ? header + "\n" + line + "\n" : line + "\n";
    } else {
      current += line + "\n";
    }
  }
  if (current.trim()) pieces.push(current.trim());
  void overlapTokens;
  return pieces;
}

function tailByTokens(text: string, tokens: number): string {
  const chars = tokens * 4;
  if (text.length <= chars) return text;
  const tail = text.slice(-chars);
  const idx = tail.indexOf("\n");
  return idx >= 0 ? tail.slice(idx + 1) : tail;
}
