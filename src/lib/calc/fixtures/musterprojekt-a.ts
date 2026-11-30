import type { ProjectInputRaw } from "../schema";

/** Werte einer realen Vorlage-A-Kalkulation (anonymisiert), Referenz für den Excel-Abgleich. */
export const musterprojektA: ProjectInputRaw = {
  address: "Musterprojekt A (Vorlage A)",
  method: "BAUTRÄGER VERKAUF100",
  vatMode: "excel-legacy",
  acquisition: { purchasePrice: 220_000 },
  financing: { loanAmount: 400_000 },
  construction: {},
  sale: {},
  hold: {},
  units: [
    { id: "u1", name: "Wohnen", location: "1.OG", kind: "wohnen", area: 220, constructionCostPerSqm: 600, salePricePerSqm: 2500, rentPerSqmMonth: 8 },
    { id: "u2", name: "Geschäft", location: "DG", kind: "gewerbe", area: 185, constructionCostPerSqm: 2000, salePricePerSqm: 3000, rentPerSqmMonth: 10 },
    // In der Excel als "Parkplätze / Lift" mit 50.000 m² × 1 €/m² geführt = Pauschalbetrag
    { id: "u3", name: "Lift", location: "Lift", kind: "pauschal", area: 50_000, constructionCostPerSqm: 1, salePricePerSqm: 0, rentPerSqmMonth: 0 },
  ],
};
