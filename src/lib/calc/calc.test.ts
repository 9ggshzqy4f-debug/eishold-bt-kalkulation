import { describe, expect, it } from "vitest";
import { calculate } from "./calc";
import { musterprojektA } from "./fixtures/musterprojekt-a";

const line = (r: ReturnType<typeof calculate>, key: string) => r.lines.find((l) => l.key === key)!;

describe("Abgleich mit BT-Kalkulation.xls", () => {
  const r = calculate(musterprojektA);

  it("Einzelposten entsprechen den Excel-Zellen", () => {
    expect(line(r, "transferTax").net).toBe(7_700); // C19
    expect(line(r, "acquisitionInterest").net).toBe(36_000); // C24
    expect(line(r, "softCost").net).toBe(110_400); // C29
    expect(line(r, "constructionInterest").net).toBe(19_872); // C30
    expect(line(r, "developerFee").net).toBe(27_600); // C33
    expect(line(r, "saleBroker").net).toBe(23_868); // C35
  });

  it("Teilsummen", () => {
    expect(r.groups.acquisition.net).toBe(239_720); // D21
    expect(r.groups.financing.net).toBe(42_240); // D25
    expect(r.groups.construction.net).toBe(682_272); // D31
  });

  it("GIK, Erlös, Gewinn", () => {
    expect(r.totalCost.net).toBeCloseTo(1_025_700, 6); // C37
    expect(r.totalCost.gross).toBeCloseTo(1_165_620, 6); // E37
    expect(r.revenue.net).toBe(1_105_000); // D42
    expect(r.revenue.gross).toBeCloseTo(1_326_000, 6); // F42
    expect(r.profitExcelLegacy).toBeCloseTo(160_380, 6); // J37
  });

  it("Bestandshaltung", () => {
    expect(r.hold.annualRent).toBe(43_320); // E45
    expect(r.hold.grossYieldOnNetSale).toBeCloseTo(0.0392036199, 9); // G44
    expect(r.hold.capitalizedValue).toBeCloseTo(1_083_000, 6); // F45
  });
});

describe("EK-Stack", () => {
  it("Bürgschaft zählt als Sicherheit, nicht als EK – außer die Bank erkennt sie an", () => {
    const base = {
      ...musterprojektA,
      vatMode: "option" as const,
      equitySources: [
        { id: "e1", kind: "cash" as const, label: "Bareinlage", amount: 60_000 },
        { id: "e2", kind: "guarantee" as const, label: "Bürgschaft GF", amount: 50_000 },
      ],
    };
    const r = calculate(base);
    expect(r.financing.equityRequired).toBeCloseTo(103_220, 6);
    expect(r.equity.hard).toBe(60_000);
    expect(r.equity.collateral).toBe(50_000);
    expect(r.equity.economic).toBeCloseTo(79_300, 6);
    expect(r.equity.gap).toBeCloseTo(43_220, 6);

    const accepted = calculate({
      ...base,
      equitySources: base.equitySources.map((e) => (e.kind === "guarantee" ? { ...e, bankRecognized: true } : e)),
    });
    expect(accepted.equity.gap).toBeCloseTo(-6_780, 6);
  });
});

describe("Korrigierte USt-Modi", () => {
  it("Option: Netto-Erlös − Netto-Kosten", () => {
    expect(calculate({ ...musterprojektA, vatMode: "option" }).profit).toBeCloseTo(79_300, 6);
  });
  it("Unecht befreit: Netto-Erlös − Brutto-Kosten", () => {
    expect(calculate({ ...musterprojektA, vatMode: "exempt" }).profit).toBeCloseTo(-60_620, 6);
  });
});
