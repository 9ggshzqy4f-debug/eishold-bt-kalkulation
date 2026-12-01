"use client";

import { useState } from "react";
import { calculateQuick, quickToDetail, QuickInput } from "@/lib/calc/quick";
import type { ProjectInput } from "@/lib/calc/schema";

const fields = {
  purchasePrice: "Kaufpreis (€)",
  loanAmount: "Darlehen (€)",
  purchaseBrokerRate: "Makler Ankauf (%)",
  landRegistryRate: "Grundbuch (%)",
  transferTaxRate: "Grunderwerbsteuer (%)",
  notaryFlat: "Notar (€)",
  mortgageFactor: "Pfandbestellungsfaktor",
  mortgageRegistrationRate: "Pfandeintragung (%)",
  loanFeeRate: "Darlehensgebühr (%)",
  interestFactor: "Zinsfaktor für die Gesamtlaufzeit (%)",
  projectMonths: "Projektdauer (Monate)",
  softCostRate: "Baunebenkosten (%)",
  constructionVatRate: "Bau-USt (%)",
  marketingFlat: "Vermarktung (€)",
  saleBrokerRate: "Makler Verkauf (%)",
} satisfies Record<Exclude<keyof QuickInput, "address" | "units">, string>;

const unitFields = {
  area: "Fläche (m²) / Menge",
  constructionCostPerSqm: "Baukosten netto (€ je m² / Einheit)",
  salePricePerSqm: "Verkaufserlös (€ je m² / Einheit)",
  rentPerSqmMonth: "Monatsmiete (€ je m² / Einheit)",
} satisfies Record<"area" | "constructionCostPerSqm" | "salePricePerSqm" | "rentPerSqmMonth", string>;

const styles = "w-full rounded-md border border-line bg-background px-3 py-2";
const button = "rounded-md border border-line px-3 py-2 disabled:opacity-50";
const currency = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" });

type Unit = QuickInput["units"][number];

function emptyUnit(id: string): ReturnType<typeof QuickInput.parse>["units"][number] {
  return { id, name: "", kind: "wohnen", area: 0, constructionCostPerSqm: 0, salePricePerSqm: 0, rentPerSqmMonth: 0, includeInSoftCosts: true };
}

