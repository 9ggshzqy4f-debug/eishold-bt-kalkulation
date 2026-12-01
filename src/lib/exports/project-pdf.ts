import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { calculate } from "@/lib/calc/calc";
import { presaleRatio, stressScenarios } from "@/lib/calc/export-metrics";
import type { ProjectInput } from "@/lib/calc/schema";

const width = 595.28;
const height = 841.89;
const margin = 47;
const contentWidth = width - 2 * margin;
const accent = rgb(0.12, 0.34, 0.27);
const ink = rgb(0.12, 0.16, 0.15);
const muted = rgb(0.33, 0.39, 0.37);
const separator = rgb(0.85, 0.89, 0.87);
const euro = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" });
const percent = new Intl.NumberFormat("de-AT", { style: "percent", maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat("de-AT", { dateStyle: "long", timeZone: "Europe/Vienna" });
const vat = { option: "Verkauf mit USt-Option", exempt: "Unecht befreiter Verkauf", "excel-legacy": "Excel-Abgleich" };

export type PdfKind = "investoren" | "bank";
const titles = { investoren: "Investoren-Exposé", bank: "Bankaufbereitung" };
const money = (value: number | null) => value !== null && Number.isFinite(value) ? euro.format(value) : "—";
const ratio = (value: number | null) => value !== null && Number.isFinite(value) ? percent.format(value) : "—";

export async function renderProjectPdf({
  name, input, kind, updatedAt, contractedNet,
}: {
  name: string; input: ProjectInput; kind: PdfKind; updatedAt: Date; contractedNet: number | null;
}) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${name} | ${titles[kind]}`);
  pdf.setCreator("eishold BT-Kalkulation");
  pdf.setLanguage("de-AT");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const characters = new Set(regular.getCharacterSet());
  const supported = (value: string) => Array.from(value.normalize("NFC").replace(/\s/gu, " "))
    .map((character) => characters.has(character.codePointAt(0)!) ? character : character === "−" ? "-" : "?").join("");

  let page: PDFPage;
  let y = 0;
  function startPage() {
    page = pdf.addPage([width, height]);
    page.drawText("eishold", { x: margin, y: height - 49, font: bold, size: 23, color: accent });
    page.drawText("BT-Kalkulation", { x: margin + 83, y: height - 47, font: regular, size: 10, color: muted });
    page.drawLine({ start: { x: margin, y: height - 66 }, end: { x: width - margin, y: height - 66 }, thickness: 1, color: accent });
    y = height - 104;
  }
  function reserve(space: number) {
    if (y - space < 59) startPage();
  }
  function paragraph(value: string, size = 10, emphasis = false) {
    const font = emphasis ? bold : regular;
    const words = supported(value).split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const proposed = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(proposed, size) <= contentWidth) {
        line = proposed;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (font.widthOfTextAtSize(line + character, size) > contentWidth) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    if (line) lines.push(line);
    for (const text of lines) {
      reserve(size + 6);
      page.drawText(text, { x: margin, y, font, size, color: emphasis ? ink : muted });
      y -= size + 6;
    }
  }
  function section(title: string, reserveRows = 1) {
    reserve(33 + 22 * reserveRows);
    y -= 13;
    page.drawText(supported(title), { x: margin, y, font: bold, size: 13, color: accent });
    y -= 22;
  }
  function row(label: string, value: string) {
    reserve(22);
    const text = supported(value);
    page.drawText(supported(label), { x: margin, y, font: regular, size: 10, color: ink });
    page.drawText(text, { x: width - margin - bold.widthOfTextAtSize(text, 10), y, font: bold, size: 10, color: ink });
    page.drawLine({ start: { x: margin, y: y - 6 }, end: { x: width - margin, y: y - 6 }, thickness: 0.5, color: separator });
    y -= 22;
  }

  const result = calculate(input);
  const revenue = input.vatMode === "excel-legacy" ? result.revenue.gross : result.revenue.net;
  startPage();
  paragraph(titles[kind], 25, true);
  paragraph(name, 16, true);
  if (input.address.trim()) paragraph(input.address);
  paragraph(`Kalkulationsstand ${date.format(updatedAt)} · ${vat[input.vatMode]}`);

  section("Projektkennzahlen", 5);
  row("Investitionskosten brutto", money(result.totalCost.gross));
  row("Verkaufserlös im gewählten USt-Modus", money(revenue));
  row("Kalkulierter Projektgewinn", money(result.profit));
  row("Gewinnmarge auf Verkaufserlös", ratio(result.margin.onRevenue));
  row("Projektlaufzeit", `${input.financing.projectMonths} Monate`);

  if (kind === "investoren") {
    section("Investitionskosten nach Bereichen", 4);
    row("Ankauf", money(result.groups.acquisition.gross));
    row("Finanzierung", money(result.groups.financing.gross));
    row("Bau", money(result.groups.construction.gross));
    row("Verkauf", money(result.groups.sale.gross));
    section("Bestand", 2);
    row("Kalkulierte Jahresmiete", money(result.hold.annualRent));
    row("Kalkulierter Ertragswert", money(result.hold.capitalizedValue));
  } else {
    section("Finanzierung", 6);
    row("Ankaufdarlehen", money(result.financing.loanAmount));
    row("Baukreditrahmen laut Kalkulation", money(result.financing.constructionLoanAmount));
    row("Eigenkapitalbedarf", money(result.financing.equityRequired));
    row("LTC · Fremdkapital / Investitionskosten brutto", ratio(result.financing.loanToCost));
    row("Vertraglich gesicherter Netto-Verkaufserlös", contractedNet === null ? "Keine Angabe" : money(contractedNet));
    row("Vorverwertungsquote", ratio(presaleRatio(contractedNet, result.revenue.net)));
    paragraph("Vorverwertungsquote = vertraglich gesicherter Netto-Verkaufserlös geteilt durch geplanten Netto-Verkaufserlös. Der Vertragswert ist eine Eingabe für diesen Export.");

    section("Eigenkapital und Sicherheiten", 6);
    row("Hartes Eigenkapital", money(result.equity.hard));
    row("Eigenkapitalähnliche Mittel", money(result.equity.quasi));
    row("Sicherheiten (separat ausgewiesen)", money(result.equity.collateral));
    row("Wirtschaftliche Positionen (inkl. kalkuliertem Gewinn)", money(result.equity.economic));
    row("Als bankanerkannt erfasst", money(result.equity.bankRecognized));
    row("Finanzierungslücke / Überschuss bei negativem Wert", money(result.equity.gap));

    section("Stresstabelle", 5);
    const columns = [width - margin - 176, width - margin - 75, width - margin];
    function stressRow(label: string, values: string[], heading = false) {
      reserve(22);
      const font = heading ? bold : regular;
      page.drawText(supported(label), { x: margin, y, font, size: 9, color: ink });
      values.forEach((value, index) => {
        const text = supported(value);
        page.drawText(text, { x: columns[index] - font.widthOfTextAtSize(text, 9), y, font, size: 9, color: ink });
      });
      page.drawLine({ start: { x: margin, y: y - 6 }, end: { x: width - margin, y: y - 6 }, thickness: 0.5, color: separator });
      y -= 22;
    }
    stressRow("Szenario", ["Gewinn", "Abweichung", "LTC"], true);
    for (const scenario of stressScenarios(input)) {
      stressRow(scenario.label, [money(scenario.profit), money(scenario.delta), ratio(scenario.loanToCost)]);
    }
    paragraph("Die Szenarien verändern Baukosten bzw. Verkaufspreise je Einheit um 10 %. Die Kalkulation berechnet abhängige Positionen erneut.");
  }

  const pages = pdf.getPages();
  pages.forEach((sheet, index) => {
    sheet.drawLine({ start: { x: margin, y: 41 }, end: { x: width - margin, y: 41 }, thickness: 0.7, color: separator });
    sheet.drawText("eishold BT-Kalkulation", { x: margin, y: 28, font: regular, size: 8, color: muted });
    sheet.drawText(`${index + 1} / ${pages.length}`, { x: width - margin - 24, y: 28, font: regular, size: 8, color: muted });
  });
  return pdf.save();
}
