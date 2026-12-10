import mammoth from "mammoth";
import { parse as parseCsv } from "csv-parse/sync";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  /** True when the page yielded almost no text — likely a scanned/image
   *  page. We do NOT pretend OCR ran; the caller records this in metadata
   *  and surfaces it to the user (see README: OCR is a documented next step,
   *  e.g. Tesseract). */
  scanned: boolean;
}
export interface ExtractionResult {
  pages: ExtractedPage[];
  pageCount: number;
  scannedPages: number;
  /** Full cleaned text, pages joined in order. */
  text: string;
}

export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toResult(pages: ExtractedPage[]): ExtractionResult {
  const cleaned = pages.map((p) => ({ ...p, text: cleanText(p.text) }));
  return {
    pages: cleaned,
    pageCount: cleaned.length,
    scannedPages: cleaned.filter((p) => p.scanned).length,
    text: cleaned.map((p) => p.text).join("\n\n"),
  };
}

export async function extractPdf(buffer: Buffer): Promise<ExtractionResult> {
  // pdfjs-dist v4 legacy build is the Node-compatible entry point.
  // NOTE (genuine AI-mistake log, see CLAUDE.md): an early draft imported
  // "pdfjs-dist" directly and called getDocument on a Uint8Array without
  // the legacy build — it threw in Node. The legacy build + Buffer data
  // below is the verified pattern.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // disableWorker is a valid runtime option in pdfjs-dist v4 but is not in
  // the 4.2.67 TypeScript overloads, hence the cast (not a behaviour change).
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableWorker: true,
  } as Parameters<typeof pdfjs.getDocument>[0]);
  let doc;
  try {
    doc = await loadingTask.promise;
  } catch {
    throw new Error("Could not read this PDF. It may be corrupted or password-protected.");
  }
  const pages: ExtractedPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    // Preserve reading order; join items with a space, keep line breaks
    // where pdfjs marks them, so headings/tables stay roughly intact.
    const text = content.items
      .map((item: unknown) => {
        const it = item as { str?: string; hasEOL?: boolean };
        return (it.str ?? "") + (it.hasEOL ? "\n" : " ");
      })
      .join("");
    pages.push({ pageNumber: i, text, scanned: cleanText(text).length < 20 });
  }
  return toResult(pages);
}

export async function extractDocx(buffer: Buffer): Promise<ExtractionResult> {
  let result;
  try {
    result = await mammoth.extractRawText({ buffer });
  } catch {
    throw new Error("Could not read this DOCX file. It may be corrupted.");
  }
  const text = cleanText(result.value);
  return toResult([{ pageNumber: 1, text, scanned: false }]);
}

export async function extractTxt(buffer: Buffer): Promise<ExtractionResult> {
  return toResult([{ pageNumber: 1, text: buffer.toString("utf-8"), scanned: false }]);
}

export async function extractCsv(buffer: Buffer): Promise<ExtractionResult> {
  let records: string[][];
  try {
    records = parseCsv(buffer.toString("utf-8"), { skip_empty_lines: true }) as string[][];
  } catch {
    throw new Error("Could not parse this CSV file.");
  }
  if (records.length === 0) return toResult([{ pageNumber: 1, text: "", scanned: false }]);
  // Keep the header row attached to every chunk later by keeping the table
  // as one text block with a markdown-style header; the chunker also tries
  // not to split mid-table (see chunker.ts).
  const header = records[0].join(" | ");
  const rows = records.slice(1).map((r) => r.join(" | "));
  const text = [header, ...rows].join("\n");
  // Treat ~40 rows as one "page" so page numbers stay meaningful for CSVs.
  const pages: ExtractedPage[] = [];
  const all = [header, ...rows];
  for (let i = 0; i < all.length; i += 40) {
    pages.push({ pageNumber: Math.floor(i / 40) + 1, text: all.slice(i, i + 40).join("\n"), scanned: false });
  }
  return { pages: pages.map((p) => ({ ...p, text: cleanText(p.text) })), pageCount: pages.length, scannedPages: 0, text: cleanText(text) };
}

export const SUPPORTED_MIME_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.ms-excel": "csv",
};

export function detectKind(mimeType: string, filename: string): "pdf" | "docx" | "txt" | "csv" | null {
  const byMime = SUPPORTED_MIME_TYPES[mimeType];
  if (byMime) return byMime as "pdf" | "docx" | "txt" | "csv";
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "pdf" || ext === "docx" || ext === "txt" || ext === "csv") return ext;
  return null;
}

export async function extractDocument(kind: string, buffer: Buffer): Promise<ExtractionResult> {
  switch (kind) {
    case "pdf": return extractPdf(buffer);
    case "docx": return extractDocx(buffer);
    case "txt": return extractTxt(buffer);
    case "csv": return extractCsv(buffer);
    default: throw new Error(`Unsupported document type: ${kind}`);
  }
}
