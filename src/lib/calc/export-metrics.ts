import { calculate } from "./calc";
import type { ProjectInput } from "./schema";

export function presaleRatio(contractedNet: number | null, plannedNet: number) {
  return contractedNet === null || plannedNet <= 0 ? null : contractedNet / plannedNet;
}

export function stressScenarios(input: ProjectInput) {
  const basis = calculate(input);
  const assumptions = [
    { label: "Basis", construction: 1, sale: 1 },
    { label: "Baukosten +10 %", construction: 1.1, sale: 1 },
    { label: "Verkaufspreise −10 %", construction: 1, sale: 0.9 },
    { label: "Baukosten +10 %, Verkaufspreise −10 %", construction: 1.1, sale: 0.9 },
  ];
  return assumptions.map(({ label, construction, sale }) => {
    const result = construction === 1 && sale === 1 ? basis : calculate({
      ...input,
      units: input.units.map((unit) => ({
        ...unit,
        constructionCostPerSqm: unit.constructionCostPerSqm * construction,
        salePricePerSqm: unit.salePricePerSqm * sale,
      })),
    });
    return { label, profit: result.profit, delta: result.profit - basis.profit, loanToCost: result.financing.loanToCost };
  });
}
