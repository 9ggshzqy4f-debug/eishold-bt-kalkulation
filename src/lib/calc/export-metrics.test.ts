import { describe, expect, it } from "vitest";
import { ProjectInput } from "./schema";
import { presaleRatio, stressScenarios } from "./export-metrics";

describe("Kennzahlen für den PDF-Export", () => {
  it("verwendet Netto-Verkaufserlöse für die Vorverwertungsquote", () => {
    expect(presaleRatio(75, 100)).toBe(0.75);
    expect(presaleRatio(0, 100)).toBe(0);
    expect(presaleRatio(null, 100)).toBeNull();
    expect(presaleRatio(100, 0)).toBeNull();
  });

  it("rechnet die Stresstabelle mit unverändertem Basisprojekt", () => {
    // Entspricht den Positionen C26 und B39 × F39 aus Vorlage A.
    // Ohne Nebenkosten und USt ergeben 200 Erlös minus 100 Baukosten einen Gewinn von 100.
    const input = ProjectInput.parse({
      address: "", vatMode: "exempt",
      acquisition: { purchasePrice: 0, notaryFlat: 0 },
      financing: { loanAmount: 0, interestRateConstruction: 0, constructionLoanAmount: 50 },
      construction: { softCostRate: 0 }, hold: {},
      sale: { developerFeeRate: 0, marketingFlat: 0, saleBrokerRate: 0 },
      units: [{ id: "1", name: "Test", kind: "wohnen", area: 1,
        constructionCostPerSqm: 100, constructionVatRate: 0, salePricePerSqm: 200, saleVatRate: 0 }],
    });
    const result = stressScenarios(input);
    expect(result.map((row) => Math.round(row.profit))).toEqual([100, 90, 80, 70]);
    expect(result[0].loanToCost).toBe(0.5);
    expect(result[3].delta).toBeCloseTo(-30);
    expect(input.units[0].constructionCostPerSqm).toBe(100);
  });
});
