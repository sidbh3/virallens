import { describe, it, expect } from "vitest";
import { chunkPages } from "./chunker";
import { estimateTokens } from "../utils/tokens";

describe("chunker", () => {
  it("splits long text into ~700-token chunks with overlap", () => {
    const text = Array.from({ length: 60 }, (_, i) => `Paragraph ${i} ` + "word ".repeat(60)).join("\n\n");
    const chunks = chunkPages([{ pageNumber: 1, text, scanned: false }], { maxTokens: 700, overlapTokens: 100 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(estimateTokens(c.content)).toBeLessThanOrEqual(750);
    expect(chunks[0].pageNumber).toBe(1);
    expect(chunks.map((c) => c.chunkIndex)).toEqual(chunks.map((_, i) => i));
  });
  it("keeps a small CSV table (header + rows) in one chunk", () => {
    const text = "Name | Role | City\nAlice | Engineer | Noida\nBob | Designer | Delhi";
    const chunks = chunkPages([{ pageNumber: 1, text, scanned: false }]);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toContain("Name | Role | City");
  });
  it("preserves page numbers across pages", () => {
    const chunks = chunkPages([
      { pageNumber: 1, text: "Page one content.", scanned: false },
      { pageNumber: 2, text: "Page two content.", scanned: false },
    ]);
    expect(chunks.map((c) => c.pageNumber)).toEqual([1, 2]);
  });
  it("returns no chunks for empty text", () => {
    expect(chunkPages([{ pageNumber: 1, text: "   ", scanned: false }])).toHaveLength(0);
  });
});
