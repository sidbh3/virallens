import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { extractTxt, extractCsv, extractPdf, cleanText } from "./extractor";

const fixtures = path.join(__dirname, "../../test-fixtures");

describe("extractor", () => {
  it("extracts TXT", async () => {
    const r = await extractTxt(readFileSync(path.join(fixtures, "company-handbook.txt")));
    expect(r.text).toContain("ViralLens");
    expect(r.pageCount).toBe(1);
  });
  it("extracts CSV keeping the header", async () => {
    const r = await extractCsv(readFileSync(path.join(fixtures, "employees.csv")));
    expect(r.text).toContain("Name | Role | Location");
    expect(r.text).toContain("Asha Verma");
  });
  it("extracts PDF text with page numbers", async () => {
    const r = await extractPdf(readFileSync(path.join(fixtures, "sample.pdf")));
    expect(r.pageCount).toBeGreaterThanOrEqual(1);
    expect(r.text).toContain("ViralLens");
    expect(r.pages[0].pageNumber).toBe(1);
  });
  it("rejects a corrupted PDF", async () => {
    await expect(extractPdf(Buffer.from("this is not a pdf at all"))).rejects.toThrow();
  });
  it("cleans text", () => {
    expect(cleanText("a   b\n\n\n\nc")).toBe("a b\n\nc");
  });
});
