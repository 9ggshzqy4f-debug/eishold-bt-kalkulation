import { z } from "zod";

/**
 * Eingabemodell einer Bauträger-Kalkulation (Ausbaustufe 1).
 * Abgeleitet aus "BT-Kalkulation.xls" (Tabelle1). Zellbezüge stehen jeweils im Kommentar.
 */

const rate = z.number().min(0).max(1);
const money = z.number().min(0);

/** USt-Behandlung des Projekts. */
export const VatMode = z.enum([
  /** Wie die Excel: Gewinn = Brutto-Erlös − Brutto-Kosten (J37). Nur zum Abgleich mit der Altdatei. */
  "excel-legacy",
  /** Verkauf mit USt-Option: Vorsteuer abziehbar → Gewinn = Netto-Erlös − Netto-Kosten. */
  "option",
  /** Unecht befreiter Verkauf: keine USt auf Erlös, Vorsteuer nicht abziehbar → Gewinn = Erlös − Brutto-Kosten. */
  "exempt",
]);
export type VatMode = z.infer<typeof VatMode>;

export const UnitKind = z.enum(["wohnen", "gewerbe", "stellplatz", "pauschal"]);

/** Eine Nutzungseinheit / Flächenposition (Excel-Zeilen 7–9, 26–28, 39–41, 43–45). */
export const Unit = z.object({
  id: z.string(),
  name: z.string(), // D7 "Wohnen"
  location: z.string().optional(), // G7 "1.OG"
  kind: UnitKind,
  /** m² – bei kind "pauschal" Menge (Excel: Lift 50.000 × 1 €/m²). */
  area: z.number().min(0), // F7
  constructionCostPerSqm: money, // K7
  constructionVatRate: rate.default(0.2), // G26
  includeInSoftCosts: z.boolean().default(true),
  salePricePerSqm: money, // B39
  saleVatRate: rate.default(0.2), // G39
  rentPerSqmMonth: money.default(0), // B43
});
export type Unit = z.infer<typeof Unit>;

export const ProjectInput = z.object({
  schemaVersion: z.literal(1).default(1),
  address: z.string(), // A2
  method: z.string().default("BAUTRÄGER VERKAUF100"), // L2
  vatMode: VatMode.default("option"),

  acquisition: z.object({
    purchasePrice: money, // C7
    purchaseVatRate: rate.default(0), // G16
    brokerRate: rate.default(0.03), // B17
    brokerVatRate: rate.default(0.2), // G17
    landRegistryRate: rate.default(0.011), // B18 GB-Eintragung
    transferTaxRate: rate.default(0.035), // B19 GrESt
    notaryFlat: money.default(3000), // C20
    notaryVatRate: rate.default(0.2), // G20
  }),

  financing: z.object({
    loanAmount: money, // C8
    mortgageFactor: z.number().min(1).default(1.3), // C9 = C8 × 1,3
    mortgageRegistrationRate: rate.default(0.012), // B22
    loanFeeRate: rate.default(0), // B23 (Excel: fixer Wert 0)
    interestRateAcquisition: rate.default(0.06), // B10
    interestRateConstruction: rate.default(0.06), // B11
    projectMonths: z.number().int().min(1).default(18), // B12
    constructionMonths: z.number().int().min(0).default(12), // B13
    /** Durchschnittliche Ausnutzung der Baufinanzierung (B30 = 0,5). */
    constructionDrawFactor: rate.default(0.5),
    /**
     * Baukredit-Rahmen. Die Excel verzinst die Bau- und Nebenkosten (C30), nennt aber keinen Rahmen.
     * null = Bau- + Baunebenkosten netto (Annahme, bitte prüfen).
     */
    constructionLoanAmount: money.nullable().default(null),
  }),

  construction: z.object({
    softCostRate: rate.default(0.2), // B29 Baunebenkosten
    softCostVatRate: rate.default(0.2), // G29
  }),

  sale: z.object({
    developerFeeRate: rate.default(0.05), // B33 Bauträgeranteil
    developerFeeIncludesSoftCosts: z.boolean().default(false),
    developerFeeVatRate: rate.default(0.2), // G33
    marketingFlat: money.default(10000), // C34
    marketingVatRate: rate.default(0), // G34
    saleBrokerRate: rate.default(0.018), // B35
    saleBrokerVatRate: rate.default(0), // G35
    /** Excel rechnet die Verkaufsprovision vom Brutto-Erlös (C35 = F42 × B35). */
    saleBrokerBase: z.enum(["gross", "net"]).default("gross"),
  }),

  hold: z.object({
    capRate: rate.default(0.04), // G45 Kapitalisierungszins für Bestandshaltung
  }),

  units: z.array(Unit).min(1),

  /** Eigenkapital- und Sicherheitenstruktur für die Bankaufbereitung. */
  equitySources: z.array(z.lazy(() => EquitySource)).default([]),
});

/**
 * Art der Mittel bzw. Sicherheit. Die Stufe sagt, wie Banken sie üblicherweise sehen:
 *  1 = hartes EK, 2 = EK-ähnlich (je nach Bank), 3 = Sicherheit / kein EK, 4 = rein wirtschaftlich
 */
export const EquityKind = z.enum([
  "cash", // 1 eingezahltes Bareigenkapital
  "landContribution", // 1 eingebrachtes Grundstück (zum Buchwert/Kaufpreis)
  "landValueUplift", // 2 Wertsteigerung Grundstück (Gutachten)
  "subordinatedShareholderLoan", // 2 Gesellschafterdarlehen mit Rangrücktritt
  "mezzanine", // 2 Nachrang-/Mezzaninkapital
  "deferredDeveloperFee", // 2 gestundete Bauträgergebühr / Eigenleistung
  "guarantee", // 3 Bürgschaft / Garantie (gebürgtes EK)
  "pledgedCollateral", // 3 Fremdsicherheit: Depot, Sparbuch, Pfandrecht auf anderer Liegenschaft
  "developerProfit", // 4 kalkulierter Projektgewinn
]);
export type EquityKind = z.infer<typeof EquityKind>;

export const EquitySource = z.object({
  id: z.string(),
  kind: EquityKind,
  label: z.string(),
  amount: money,
  /** Wird von der konkreten Bank als EK anerkannt (Override je Bankgespräch). */
  bankRecognized: z.boolean().optional(),
});
export type EquitySource = z.infer<typeof EquitySource>;
export type ProjectInput = z.infer<typeof ProjectInput>;
export type ProjectInputRaw = z.input<typeof ProjectInput>;
