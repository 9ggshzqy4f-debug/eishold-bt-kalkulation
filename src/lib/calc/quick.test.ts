import { describe, expect, it } from "vitest";
import { calculate } from "./calc";
import { calculateQuick, quickToDetail, type QuickInput } from "./quick";

// Excel-Vorlage B: Ergebniszellen „Projektkosten“ und „Gewinn“.
// AGENTS.md liefert die Werte, aber keine Zelladressen für diese Vorlage.
const reference: QuickInput = {
  purchasePrice: 490_000, loanAmount: 490_000,
  purchaseBrokerRate: 0.036, landRegistryRate: 0.011, transferTaxRate: 0.035,
  notaryFlat: 8250, mortgageFactor: 1.3, mortgageRegistrationRate: 0.012, interestFactor: 0.04,
  projectMonths: 12, softCostRate: 0.12, constructionVatRate: 0.2, marketingFlat: 10_000, saleBrokerRate: 0.018,
  units: [
    { id: "1", name: "Wohnen", kind: "wohnen", area: 436, constructionCostPerSqm: 2000, includeInSoftCosts: true, salePricePerSqm: 4800 },
    { id: "2", name: "Gewerbe", kind: "gewerbe", area: 60, constructionCostPerSqm: 500, includeInSoftCosts: true, salePricePerSqm: 2400 },
    { id: "3", name: "Pauschale", kind: "pauschal", area: 1, constructionCostPerSqm: 120_000, includeInSoftCosts: false, salePricePerSqm: 0 },
  ],
};

describe("Schnellcheck Vorlage B", () => {
  it("reproduziert Projektkosten und Gewinn aus der Excel-Referenz", () => {
    const result = calculateQuick(reference);
    expect(result.softCosts).toBeCloseTo(108_240, 2);
    expect(result.constructionVat).toBeCloseTo(226_048, 2);
    expect(result.totalCost).toBeCloseTo(1_972_224.40, 2);
    expect(result.profit).toBeCloseTo(264_575.60, 2);
  });

  it("berechnet den Monatsgewinn anhand der Projektdauer", () => {
    const result = calculateQuick({ ...reference, projectMonths: 18 });
    expect(result.profitPerMonth).toBeCloseTo(264_575.60 / 18, 2);
  });

  it("erhält Bau-USt, Projektkosten und Gewinn bei der Übernahme in die Detailkalkulation", () => {
    const input = quickToDetail(reference);
    const result = calculate(input);
    expect(input.vatMode).toBe("exempt");
    expect(result.groups.construction.vat).toBeCloseTo(226_048, 2);
    expect(result.totalCost.gross).toBeCloseTo(1_972_224.40, 2);
    expect(result.profit).toBeCloseTo(264_575.60, 2);
  });

  it("übernimmt einen Schnellcheck ohne Baukosten ohne Division durch null", () => {
    const zero = { ...reference, units: reference.units.map((unit) => ({ ...unit, constructionCostPerSqm: 0 })) };
    expect(calculate(quickToDetail(zero)).groups.construction.gross).toBe(0);
  });
});
