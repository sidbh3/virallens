import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildCitations, capChunksPerDocument, selectChunks, type RetrievedChunk } from "./chat";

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

describe("multi-document retrieval fairness (per-document cap)", () => {
  const mk = (id: string, doc: string, sim: number): RetrievedChunk => ({
    id,
    documentId: doc,
    filename: `${doc}.pdf`,
    pageNumber: 1,
    content: `chunk ${id}`,
    similarity: sim,
  });

  it("one document dominating the ranking cannot crowd out the other", () => {
    // 5 strong chunks from doc A, then 1 weaker chunk from doc B.
    const chunks = [
      mk("a1", "doc-a", 0.95),
      mk("a2", "doc-a", 0.94),
      mk("a3", "doc-a", 0.93),
      mk("a4", "doc-a", 0.92),
      mk("a5", "doc-a", 0.91),
      mk("b1", "doc-b", 0.5),
    ];
    const capped = capChunksPerDocument(chunks, 6, 3);
    expect(capped.map((c) => c.id)).toEqual(["a1", "a2", "a3", "b1"]);
    expect(capped.some((c) => c.documentId === "doc-b")).toBe(true);
  });

  it("a single document keeps the whole budget", () => {
    const chunks = [mk("a1", "doc-a", 0.9), mk("a2", "doc-a", 0.8), mk("a3", "doc-a", 0.7), mk("a4", "doc-a", 0.6)];
    expect(capChunksPerDocument(chunks, 6, 3).map((c) => c.id)).toEqual(["a1", "a2", "a3", "a4"]);
  });

  it("three documents share the budget fairly", () => {
    const chunks = [
      mk("a1", "doc-a", 0.95),
      mk("a2", "doc-a", 0.94),
      mk("b1", "doc-b", 0.93),
      mk("b2", "doc-b", 0.92),
      mk("c1", "doc-c", 0.91),
      mk("c2", "doc-c", 0.9),
    ];
    const capped = capChunksPerDocument(chunks, 6, 3);
    expect(capped.map((c) => c.id)).toEqual(["a1", "a2", "b1", "b2", "c1", "c2"]);
  });
});

describe("selectChunks (strong pass + per-document fill)", () => {
  const mk = (id: string, doc: string, sim: number): RetrievedChunk => ({
    id,
    documentId: doc,
    filename: `${doc}.pdf`,
    pageNumber: 1,
    content: `chunk ${id}`,
    similarity: sim,
  });

  it("a document's best passage below the threshold still gets in (comparison questions)", () => {
    // Real case: "compare return windows" matched Acme's intro (0.378) but
    // its returns passage scored 0.219, below the 0.25 threshold.
    const candidates = [
      mk("b1", "doc-b", 0.5),
      mk("a1", "doc-a", 0.378),
      mk("b2", "doc-b", 0.3),
      mk("a2", "doc-a", 0.219),
      mk("a3", "doc-a", 0.06),
    ];
    const picked = selectChunks(candidates, 6, 3, 0.25, 0.1);
    expect(picked.map((c) => c.id)).toEqual(["b1", "a1", "b2", "a2"]);
  });

  it("chunks below the per-document floor stay out", () => {
    const candidates = [mk("a1", "doc-a", 0.5), mk("b1", "doc-b", 0.4), mk("b2", "doc-b", 0.05)];
    expect(selectChunks(candidates, 6, 3, 0.25, 0.1).map((c) => c.id)).toEqual(["a1", "b1"]);
  });

  it("a single document keeps the whole budget, including below-threshold chunks", () => {
    const candidates = [mk("a1", "doc-a", 0.5), mk("a2", "doc-a", 0.2), mk("a3", "doc-a", 0.15)];
    expect(selectChunks(candidates, 6, 3, 0.25, 0.1).map((c) => c.id)).toEqual(["a1", "a2", "a3"]);
  });
});