export function QuickCheck({ address, apply }: { address: string; apply: (input: ProjectInput) => void }) {
  const [draft, setDraft] = useState<Omit<ReturnType<typeof QuickInput.parse>, "address">>({
    purchasePrice: 0, loanAmount: 0, purchaseBrokerRate: 0.036,
    landRegistryRate: 0.011, transferTaxRate: 0.035, notaryFlat: 0,
    mortgageFactor: 1.3, mortgageRegistrationRate: 0.012, loanFeeRate: 0, interestFactor: 0,
    projectMonths: 12, softCostRate: 0.12, constructionVatRate: 0.2,
    marketingFlat: 0, saleBrokerRate: 0.018, units: [emptyUnit("quick-1")],
  });
  const [message, setMessage] = useState("");
  const validated = QuickInput.safeParse({ ...draft, address });
  const result = validated.success ? calculateQuick(validated.data) : null;
  const convertible = validated.success && draft.interestFactor / (draft.projectMonths / 12) <= 1;

  function updateUnit(index: number, patch: Partial<Unit>) {
    setDraft((current) => ({ ...current, units: current.units.map((unit, row) => row === index ? { ...unit, ...patch } : unit) }));
  }

  return (
    <details className="mt-8 rounded-lg border border-line p-5">
      <summary className="cursor-pointer text-lg font-semibold">Schnellcheck · Vorlage B</summary>
      <div className="mt-4 space-y-5">
        <p className="text-sm text-muted">Erfasse Beträge inklusive USt. Für Baukosten gibst du Nettowerte ein, da die Bau-USt separat berechnet wird. Die Vorlage rechnet mit einem unecht befreiten Verkauf.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(fields) as (keyof typeof fields)[]).map((key) => {
            const label = fields[key];
            const factor = label.endsWith("(%)") ? 100 : 1;
            return (
              <label key={key} className="space-y-1 text-sm">
                <span>{label}</span>
                <input className={styles} type="number" step={key === "projectMonths" ? 1 : "any"}
                  min={key === "projectMonths" || key === "mortgageFactor" ? 1 : 0}
                  max={factor === 100 && key !== "interestFactor" ? 100 : undefined}
                  value={Number.isFinite(draft[key]) ? Number((draft[key] * factor).toPrecision(15)) : ""}
                  onChange={(event) => {
                    const value = event.target.valueAsNumber / factor;
                    setDraft((current) => ({ ...current, [key]: value }));
                  }} />
              </label>
            );
          })}
        </div>
        <div className="space-y-3">
          {draft.units.map((unit, index) => (
            <fieldset key={unit.id} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-2 lg:grid-cols-3">
              <legend className="px-1 text-sm font-medium">Einheit {index + 1}</legend>
              <label className="space-y-1 text-sm">
                <span>Bezeichnung</span>
                <input className={styles} value={unit.name} onChange={(event) => updateUnit(index, { name: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">
                <span>Typ</span>
                <select className={styles} value={unit.kind} onChange={(event) => updateUnit(index, { kind: event.target.value as Unit["kind"] })}>
                  <option value="wohnen">Wohnen</option>
                  <option value="gewerbe">Gewerbe</option>
                  <option value="stellplatz">Stellplatz</option>
                  <option value="pauschal">Pauschal</option>
                </select>
              </label>
              {(Object.keys(unitFields) as (keyof typeof unitFields)[]).map((key) => (
                <label key={key} className="space-y-1 text-sm">
                  <span>{unitFields[key]}</span>
                  <input className={styles} type="number" min={0} step="any"
                    value={Number.isFinite(unit[key]) ? unit[key] : ""}
                    onChange={(event) => updateUnit(index, { [key]: event.target.valueAsNumber })} />
                </label>
              ))}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={unit.includeInSoftCosts}
                  onChange={(event) => updateUnit(index, { includeInSoftCosts: event.target.checked })} />
                In Baunebenkostenbasis einbeziehen
              </label>
              <button type="button" className={`${button} justify-self-start`} disabled={draft.units.length === 1}
                onClick={() => setDraft((current) => ({ ...current, units: current.units.filter((_, row) => row !== index) }))}>
                Einheit entfernen
              </button>
            </fieldset>
          ))}
          <button type="button" className={button} onClick={() => {
            const unit = emptyUnit(crypto.randomUUID());
            setDraft((current) => ({ ...current, units: [...current.units, unit] }));
          }}>Einheit hinzufügen</button>
        </div>
        {result ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Projektkosten", result.totalCost],
              ["Verkaufserlös", result.revenue],
              ["Gewinn", result.profit],
              ["Gewinn pro Monat", result.profitPerMonth],
            ].map(([label, amount]) => (
              <div key={label} className="rounded-md border border-line p-3">
                <dt className="text-muted">{label}</dt>
                <dd className="font-semibold tabular-nums">{currency.format(Number(amount))}</dd>
              </div>
            ))}
          </dl>
        ) : <p role="status" className="text-sm text-muted">Prüfe die Beträge, Prozentsätze und Projektdauer.</p>}
        <p className="text-sm text-muted">Die Übernahme ersetzt die Eingaben im Detailentwurf. Der gespeicherte Projektstand ändert sich erst mit „Kalkulation speichern“.</p>
        {validated.success && !convertible && <p className="text-sm text-muted">Für die Übernahme darf der umgerechnete Jahreszins höchstens 100 % betragen.</p>}
        <button type="button" className={button} disabled={!convertible} onClick={() => {
          if (!validated.success) return;
          apply(quickToDetail(validated.data));
          setMessage("In den Detailentwurf übernommen.");
        }}>In Detailkalkulation übernehmen</button>
        {message && <p role="status" className="text-sm">{message}</p>}
      </div>
    </details>
  );
}
