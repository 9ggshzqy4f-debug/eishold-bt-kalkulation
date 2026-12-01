import { describe, expect, it } from "vitest";
import { utils, write, type CellObject, type WorkSheet } from "xlsx";
import { calculate } from "../calc";
import { openWorkbook } from "./workbook";

const options = { vatMode: "exempt", quickMonths: 18 } as const;

function workbook(cells: Record<string, string | number | CellObject>, format: "xlsx" | "biff8") {
  const sheet: WorkSheet = { "!ref": "A1:K46" };
  for (const [address, value] of Object.entries(cells)) {
    sheet[address] = typeof value === "object" ? value : { t: typeof value === "number" ? "n" : "s", v: value };
  }
  const doc = utils.book_new();
  utils.book_append_sheet(doc, sheet, "Kalkulation");
  return openWorkbook(write(doc, { bookType: format, type: "array" }), format === "xlsx" ? "fixture.xlsx" : "fixture.xls");
}

describe("Excel-Import", () => {
  it("erkennt eine .xls-Detailkalkulation an ihrer Beschriftung", () => {
    const doc = workbook({
      A7: "Kaufpreis", A8: "Darlehen", C15: "[EUR] Netto", A29: "Baunebenkosten", A33: "Bauträgeranteil",
      C7: 100, C8: 0, B12: 18, F7: 1, K7: 100, B39: 300, F9: 50000, K9: 1,
    }, "biff8");
    const result = doc.analyze("Kalkulation", options);
    expect(result.layout).toBe("A");
    expect(result.input.units[2]).toMatchObject({ kind: "pauschal", area: 1, constructionCostPerSqm: 50000 });
    expect(result.notices.join(" ")).toContain("Pauschalposition");
  });

  it("rechnet die bekannte Schnellcheck-Referenz aus .xlsx neu und übernimmt Termine", () => {
    // Vorlage B: C31 Projektkosten, C32 Projektgewinn, F33 Gewinn pro Monat.
    const doc = workbook({
      A7: "Kaufpreis", A8: "Darlehen", C11: "[EUR] Brutto", A25: "Baunebenkosten", A31: "Projektkosten",
      C7: 490000, C8: 490000, C9: { t: "n", v: 637000, f: "SUM(C8*1.3)" },
      B13: 0.036, B14: 0.011, B15: 0.035, C16: 8250, B18: 0.012, B20: 0.04,
      F7: 436, F8: 60, F9: 1, K7: 2000, K8: 500, K9: 120000, E22: 4800, E23: 2400,
      B25: 0.12, C25: { t: "n", v: 108240, f: "SUM(C22:C23)*B25" },
      B26: 0.2, C28: 10000, B29: 0.018, A36: "Ankauf Liegenschaft", B36: "2027-01-15",
    }, "xlsx");
    const result = doc.analyze("Kalkulation", options);
    expect(result.totalCost).toBeCloseTo(1972224.40, 2);
    expect(result.profit).toBeCloseTo(264575.60, 2);
    expect(result.profitPerMonth).toBeCloseTo(264575.60 / 18, 2);
    expect(result.input.units.map((unit) => unit.includeInSoftCosts)).toEqual([true, true, false]);
    expect(result.dates).toEqual({ acquisition: "2027-01-15" });
  });

  it("erkennt und korrigiert bekannte Zwischensummen und Mietformeln", () => {
    // Vorlage A: D43 enthält den bekannten Mietfehler, F31 und D36 schließen Kosten aus.
    const doc = workbook({
      A7: "Kaufpreis", A8: "Darlehen", C15: "[EUR] Netto", A29: "Baunebenkosten", A33: "Bauträgeranteil",
      C7: 100, C8: 0, B12: 18, F7: 10, K7: 100, B39: 300, B43: 10,
      B29: 0.1, C29: { t: "n", v: 100, f: "SUM(C26:C28)*B29" },
      B33: 0.05, C33: { t: "n", v: 55, f: "SUM(C26:C29)*B33" },
      B35: 0.02, C35: { t: "n", v: 22, f: "SUM(F31*B35)" },
      F31: { t: "n", v: 1100, f: "SUM(E26:E29)" }, D36: { t: "n", v: 22, f: "SUM(C34:C35)" },
      D43: { t: "n", v: 1320, f: "SUM(B43:C43)*12" },
    }, "xlsx");
    const result = doc.analyze("Kalkulation", options);
    const calc = calculate(result.input);
    expect(result.input.sale.developerFeeIncludesSoftCosts).toBe(true);
    expect(calc.hold.annualRent).toBe(1200);
    expect(calc.groups.sale.net).toBe(115);
    expect(result.notices.join(" ")).toMatch(/Bauzinsen.*Bauträgeranteil.*Verkaufserlös.*Jahresmiete/);
  });

  it("bricht bei unbekannten Beschriftungen ab", () => {
    expect(() => workbook({ A1: "Unbekannt" }, "xlsx")).toThrow("Zellbeschriftungen");
  });
});
