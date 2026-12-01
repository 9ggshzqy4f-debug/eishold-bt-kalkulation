import { ProjectInput, type EquityKind, type ProjectInputRaw } from "./schema";

export const DETAIL_ENGINE_VERSION = "detail-2";

export const EQUITY_TIER: Record<EquityKind, 1 | 2 | 3 | 4> = {
  cash: 1,
  landContribution: 1,
  landValueUplift: 2,
  subordinatedShareholderLoan: 2,
  mezzanine: 2,
  deferredDeveloperFee: 2,
  guarantee: 3,
  pledgedCollateral: 3,
  developerProfit: 4,
};

export type EquityStack = {
  /** Stufe 1: hartes EK */
  hard: number;
  /** Stufe 2: EK-ähnlich, bankabhängig */
  quasi: number;
  /** Stufe 3: Sicherheiten (Bürgschaft, Fremdsicherheiten) – kein EK, senkt aber das Bankrisiko */
  collateral: number;
  /** Stufe 4: wirtschaftlich (Projektgewinn) */
  economic: number;
  /** Was die Bank laut Overrides/Default als EK anerkennt */
  bankRecognized: number;
  /** Deckung des Kapitalbedarfs durch hartes EK */
  hardCoverage: number | null;
  /** Lücke zwischen benötigtem EK und anerkanntem EK (positiv = fehlt) */
  gap: number;
};

export type CostGroup = "acquisition" | "financing" | "construction" | "sale";

export type LineItem = {
  key: string;
  label: string;
  group: CostGroup;
  net: number;
  vatRate: number;
  vat: number;
  gross: number;
};

export type GroupTotal = { net: number; vat: number; gross: number };

