"use client";

import { useState, type FormEvent } from "react";
import type { ImportReport, WorkbookImport } from "@/lib/calc/import/workbook";
import { saveWorkbookProject } from "./actions";

const fieldClass = "w-full rounded-md border border-line bg-background px-3 py-2";
const buttonClass = "rounded-md bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-50";
const currency = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" });

export function ImportForm() {
  const [book, setBook] = useState<WorkbookImport | null>(null);
  const [sheet, setSheet] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"option" | "exempt">("option");
  const [months, setMonths] = useState(12);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [draftId, setDraftId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  async function load(file: File | undefined) {
    setBook(null);
    setReport(null);
    setMessage("");
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMessage("Wähle eine Excel-Datei bis 2 MB.");
      return;
    }
    setBusy(true);
    try {
      const { openWorkbook } = await import("@/lib/calc/import/workbook");
      const parsed = openWorkbook(await file.arrayBuffer(), file.name);
      setBook(parsed);
      setSheet(parsed.sheets[0].name);
      setName(file.name.replace(/\.xlsx?$/i, "").slice(0, 120));
      setDraftId(crypto.randomUUID());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Die Arbeitsmappe konnte nicht gelesen werden.");
    } finally {
      setBusy(false);
    }
  }

  const layout = book?.sheets.find((entry) => entry.name === sheet)?.layout;
  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReport(null);
    setMessage("");
    try {
      const result = book?.analyze(sheet, { vatMode: mode, quickMonths: months });
      if (result) setReport(result);
    } catch (error) {
      if (error instanceof Error && "issues" in error && Array.isArray(error.issues)) {
        const paths = error.issues.map((issue) => Array.isArray(issue.path) ? issue.path.join(".") : "").filter(Boolean);
        setMessage(`Die Werte entsprechen nicht dem Kalkulationsmodell${paths.length ? ": " + paths.join(", ") : "."}`);
      } else {
        setMessage(error instanceof Error ? error.message : "Die Vorlage konnte nicht ausgewertet werden.");
      }
    }
  }

  async function save() {
    if (!report || saving) return;
    if (!name.trim()) {
      setMessage("Gib einen Projektnamen ein.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const result = await saveWorkbookProject({ id: draftId, name, input: report.input, dates: report.dates });
      if (result?.error) setMessage(result.error);
    } catch {
      setMessage("Das Projekt konnte nicht gespeichert werden. Versuche es erneut.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 max-w-3xl space-y-6">
      <form onSubmit={preview} className="space-y-4 rounded-lg border border-line p-5">
        <label className="block space-y-1 text-sm">
          <span>Excel-Datei (.xls oder .xlsx, bis 2 MB)</span>
          <input type="file" accept=".xls,.xlsx" disabled={busy || saving}
            onChange={(event) => void load(event.target.files?.[0])} className={fieldClass} />
        </label>
        {busy && <p role="status">Arbeitsmappe wird gelesen …</p>}
        {book && <>
          <label className="block space-y-1 text-sm">
            <span>Projektname</span>
            <input required value={name} maxLength={120} disabled={saving}
              onChange={(event) => setName(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1 text-sm">
            <span>Tabellenblatt</span>
            <select value={sheet} disabled={saving} onChange={(event) => { setSheet(event.target.value); setReport(null); }} className={fieldClass}>
              {book.sheets.map((entry) => <option key={entry.name} value={entry.name}>{entry.name} · Vorlage {entry.layout}</option>)}
            </select>
          </label>
          {layout === "A" ? (
            <label className="block space-y-1 text-sm">
              <span>USt-Modus für die Detailkalkulation</span>
              <select value={mode} disabled={saving} onChange={(event) => {
                setMode(event.target.value === "exempt" ? "exempt" : "option"); setReport(null);
              }} className={fieldClass}>
                <option value="option">Verkauf mit USt-Option</option><option value="exempt">Unecht befreiter Verkauf</option>
              </select>
            </label>
          ) : (
            <label className="block space-y-1 text-sm">
              <span>Projektdauer für den Schnellcheck (Monate)</span>
              <input required type="number" min={1} step={1} value={Number.isFinite(months) ? months : ""} disabled={saving}
                onChange={(event) => { setMonths(event.target.valueAsNumber); setReport(null); }} className={fieldClass} />
            </label>
          )}
          <button type="submit" className={buttonClass} disabled={saving}>Import prüfen</button>
        </>}
      </form>
      {message && <p role="alert">{message}</p>}
      {report && (
        <section className="space-y-4 rounded-lg border border-line p-5">
          <h2 className="text-xl font-semibold">Import-Bericht · Vorlage {report.layout}</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            {([["Projektkosten brutto", report.totalCost], ["Gewinn", report.profit], ["Gewinn pro Monat", report.profitPerMonth]] as const).map(([label, amount]) => (
              <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold">{currency.format(amount)}</dd></div>
            ))}
          </dl>
          {Object.keys(report.dates).length > 0 && <p className="text-sm">{Object.keys(report.dates).length} Termin(e) für den Projektzeitplan erkannt.</p>}
          <ul className="list-disc space-y-1 pl-5 text-sm">{report.notices.map((notice, index) => <li key={index}>{notice}</li>)}</ul>
          <button type="button" onClick={() => void save()} disabled={saving} className={buttonClass}>
            {saving ? "Speichert …" : "Als neues Projekt speichern"}
          </button>
        </section>
      )}
    </div>
  );
}
