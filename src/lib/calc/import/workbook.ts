import { read, SSF, type WorkSheet } from "xlsx";
import { z } from "zod";
import { calculate } from "../calc";
import { importedDates, milestoneRefs } from "./dates";
import { quickToDetail } from "../quick";
import { ProjectInput, type ProjectInputRaw, type Unit as DetailUnit } from "../schema";

type Layout = "A" | "B";
type Mode = "option" | "exempt";
type Options = { vatMode: Mode; quickMonths: number };
const uploadLimit = 2 * 1024 * 1024;

function normalized(value: unknown) {
  return typeof value === "string" ? value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ") : "";
}

export function detectLayout(sheet: WorkSheet): Layout | null {
  const has = (at: string, word: string) => normalized(sheet[at]?.v).includes(word);
  const typical = has("A7", "kaufpreis") && has("A8", "darlehen");
  if (typical && has("C15", "netto") && has("A29", "bauneben") && has("A33", "bauträger")) return "A";

  for (const shift of [0, -1]) {
    const row = (column: string, index: number) => `${column}${index + shift}`;
    if (has(row("A", 7), "kaufpreis") && has(row("A", 8), "darlehen") &&
        has(row("C", 11), "brutto") && has(row("A", 25), "bauneben") &&
        (has(row("A", 31), "projektkosten") || has(row("A", 33), "projektgewinn"))) return "B";
  }
  return null;
}

function formula(sheet: WorkSheet, address: string) {
  const text = sheet[address]?.f;
  return typeof text === "string" ? text.toUpperCase().replace(/[\s$]/g, "") : "";
}

function text(sheet: WorkSheet, address: string) {
  const value = sheet[address]?.v;
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}

function number(sheet: WorkSheet, address: string, fallback?: number): number {
  const cell = sheet[address];
  const value = cell?.v;
  const hasFormula = Boolean(formula(sheet, address));
  if ((value === undefined || value === null || value === "") && !hasFormula && fallback !== undefined) return fallback;
  if (cell?.t !== "e" && typeof value === "number" && Number.isFinite(value)) return value;
  if (cell?.t !== "e" && typeof value === "string") {
    const clean = value.trim().replace(/\s/g, "");
    if (/^-?\d+(?:[.,]\d+)?%?$/.test(clean)) {
      return Number(clean.replace("%", "").replace(",", ".")) / (clean.endsWith("%") ? 100 : 1);
    }
    if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?€?$/.test(clean)) {
      return Number(clean.replaceAll(".", "").replace(",", ".").replace("€", ""));
    }
  }
  throw new Error(`Zelle ${address} enthält keinen lesbaren Zahlenwert. Speichere die berechnete Excel-Datei erneut.`);
}

function hasValue(sheet: WorkSheet, address: string) {
  const value = sheet[address]?.v;
  return Boolean(formula(sheet, address)) || (value !== undefined && value !== null && value !== "");
}

function softCostRows(sheet: WorkSheet, target: string, start: number, rateCell: string, rate: number) {
  const source = formula(sheet, target);
  if (!rate) return [start, start + 1, start + 2];
  const range = new RegExp(`^SUM\\(C(\\d+):C(\\d+)\\)\\*${rateCell}$`).exec(source);
  if (!range) throw new Error(`Die Baunebenkostenbasis in ${target} ist nicht eindeutig. Prüfe die Formel in der Vorlage.`);
  const first = Number(range[1]);
  const last = Number(range[2]);
  if (first < start || last > start + 2 || last < first) throw new Error(`Die Baunebenkostenbasis in ${target} verweist auf unerwartete Zeilen.`);
  return [start, start + 1, start + 2].filter((row) => row >= first && row <= last);
}

function mortgage(sheet: WorkSheet, loan: number, row = 9) {
  const pattern = new RegExp(`^(?:SUM\\()?C${row - 1}\\*(\\d+(?:\\.\\d+)?)\\)?$`);
  const fixed = pattern.exec(formula(sheet, `C${row}`));
  if (fixed) return Number(fixed[1]);
  if (loan > 0) return number(sheet, `C${row}`) / loan;
  return 1.3;
}

