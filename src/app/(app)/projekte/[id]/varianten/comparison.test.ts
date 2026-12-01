import { describe, expect, it } from "vitest";
import { calculate } from "@/lib/calc/calc";
import { musterprojektA } from "@/lib/calc/fixtures/musterprojekt-a";
import { compareVariants } from "./comparison";

describe("Variantenvergleich", () => {
  it("vergleicht eingefrorene Ergebnisse in der gewählten Richtung", () => {
    const before = calculate(musterprojektA);
    const after = calculate({
      ...musterprojektA,
      sale: { ...musterprojektA.sale, marketingFlat: (musterprojektA.sale.marketingFlat ?? 10000) + 1000 },
    });
    const rows = compareVariants(before, after);
    expect(rows?.find((row) => row.label === "Investitionskosten brutto")?.difference).toBeCloseTo(1000, 2);
    expect(rows?.find((row) => row.label === "Projektgewinn")?.difference).toBeCloseTo(-1000, 2);
    expect(compareVariants(after, before)?.find((row) => row.label === "Projektgewinn")?.difference).toBeCloseTo(1000, 2);
  });

  it("meldet unvollständige Snapshots als nicht vergleichbar", () => {
    expect(compareVariants({ profit: 10 }, calculate(musterprojektA))).toBeNull();
  });
});
