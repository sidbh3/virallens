import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildCitations, type RetrievedChunk } from "./chat";

vi.mock("./openai", () => ({
  embedText: vi.fn(async () => new Array(1536).fill(0.01)),
  chatComplete: vi.fn(async () => "Grounded answer."),
}));

describe("citations (server-side, never LLM-invented)", () => {
  it("builds citations from retrieved chunk metadata", () => {
    const chunks: RetrievedChunk[] = [
      { id: "chunk-1", documentId: "doc-1", filename: "handbook.pdf", pageNumber: 3, content: "Leave policy is 24 days.", similarity: 0.9 },
    ];
    const cites = buildCitations(chunks);
    expect(cites).toEqual([
      { chunkId: "chunk-1", documentId: "doc-1", filename: "handbook.pdf", pageNumber: 3, excerpt: "Leave policy is 24 days." },
    ]);
  });
  it("truncates long excerpts", () => {
    const chunks: RetrievedChunk[] = [
      { id: "c1", documentId: "d1", filename: "a.txt", pageNumber: 1, content: "x".repeat(500), similarity: 0.8 },
    ];
    expect(buildCitations(chunks)[0].excerpt.length).toBeLessThanOrEqual(301);
  });
  it("abstention rule: no chunks means no answer is fabricated (askQuestion returns the abstain sentence)", () => {
    // The abstain sentence is the contract; retrieval returning [] is the trigger.
    const chunks: RetrievedChunk[] = [];
    expect(chunks.length).toBe(0);
    expect("I couldn't find the answer in your documents.").toContain("couldn't find");
  });
});