function costRate(fixed: number, base: number, address: string) {
  if (!base && fixed) throw new Error(`Der Betrag in ${address} kann ohne Darlehensbasis nicht umgerechnet werden.`);
  return base ? fixed / base : 0;
}

function commonUnit(sheet: WorkSheet, slot: number, sale: number, rent: number, notices: string[], index = slot - 6) {
  const area = number(sheet, `F${slot}`, 0);
  const construction = number(sheet, `K${slot}`, 0);
  const name = text(sheet, `D${slot}`);
  const label = normalized(name);
  if (index === 3 && construction === 1 && area >= 1000) {
    notices.push(`Die Pauschalposition aus F${slot}/K${slot} wurde mit Menge 1 und unverändertem Gesamtbetrag übernommen.`);
    return { id: `u${index}`, name, kind: "pauschal" as const, area: 1,
      constructionCostPerSqm: area * construction, salePricePerSqm: area * sale, rentPerSqmMonth: area * rent };
  }
  const kind: DetailUnit["kind"] = /gewerb|geschäft|büro/.test(label) ? "gewerbe"
    : /stellpl|parkpl|garage/.test(label) ? "stellplatz" : /pauschal|lift/.test(label) ? "pauschal" : "wohnen";
  return { id: `u${index}`, name, kind, area, constructionCostPerSqm: construction, salePricePerSqm: sale, rentPerSqmMonth: rent };
}

function detailInput(sheet: WorkSheet, mode: Mode, notices: string[]): ProjectInputRaw {
  const loan = number(sheet, "C8");
  const softRate = number(sheet, "B29", 0);
  const included = softCostRows(sheet, "C29", 26, "B29", softRate);
  const fee = number(sheet, "B33", 0);
  const feeFormula = formula(sheet, "C33");
  if (fee && !/^SUM\(C26:C2[89]\)\*B33$/.test(feeFormula)) {
    throw new Error("Die Basis für den Bauträgeranteil in C33 ist nicht eindeutig.");
  }

  if (/SUM\(E26:E29\)/.test(formula(sheet, "F31"))) notices.push("Die Brutto-Bausumme in F31 wurde einschließlich Bauzinsen neu berechnet.");
  if (/SUM\(C34:C35\)/.test(formula(sheet, "D36"))) notices.push("Die Netto-Verkaufskosten in D36 wurden einschließlich Bauträgeranteil neu berechnet.");
  if (/F31/.test(formula(sheet, "C35"))) notices.push("Die Verkaufsprovision in C35 wird auf den Verkaufserlös statt auf Baukosten gerechnet.");
  if ([43, 44, 45].some((row) => formula(sheet, `D${row}`).includes(`B${row}:C${row}`))) {
    notices.push("Die Jahresmiete wurde aus Monatsmiete pro Einheit × Menge × 12 neu berechnet.");
  }
  notices.push("Der Projektgewinn wird nach dem gewählten USt-Modus neu berechnet. Die Excel-Brutto-Differenz bleibt als Abgleich im Rechenkern verfügbar.");
  const brokerFormula = formula(sheet, "C35");

  return {
    address: text(sheet, "A2"), vatMode: mode,
    acquisition: {
      purchasePrice: number(sheet, "C7"), purchaseVatRate: number(sheet, "G16", 0),
      brokerRate: number(sheet, "B17", 0), brokerVatRate: number(sheet, "G17", 0),
      landRegistryRate: number(sheet, "B18", 0), transferTaxRate: number(sheet, "B19", 0),
      notaryFlat: number(sheet, "C20", 0), notaryVatRate: number(sheet, "G20", 0),
    },
    financing: {
      loanAmount: loan, mortgageFactor: mortgage(sheet, loan),
      mortgageRegistrationRate: number(sheet, "B22", 0), loanFeeRate: costRate(number(sheet, "C23", 0), loan, "C23"),
      interestRateAcquisition: number(sheet, "B10", 0), interestRateConstruction: number(sheet, "B11", 0),
      projectMonths: number(sheet, "B12"), constructionMonths: number(sheet, "B13", 0),
      constructionDrawFactor: number(sheet, "B30", 0),
    },
    construction: { softCostRate: softRate, softCostVatRate: number(sheet, "G29", 0) },
    sale: {
      developerFeeRate: fee, developerFeeVatRate: number(sheet, "G33", 0), developerFeeIncludesSoftCosts: /C26:C29/.test(feeFormula),
      marketingFlat: number(sheet, "C34", 0), marketingVatRate: number(sheet, "G34", 0),
      saleBrokerRate: number(sheet, "B35", 0), saleBrokerVatRate: number(sheet, "G35", 0),
      saleBrokerBase: brokerFormula.includes("D42") && !brokerFormula.includes("F42") ? "net" : "gross",
    },
    hold: { capRate: number(sheet, "G45", 0) },
    units: [7, 8, 9].map((slot) => ({
      ...commonUnit(sheet, slot, number(sheet, `B${slot + 32}`, 0), number(sheet, `B${slot + 36}`, 0), notices),
      location: text(sheet, `G${slot}`),
      constructionVatRate: number(sheet, `G${slot + 19}`, 0), saleVatRate: number(sheet, `G${slot + 32}`, 0),
      includeInSoftCosts: included.includes(slot + 19),
    })),
  };
}

