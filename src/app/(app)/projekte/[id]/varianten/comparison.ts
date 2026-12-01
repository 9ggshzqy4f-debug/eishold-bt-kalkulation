import { z } from "zod";

const amount = z.number();
const group = z.object({ gross: amount });
const snapshot = z.object({
  totalCost: group,
  groups: z.object({ acquisition: group, financing: group, construction: group, sale: group }),
  revenue: z.object({ net: amount, gross: amount }),
  profit: amount,
  financing: z.object({ equityRequired: amount }),
  hold: z.object({ annualRent: amount }),
});

export function compareVariants(before: unknown, after: unknown) {
  const left = snapshot.safeParse(before);
  const right = snapshot.safeParse(after);
  if (!left.success || !right.success) return null;

  const values = (result: z.infer<typeof snapshot>) => [
    ["Ankauf brutto", result.groups.acquisition.gross],
    ["Finanzierungskosten brutto", result.groups.financing.gross],
    ["Baukosten brutto", result.groups.construction.gross],
    ["Verkaufskosten brutto", result.groups.sale.gross],
    ["Investitionskosten brutto", result.totalCost.gross],
    ["Verkaufserlös netto", result.revenue.net],
    ["Verkaufserlös brutto", result.revenue.gross],
    ["Projektgewinn", result.profit],
    ["Eigenkapitalbedarf", result.financing.equityRequired],
    ["Jahresmiete", result.hold.annualRent],
  ] as const;

  const rightValues = values(right.data);
  return values(left.data).map(([label, baseline], index) => {
    const comparison = rightValues[index][1];
    return { label, baseline, comparison, difference: comparison - baseline };
  });
}
