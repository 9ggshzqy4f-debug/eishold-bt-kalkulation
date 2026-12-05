import { EquityKind, ProjectInput, UnitKind, VatMode, type ProjectInput as Input } from "@/lib/calc/schema";

export type Field = { label: string; kind?: "text" | "number" | "percent" | "nullable" | "boolean"; options?: Record<string, string> };
const percent = (label: string): Field => ({ label: `${label} (%)`, kind: "percent" });
const number = (label: string): Field => ({ label, kind: "number" });

export const vatLabels = {
  option: "Verkauf mit USt-Option",
  exempt: "Unecht befreiter Verkauf",
  "excel-legacy": "Excel-Abgleich",
} satisfies Record<(typeof VatMode.options)[number], string>;

export const generalFields = {
  address: { label: "Projektadresse" },
  method: { label: "Kalkulationsmethode" },
  vatMode: { label: "USt-Modus", options: vatLabels },
} satisfies Record<"address" | "method" | "vatMode", Field>;

export const groups = {
  acquisition: { title: "Ankauf", fields: {
    purchasePrice: number("Kaufpreis (€)"),
    purchaseVatRate: percent("USt Kaufpreis"),
    brokerRate: percent("Maklerprovision"),
    brokerVatRate: percent("USt Maklerprovision"),
    landRegistryRate: percent("Grundbucheintragung"),
    transferTaxRate: percent("Grunderwerbsteuer"),
    notaryFlat: number("Notariatskosten (€)"),
    notaryVatRate: percent("USt Notariatskosten"),
  } },
  financing: { title: "Finanzierung", fields: {
    loanAmount: number("Ankaufdarlehen (€)"),
    mortgageFactor: number("Pfandbestellungsfaktor"),
    mortgageRegistrationRate: percent("Pfandeintragung"),
    loanFeeRate: percent("Darlehensgebühr"),
    interestRateAcquisition: percent("Ankaufszins pro Jahr"),
    interestRateConstruction: percent("Bauzins pro Jahr"),
    projectMonths: number("Projektdauer (Monate)"),
    constructionMonths: number("Bauzeit (Monate)"),
    constructionDrawFactor: percent("Durchschnittliche Kreditausnutzung"),
    constructionLoanAmount: { label: "Baukreditrahmen (€)", kind: "nullable" },
  } },
  construction: { title: "Bau", fields: {
    softCostRate: percent("Baunebenkosten"),
    softCostVatRate: percent("USt Baunebenkosten"),
  } },
  sale: { title: "Verkauf", fields: {
    developerFeeRate: percent("Bauträgeranteil"),
    developerFeeIncludesSoftCosts: { label: "Baunebenkosten in Basis für Bauträgeranteil", kind: "boolean" },
    developerFeeVatRate: percent("USt Bauträgeranteil"),
    marketingFlat: number("Vermarktung (€)"),
    marketingVatRate: percent("USt Vermarktung"),
    saleBrokerRate: percent("Verkaufsmakler"),
    saleBrokerVatRate: percent("USt Verkaufsmakler"),
    saleBrokerBase: { label: "Basis für Verkaufsmakler", options: { gross: "Bruttoerlös", net: "Nettoerlös" } },
  } },
  hold: { title: "Bestand", fields: {
    capRate: percent("Kapitalisierungszins"),
  } },
} satisfies { [K in "acquisition" | "financing" | "construction" | "sale" | "hold"]: {
  title: string; fields: Record<keyof Input[K], Field>;
} };

export const unitFields = {
  name: { label: "Bezeichnung" },
  location: { label: "Lage" },
  kind: { label: "Typ", options: {
    wohnen: "Wohnen", gewerbe: "Gewerbe", stellplatz: "Stellplatz", pauschal: "Pauschal",
  } satisfies Record<(typeof UnitKind.options)[number], string> },
  area: number("Fläche (m²) / Menge"),
  constructionCostPerSqm: number("Baukosten (€ je m² / Einheit)"),
  constructionVatRate: percent("USt Bau"),
  includeInSoftCosts: { label: "In Baunebenkostenbasis einbeziehen", kind: "boolean" },
  salePricePerSqm: number("Verkaufspreis (€ je m² / Einheit)"),
  saleVatRate: percent("USt Verkauf"),
  rentPerSqmMonth: number("Monatsmiete (€ je m² / Einheit)"),
} satisfies Record<Exclude<keyof Input["units"][number], "id">, Field>;

export const equityFields = {
  label: { label: "Bezeichnung" },
  kind: { label: "Art", options: {
    cash: "Bareigenkapital", landContribution: "Grundstückseinlage",
    landValueUplift: "Wertsteigerung Grundstück", subordinatedShareholderLoan: "Nachrangiges Gesellschafterdarlehen",
    mezzanine: "Mezzaninekapital", deferredDeveloperFee: "Gestundete Bauträgergebühr",
    guarantee: "Bürgschaft / Garantie", pledgedCollateral: "Fremdsicherheit", developerProfit: "Kalkulierter Projektgewinn",
  } satisfies Record<(typeof EquityKind.options)[number], string> },
  amount: number("Betrag (€)"),
  bankRecognized: { label: "Bankanerkennung", options: { "": "Standard", true: "Ja", false: "Nein" } },
} satisfies Record<Exclude<keyof Input["equitySources"][number], "id">, Field>;

export function newUnit(): Input["units"][number] {
  return ProjectInput.shape.units.element.parse({
    id: crypto.randomUUID(), name: "", kind: "wohnen", area: 0,
    constructionCostPerSqm: 0, salePricePerSqm: 0,
  });
}