function quickInput(sheet: WorkSheet, months: number, notices: string[]): ProjectInputRaw {
  const shift = normalized(sheet.A6?.v).includes("kaufpreis") ? -1 : 0;
  const ref = (col: string, row: number) => `${col}${row + shift}`;
  const value = (col: string, row: number, fallback?: number) => number(sheet, ref(col, row), fallback);
  const withFee = normalized(sheet[ref("A", 28)]?.v).includes("bauträger");
  const marketing = withFee ? 29 : 28;
  const broker = marketing + 1;
  const loan = value("C", 8);
  const softRate = value("B", 25, 0);
  const included = softCostRows(sheet, ref("C", 25), 22 + shift, ref("B", 25), softRate);
  const declaredInterest = value("B", 20, 0);
  const isFlatInterest = hasValue(sheet, ref("C", 20)) && !formula(sheet, ref("C", 20));
  const interestFactor = isFlatInterest ? costRate(value("C", 20), loan, ref("C", 20)) : declaredInterest;
  const declaredBroker = value("B", broker, 0);
  const brokerIsFlat = hasValue(sheet, ref("C", broker)) && !formula(sheet, ref("C", broker));
  const units = [7, 8, 9].map((slot) => ({
    ...commonUnit(sheet, slot + shift, value("E", slot + 15, 0), value("I", slot + 15, 0), notices, slot - 6),
    includeInSoftCosts: included.includes(slot + 15 + shift),
  }));
  const totalSale = units.reduce((sum, unit) => sum + unit.area * unit.salePricePerSqm, 0);
  if (brokerIsFlat) notices.push(`Der feste Maklerbetrag aus ${ref("C", broker)} wurde in einen Satz auf den Verkaufserlös umgerechnet.`);
  if (isFlatInterest) notices.push(`Der in ${ref("C", 20)} hinterlegte Zinsbetrag wurde in einen Faktor für die gewählte Laufzeit umgerechnet.`);
  notices.push(`Der Monatsgewinn wird mit der gewählten Projektdauer von ${months} Monaten berechnet. Vorlage B wird als unecht befreiter Verkauf übernommen.`);
  const input = quickToDetail({
    address: text(sheet, "A2"), projectMonths: months, loanAmount: loan, purchasePrice: value("C", 7),
    purchaseBrokerRate: value("B", 13, 0), landRegistryRate: value("B", 14, 0),
    transferTaxRate: value("B", 15, 0), notaryFlat: value("C", 16, 0),
    mortgageFactor: mortgage(sheet, loan, 9 + shift), mortgageRegistrationRate: value("B", 18, 0),
    loanFeeRate: value("B", 19, 0), interestFactor, softCostRate: softRate,
    constructionVatRate: value("B", 26, 0), marketingFlat: value("C", marketing, 0),
    saleBrokerRate: brokerIsFlat ? costRate(value("C", broker), totalSale, ref("C", broker)) : declaredBroker, units,
  });
  if (withFee) {
    const developerFeeRate = value("B", 28, 0);
    const feeFormula = formula(sheet, ref("C", 28));
    const base = [22, 23, 24].map((row) => ref("C", row)).join("+");
    if (developerFeeRate && feeFormula !== `SUM((${base})*${ref("B", 28)})`) {
      throw new Error(`Die Basis für den Bauträgeranteil in ${ref("C", 28)} ist nicht eindeutig.`);
    }
    input.sale.developerFeeRate = developerFeeRate;
    notices.push("Der separate Bauträgeranteil aus Vorlage B wurde mit seiner Baukostenbasis übernommen.");
  }
  return input;
}

