import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { musterprojektA } from "@/lib/calc/fixtures/musterprojekt-a";
import { ProjectInput } from "@/lib/calc/schema";
import { renderProjectPdf } from "./project-pdf";

describe("Projekt-PDFs", () => {
  const fixture = {
    name: "Wohnbau – Süd 🏠",
    input: ProjectInput.parse({ ...musterprojektA, address: "Straße 1 · Österreich" }),
    updatedAt: new Date("2026-01-10T12:00:00Z"),
    contractedNet: 100_000,
  };

  it.each([["investoren", "Investoren-Exposé"], ["bank", "Bankaufbereitung"]] as const)(
    "erzeugt ein lesbares PDF für %s",
    async (kind, title) => {
      const bytes = await renderProjectPdf({ ...fixture, kind });
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getTitle()).toBe(`${fixture.name} | ${title}`);
      expect(pdf.getPageCount()).toBeGreaterThanOrEqual(kind === "bank" ? 2 : 1);
    },
  );
});