export type CalcResult = {
  lines: LineItem[];
  groups: Record<CostGroup, GroupTotal>;
  /** Gesamtinvestitionskosten (C37 / E37). */
  totalCost: GroupTotal;
  revenue: { net: number; vat: number; gross: number; byUnit: { unitId: string; net: number; gross: number }[] };
  /** Projektgewinn je nach USt-Modus. */
  profit: number;
  /** Zum Vergleich: Excel-Formel J37 (Brutto − Brutto), unabhängig vom Modus. */
  profitExcelLegacy: number;
  margin: { onCost: number; onRevenue: number };
  financing: {
    mortgageAmount: number;
    loanAmount: number;
    constructionLoanAmount: number;
    /** Bares Eigenkapital = Kapitalbedarf − Fremdkapital. */
    equityRequired: number;
    /** Wirtschaftliches EK für die Bankdarstellung = bares EK + Projektgewinn. Getrennt ausweisen! */
    economicEquity: number;
    returnOnEquity: number | null;
    loanToCost: number;
  };
  hold: { annualRent: number; grossYieldOnNetSale: number; capitalizedValue: number };
  equity: EquityStack;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export const calculate = (raw: ProjectInputRaw): CalcResult => {
  const p = ProjectInput.parse(raw);
  const { acquisition: a, financing: f, construction: c, sale: s } = p;
  const lines: LineItem[] = [];

  const add = (key: string, label: string, group: CostGroup, net: number, vatRate: number) => {
    const vat = net * vatRate;
    lines.push({ key, label, group, net, vatRate, vat, gross: net + vat });
    return net;
  };

  // --- Erlöse (Zeilen 39–42) ---
  const byUnit = p.units.map((u) => {
    const net = u.area * u.salePricePerSqm;
    return { unitId: u.id, net, gross: net * (1 + u.saleVatRate) };
  });
  const revenueNet = byUnit.reduce((x, u) => x + u.net, 0);
  const revenueGrossWithVat = byUnit.reduce((x, u) => x + u.gross, 0);

  // --- Ankauf (Zeilen 16–20) ---
  add("purchase", "Kaufpreis", "acquisition", a.purchasePrice, a.purchaseVatRate);
  add("purchaseBroker", "Makler Ankauf", "acquisition", a.purchasePrice * a.brokerRate, a.brokerVatRate);
  add("landRegistry", "Grundbuch-Eintragung", "acquisition", a.purchasePrice * a.landRegistryRate, 0);
  add("transferTax", "Grunderwerbsteuer", "acquisition", a.purchasePrice * a.transferTaxRate, 0);
  add("notary", "Notar / Anwalt", "acquisition", a.notaryFlat, a.notaryVatRate);

  // --- Finanzierung Ankauf (Zeilen 22–24) ---
  const mortgageAmount = f.loanAmount * f.mortgageFactor;
  add("mortgageRegistration", "Pfandrecht GB-Eintragung", "financing", mortgageAmount * f.mortgageRegistrationRate, 0);
  add("loanFee", "Darlehensvergebühr", "financing", f.loanAmount * f.loanFeeRate, 0);
  add(
    "acquisitionInterest",
    "Zinsen Ankaufsfinanzierung",
    "financing",
    (f.loanAmount * f.interestRateAcquisition * f.projectMonths) / 12,
    0,
  );

  // --- Bau (Zeilen 26–30) ---
  let hardCost = 0;
  let softCostBase = 0;
  for (const u of p.units) {
    const cost = add(`build:${u.id}`, `Umbau ${u.name}`, "construction", u.area * u.constructionCostPerSqm, u.constructionVatRate);
    hardCost += cost;
    if (u.includeInSoftCosts) softCostBase += cost;
  }
  const softCost = add("softCost", "Baunebenkosten", "construction", softCostBase * c.softCostRate, c.softCostVatRate);
  add(
    "constructionInterest",
    "Bauzinsen",
    "construction",
    (((hardCost + softCost) * f.interestRateConstruction * f.constructionMonths) / 12) * f.constructionDrawFactor,
    0,
  );

  // --- Verkauf (Zeilen 33–35) ---
  add("developerFee", "Bauträgeranteil", "sale", (hardCost + (s.developerFeeIncludesSoftCosts ? softCost : 0)) * s.developerFeeRate, s.developerFeeVatRate);
  add("marketing", "Vermarktung", "sale", s.marketingFlat, s.marketingVatRate);
  const brokerBase = s.saleBrokerBase === "gross" ? revenueGrossWithVat : revenueNet;
  add("saleBroker", "Makler Verkauf", "sale", brokerBase * s.saleBrokerRate, s.saleBrokerVatRate);

  const sum = (items: LineItem[]): GroupTotal => ({
    net: items.reduce((x, l) => x + l.net, 0),
    vat: items.reduce((x, l) => x + l.vat, 0),
    gross: items.reduce((x, l) => x + l.gross, 0),
  });
  const groupKeys: CostGroup[] = ["acquisition", "financing", "construction", "sale"];
  const groups = Object.fromEntries(groupKeys.map((g) => [g, sum(lines.filter((l) => l.group === g))])) as Record<
    CostGroup,
    GroupTotal
  >;
  const totalCost = sum(lines);

  // --- Gewinn je USt-Modus ---
  const profitExcelLegacy = revenueGrossWithVat - totalCost.gross;
  const revenueForMode = p.vatMode === "option" ? revenueNet : p.vatMode === "exempt" ? revenueNet : revenueGrossWithVat;
  const costForMode = p.vatMode === "option" ? totalCost.net : totalCost.gross;
  const profit = revenueForMode - costForMode;

  // --- Kapitalstruktur ---
  const constructionLoanAmount = f.constructionLoanAmount ?? hardCost + softCost;
  // Vorsteuer muss vorfinanziert werden → Kapitalbedarf brutto.
  const equityRequired = Math.max(0, totalCost.gross - f.loanAmount - constructionLoanAmount);

  // --- Bestandshaltung (Zeilen 43–45) ---
  const annualRent = p.units.reduce((x, u) => x + u.area * u.rentPerSqmMonth * 12, 0);

  // --- EK-Stack: Gewinn wird automatisch als Stufe 4 ergänzt, falls nicht erfasst ---
  const sources = [...p.equitySources];
  if (!sources.some((e) => e.kind === "developerProfit") && profit > 0) {
    sources.push({ id: "auto-profit", kind: "developerProfit", label: "Projektgewinn (kalkuliert)", amount: profit });
  }
  const byTier = (t: number) =>
    sources.filter((e) => EQUITY_TIER[e.kind] === t).reduce((x, e) => x + e.amount, 0);
  const bankRecognized = sources
    .filter((e) => e.bankRecognized ?? EQUITY_TIER[e.kind] === 1)
    .reduce((x, e) => x + e.amount, 0);
  const hard = byTier(1);
  const equity: EquityStack = {
    hard,
    quasi: byTier(2),
    collateral: byTier(3),
    economic: byTier(4),
    bankRecognized,
    hardCoverage: equityRequired > 0 ? hard / equityRequired : null,
    gap: equityRequired - bankRecognized,
  };

  return {
    lines: lines.map((l) => ({ ...l, net: round2(l.net), vat: round2(l.vat), gross: round2(l.gross) })),
    groups,
    totalCost,
    revenue: { net: revenueNet, vat: revenueGrossWithVat - revenueNet, gross: revenueGrossWithVat, byUnit },
    profit,
    profitExcelLegacy,
    margin: { onCost: profit / costForMode, onRevenue: profit / revenueForMode },
    financing: {
      mortgageAmount,
      loanAmount: f.loanAmount,
      constructionLoanAmount,
      equityRequired,
      economicEquity: equityRequired + Math.max(0, profit),
      returnOnEquity: equityRequired > 0 ? profit / equityRequired : null,
      loanToCost: (f.loanAmount + constructionLoanAmount) / totalCost.gross,
    },
    hold: {
      annualRent,
      grossYieldOnNetSale: revenueNet > 0 ? annualRent / revenueNet : 0,
      capitalizedValue: p.hold.capRate > 0 ? annualRent / p.hold.capRate : 0,
    },
    equity,
  };
};