function extractDates(sheet: WorkSheet, date1904: boolean, notices: string[]) {
  const dates: Record<string, string> = {};
  const skipped: string[] = [];
  const shift = normalized(sheet.A28?.v).includes("bauträger") ? 1 : 0;
  for (const [kind, { cell: reference, label, pattern }] of Object.entries(milestoneRefs)) {
    const offset = (address: string) => address.replace(/\d+$/, (row) => String(Number(row) + shift));
    if (!pattern.test(normalized(sheet[offset(label)]?.v))) continue;
    const address = offset(reference);
    const cell = sheet[address];
    const value = cell?.v;
    if (value === undefined || value === "" || value === null || value === 0) continue;
    const excel = typeof value === "number" && typeof cell.z === "string" && SSF.is_date(cell.z)
      ? SSF.parse_date_code(value, { date1904 }) : null;
    const candidate = excel ? `${excel.y}-${String(excel.m).padStart(2, "0")}-${String(excel.d).padStart(2, "0")}` : value;
    const checked = z.iso.date().safeParse(candidate);
    if (checked.success && !checked.data.startsWith("0000-")) dates[kind] = checked.data;
    else skipped.push(address);
  }
  if (skipped.length) notices.push(`Zeitplanangaben ohne eindeutiges Datum wurden ausgelassen (${skipped.join(", ")}).`);
  return importedDates.parse(dates);
}

export function openWorkbook(bytes: ArrayBuffer, filename: string) {
  if (!/\.xlsx?$/i.test(filename) || !bytes.byteLength || bytes.byteLength > uploadLimit) {
    throw new Error("Wähle eine .xls- oder .xlsx-Datei bis 2 MB.");
  }
  const sig = new Uint8Array(bytes, 0, Math.min(8, bytes.byteLength));
  const signature = /\.xlsx$/i.test(filename) ? [0x50, 0x4b, 3, 4] : [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (!signature.every((value, index) => sig[index] === value)) throw new Error("Das Dateiformat passt nicht zur Dateiendung.");

  const book = read(bytes, { sheetRows: 60, cellFormula: true, cellNF: true, cellHTML: false, bookVBA: false });
  const sheets = book.SheetNames.flatMap((name) => {
    const layout = detectLayout(book.Sheets[name]);
    return layout ? [{ name, layout }] : [];
  });
  if (!sheets.length) throw new Error("Die Zellbeschriftungen passen zu keiner der beiden BT-Kalkulationsvorlagen.");

  return {
    sheets,
    analyze(name: string, options: Options) {
      const match = sheets.find((entry) => entry.name === name);
      if (!match) throw new Error("Wähle ein erkanntes Tabellenblatt.");
      const sheet = book.Sheets[name];
      const notices = ["Excel-Formeln wurden nicht ausgeführt. Die App hat die Ergebnisse aus den übernommenen Eingaben neu berechnet."];
      const raw = match.layout === "A" ? detailInput(sheet, options.vatMode, notices) : quickInput(sheet, options.quickMonths, notices);
      const input = ProjectInput.parse(raw);
      const result = calculate(input);
      const dates = match.layout === "B" ? extractDates(sheet, book.Workbook?.WBProps?.date1904 === true, notices) : {};
      return {
        layout: match.layout, input, dates, notices, totalCost: result.totalCost.gross, profit: result.profit,
        profitPerMonth: result.profit / input.financing.projectMonths,
      };
    },
  };
}

export type WorkbookImport = ReturnType<typeof openWorkbook>;
export type ImportReport = ReturnType<WorkbookImport["analyze"]>;
