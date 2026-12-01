import { z } from "zod";
import { ProjectInput, UnitKind, type ProjectInput as DetailInput } from "./schema";

const amount = z.number().min(0);
const rate = amount.max(1);

export const QuickInput = z.object({
  address: z.string().default(""),
  purchasePrice: amount,
  loanAmount: amount,
  purchaseBrokerRate: rate,
  landRegistryRate: rate,
  transferTaxRate: rate,
  notaryFlat: amount,
  mortgageFactor: z.number().min(1),
  mortgageRegistrationRate: rate,
  loanFeeRate: rate.default(0),
  interestFactor: amount,
  projectMonths: z.number().int().min(1),
  softCostRate: rate,
  constructionVatRate: rate,
  marketingFlat: amount,
  saleBrokerRate: rate,
  units: z.array(z.object({
    id: z.string(),
    name: z.string(),
    kind: UnitKind,
    area: amount,
    constructionCostPerSqm: amount,
    includeInSoftCosts: z.boolean(),
    salePricePerSqm: amount,
    rentPerSqmMonth: amount.default(0),
  })).min(1),
});
export type QuickInput = z.input<typeof QuickInput>;

export function calculateQuick(raw: QuickInput) {
  const input = QuickInput.parse(raw);
  const purchaseBroker = input.purchasePrice * input.purchaseBrokerRate;
  const landRegistry = input.purchasePrice * input.landRegistryRate;
  const transferTax = input.purchasePrice * input.transferTaxRate;
  const acquisition = input.purchasePrice + purchaseBroker + landRegistry + transferTax + input.notaryFlat;

  const mortgageRegistration = input.loanAmount * input.mortgageFactor * input.mortgageRegistrationRate;
  const interest = input.loanAmount * input.interestFactor;
  const financing = mortgageRegistration + interest + input.loanAmount * input.loanFeeRate;

  const lines = input.units.map((unit) => ({
    netConstruction: unit.area * unit.constructionCostPerSqm,
    grossRevenue: unit.area * unit.salePricePerSqm,
    includeInSoftCosts: unit.includeInSoftCosts,
  }));
  const netConstruction = lines.reduce((sum, line) => sum + line.netConstruction, 0);
  const softCostBase = lines.reduce((sum, line) => sum + (line.includeInSoftCosts ? line.netConstruction : 0), 0);
  const softCosts = softCostBase * input.softCostRate;
  const constructionVat = (netConstruction + softCosts) * input.constructionVatRate;
  const construction = netConstruction + softCosts + constructionVat;

  const revenue = lines.reduce((sum, line) => sum + line.grossRevenue, 0);
  const saleBroker = revenue * input.saleBrokerRate;
  const sale = input.marketingFlat + saleBroker;
  const totalCost = acquisition + financing + construction + sale;
  const profit = revenue - totalCost;

  return {
    acquisition, financing, construction, netConstruction, softCostBase, softCosts, constructionVat, sale,
    revenue, totalCost, profit, profitPerMonth: profit / input.projectMonths,
  };
}

export function quickToDetail(raw: QuickInput): DetailInput {
  const input = QuickInput.parse(raw);
  const annualInterest = input.interestFactor / (input.projectMonths / 12);
  if (annualInterest > 1) {
    throw new RangeError("Der Zinsfaktor ergibt für die Projektdauer einen Jahreszins über 100 %.");
  }
  return ProjectInput.parse({
    address: input.address,
    vatMode: "exempt",
    acquisition: {
      purchasePrice: input.purchasePrice, purchaseVatRate: 0,
      brokerRate: input.purchaseBrokerRate, brokerVatRate: 0,
      landRegistryRate: input.landRegistryRate, transferTaxRate: input.transferTaxRate,
      notaryFlat: input.notaryFlat, notaryVatRate: 0,
    },
    financing: {
      loanAmount: input.loanAmount, mortgageFactor: input.mortgageFactor,
      mortgageRegistrationRate: input.mortgageRegistrationRate, loanFeeRate: input.loanFeeRate,
      interestRateAcquisition: annualInterest,
      interestRateConstruction: 0, projectMonths: input.projectMonths,
      constructionMonths: 0, constructionLoanAmount: 0,
    },
    construction: {
      softCostRate: input.softCostRate,
      softCostVatRate: input.constructionVatRate,
    },
    sale: {
      developerFeeRate: 0, marketingFlat: input.marketingFlat, marketingVatRate: 0,
      saleBrokerRate: input.saleBrokerRate, saleBrokerVatRate: 0, saleBrokerBase: "gross",
    },
    hold: {},
    units: input.units.map((unit) => ({
      id: unit.id, name: unit.name, kind: unit.kind, area: unit.area,
      constructionCostPerSqm: unit.constructionCostPerSqm, constructionVatRate: input.constructionVatRate,
      salePricePerSqm: unit.salePricePerSqm, saleVatRate: 0, rentPerSqmMonth: unit.rentPerSqmMonth,
      includeInSoftCosts: unit.includeInSoftCosts,
    })),
  });
}
