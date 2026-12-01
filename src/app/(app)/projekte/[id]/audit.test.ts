import { describe, expect, it } from "vitest";
import { changedFields } from "./audit";

describe("Projektänderungen", () => {
  it("protokolliert nur geänderte Felder, auch in verschachtelten Gruppen und Tabellen", () => {
    const before = { acquisition: { purchasePrice: 10, brokerRate: 0 }, units: [{ name: "Alt", area: 20 }] };
    const after = { acquisition: { purchasePrice: 25, brokerRate: 0 }, units: [{ name: "Neu", area: 20 }] };
    expect(changedFields(before, after)).toEqual([
      { path: "acquisition.purchasePrice", old_value: 10, new_value: 25 },
      { path: "units.0.name", old_value: "Alt", new_value: "Neu" },
    ]);
  });

  it("protokolliert entfernte Zeilen und neue optionale Werte", () => {
    expect(changedFields({ units: [{ id: "u1" }] }, { units: [], financing: { constructionLoanAmount: 0 } })).toEqual([
      { path: "units.0.id", old_value: "u1", new_value: null },
      { path: "financing.constructionLoanAmount", old_value: null, new_value: 0 },
    ]);
  });
});
