"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { calculate } from "@/lib/calc/calc";
import { ProjectInput, type ProjectInput as Input } from "@/lib/calc/schema";
import { saveProject } from "./actions";
import { createVariant } from "./varianten/actions";
import { QuickCheck } from "./quick-check";
import { equityFields, generalFields, groups, newUnit, unitFields, vatLabels, type Field } from "./fields";

const currency = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" });
const fieldStyle = "w-full rounded-md border border-line bg-background px-3 py-2";
const actionStyle = "rounded-md border border-line px-3 py-2 text-sm disabled:opacity-50";

type Value = string | number | boolean | null | undefined;

function FieldInput({ field, value, change, invalid }: {
  field: Field; value: Value; change: (value: Value) => void; invalid?: boolean;
}) {
  if (field.kind === "boolean") {
    return <input type="checkbox" aria-label={field.label} checked={value === true}
      onChange={(event) => change(event.target.checked)} />;
  }
  if (field.options) {
    return (
      <select aria-label={field.label} aria-invalid={invalid} value={String(value ?? "")}
        onChange={(event) => change(event.target.value)} className={fieldStyle}>
        {Object.entries(field.options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    );
  }
  if (!field.kind || field.kind === "text") {
    return <input aria-label={field.label} aria-invalid={invalid} value={String(value ?? "")}
      onChange={(event) => change(event.target.value)} className={fieldStyle} />;
  }
  const factor = field.kind === "percent" ? 100 : 1;
  const display = typeof value === "number" && Number.isFinite(value) ? Number((value * factor).toPrecision(15)) : "";
  return (
    <input aria-label={field.label} aria-invalid={invalid} type="number" step="any" min={0}
      max={field.kind === "percent" ? 100 : undefined} value={display}
      placeholder={field.kind === "nullable" ? "Automatisch" : undefined}
      onChange={(event) => {
        const numeric = event.target.valueAsNumber;
        change(Number.isNaN(numeric) && field.kind === "nullable" ? null : numeric / factor);
      }} className={fieldStyle} />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-line pt-5">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function ProjectEditor({ id, initialInput, initialRevision, readOnly }: {
  id: string; initialInput: Input; initialRevision: string; readOnly: boolean;
}) {
  const [draft, setDraft] = useState(initialInput);
  const [revision, setRevision] = useState(initialRevision);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [variantName, setVariantName] = useState("");
  const [savingVariant, setSavingVariant] = useState(false);
  const validated = ProjectInput.safeParse(draft);
  const invalidPaths = new Set(validated.success ? [] : validated.error.issues.map((issue) => issue.path.join(".")));
  const calculation = validated.success ? calculate(validated.data) : null;
  const alternateMode = draft.vatMode === "option" ? "exempt" : "option";
  const alternate = validated.success ? calculate({ ...validated.data, vatMode: alternateMode }) : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || savingVariant || readOnly || !validated.success) return;
    setPending(true);
    setMessage("");
    try {
      const result = await saveProject(id, { revision, input: validated.data });
      if (result.revision) {
        setRevision(result.revision);
        setMessage("Kalkulation gespeichert.");
      } else {
        setMessage(result.error ?? "Die Kalkulation konnte nicht gespeichert werden.");
      }
    } catch {
      setMessage("Die Kalkulation konnte nicht gespeichert werden. Versuche es erneut.");
    } finally {
      setPending(false);
    }
  }

  async function saveVariant() {
    if (pending || savingVariant || readOnly || !validated.success || !variantName.trim()) return;
    setSavingVariant(true);
    setMessage("");
    try {
      const result = await createVariant(id, { label: variantName, input: validated.data });
      if (result.number) {
        setVariantName("");
        setMessage(`Variante #${result.number} gespeichert.`);
      } else {
        setMessage(result.error ?? "Die Variante konnte nicht gespeichert werden.");
      }
    } catch {
      setMessage("Die Variante konnte nicht gespeichert werden. Versuche es erneut.");
    } finally {
      setSavingVariant(false);
    }
  }

  return (
    <>
    {!readOnly && <QuickCheck address={draft.address} apply={(input) => { setDraft(input); setMessage(""); }} />}
    <form onSubmit={submit} className="mt-8 grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <fieldset disabled={readOnly || pending || savingVariant} className="min-w-0 space-y-8">
        <legend className="sr-only">Kalkulationseingaben</legend>
        <Section title="Projektdaten">
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(generalFields).map(([key, field]) => (
              <label key={key} className="space-y-1 text-sm">
                <span>{field.label}</span>
                <FieldInput field={field} value={draft[key as keyof typeof generalFields]} invalid={invalidPaths.has(key)}
                  change={(value) => setDraft((current) => ({ ...current, [key]: value }))} />
              </label>
            ))}
          </div>
        </Section>
        {Object.entries(groups).map(([group, definition]) => {
          const key = group as keyof typeof groups;
          const values: Record<string, Value> = draft[key];
          return (
            <Section key={key} title={definition.title}>
              <div className="grid gap-4 sm:grid-cols-2">
                {Object.entries(definition.fields).map(([fieldKey, field]) => (
                  <label key={fieldKey} className="space-y-1 text-sm">
                    <span>{field.label}</span>
                    <FieldInput field={field} value={values[fieldKey]} invalid={invalidPaths.has(`${key}.${fieldKey}`)}
                      change={(value) => setDraft((current) => ({ ...current, [key]: { ...current[key], [fieldKey]: value } }))} />
                  </label>
                ))}
              </div>
            </Section>
          );
        })}
        <Section title="Flächen und Einheiten">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>{Object.entries(unitFields).map(([key, field]) => <th key={key} scope="col" className="min-w-32 p-2">{field.label}</th>)}
                  {!readOnly && <th scope="col" className="p-2">Aktion</th>}</tr>
              </thead>
              <tbody>
                {draft.units.map((unit, index) => (
                  <tr key={unit.id} className="border-t border-line">
                    {Object.entries(unitFields).map(([key, field]) => (
                      <td key={key} className="p-2">
                        <FieldInput field={{ ...field, label: `Einheit ${index + 1}, ${field.label}` }}
                          value={unit[key as keyof typeof unitFields]} invalid={invalidPaths.has(`units.${index}.${key}`)}
                          change={(value) => setDraft((current) => ({
                            ...current,
                            units: current.units.map((item, row) => row === index ? { ...item, [key]: value } : item),
                          }))} />
                      </td>
                    ))}
                    {!readOnly && <td className="p-2"><button type="button" className={actionStyle} disabled={draft.units.length === 1}
                      onClick={() => setDraft((current) => ({ ...current, units: current.units.filter((_, row) => row !== index) }))}>
                      Entfernen
                    </button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && <button type="button" className={actionStyle}
            onClick={() => { const unit = newUnit(); setDraft((current) => ({ ...current, units: [...current.units, unit] })); }}>
            Einheit hinzufügen
          </button>}
        </Section>
        <Section title="Eigenkapital und Sicherheiten">
          {draft.equitySources.length === 0 && <p className="text-sm text-muted">Keine Eigenkapitalquellen erfasst.</p>}
          {draft.equitySources.map((source, index) => (
            <div key={source.id} className="grid gap-3 rounded-md border border-line p-4 sm:grid-cols-2">
              {Object.entries(equityFields).map(([key, field]) => (
                <label key={key} className="space-y-1 text-sm">
                  <span>{field.label}</span>
                  <FieldInput field={field} value={source[key as keyof typeof equityFields]}
                    invalid={invalidPaths.has(`equitySources.${index}.${key}`)}
                    change={(value) => setDraft((current) => ({
                      ...current,
                      equitySources: current.equitySources.map((item, row) => row === index
                        ? { ...item, [key]: key === "bankRecognized" ? (value === "" ? undefined : value === "true") : value }
                        : item),
                    }))} />
                </label>
              ))}
              {!readOnly && <button type="button" className={`${actionStyle} justify-self-start`}
                onClick={() => setDraft((current) => ({ ...current, equitySources: current.equitySources.filter((_, row) => row !== index) }))}>
                Quelle entfernen
              </button>}
            </div>
          ))}
          {!readOnly && <button type="button" className={actionStyle} onClick={() => {
            const source = { id: crypto.randomUUID(), kind: "cash" as const, label: "", amount: 0 };
            setDraft((current) => ({ ...current, equitySources: [...current.equitySources, source] }));
          }}>Eigenkapitalquelle hinzufügen</button>}
        </Section>
      </fieldset>
      <aside className="space-y-4 rounded-lg border border-line p-5 xl:sticky xl:top-6">
        <h2 className="text-xl font-semibold">Kalkulation</h2>
        {calculation && alternate ? (
          <dl className="space-y-3 text-sm">
            <Result label="Investitionskosten brutto" value={calculation.totalCost.gross} />
            <Result label="Verkaufserlös" value={draft.vatMode === "excel-legacy" ? calculation.revenue.gross : calculation.revenue.net} />
            <Result label={`Projektgewinn · ${vatLabels[draft.vatMode]}`} value={calculation.profit} />
            <Result label={`Vergleich · ${vatLabels[alternateMode]}`} value={alternate.profit} />
            <Result label="Eigenkapitalbedarf" value={calculation.financing.equityRequired} />
            <Result label="Jahresmiete" value={calculation.hold.annualRent} />
            <Result label="Ertragswert" value={calculation.hold.capitalizedValue} />
          </dl>
        ) : <p className="text-sm text-muted">Korrigiere die als ungültig markierten Eingaben.</p>}
        {readOnly ? <p className="text-sm text-muted">Lesezugriff</p> : (
          <button type="submit" disabled={pending || savingVariant || !validated.success}
            className="rounded-md bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-50">
            {pending ? "Speichert …" : "Kalkulation speichern"}
          </button>
        )}
        {message && <p role="status" className="text-sm">{message}</p>}
        <section className="space-y-3 border-t border-line pt-4">
          <h3 className="font-semibold">Varianten</h3>
          {!readOnly && (
            <>
              <label className="block space-y-1 text-sm">
                <span>Variantenname</span>
                <input className={fieldStyle} value={variantName} maxLength={100}
                  onChange={(event) => setVariantName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    void saveVariant();
                  }} />
              </label>
              <p className="text-sm text-muted">Speichert den aktuellen Entwurf als Variante. Der Projektstand bleibt erhalten.</p>
              <button type="button" onClick={saveVariant} className={actionStyle}
                disabled={pending || savingVariant || !variantName.trim() || !validated.success}>
                {savingVariant ? "Speichert …" : "Als Variante speichern"}
              </button>
            </>
          )}
          <Link href={`/projekte/${id}/varianten`} className="block text-sm text-accent underline underline-offset-4">
            Varianten vergleichen
          </Link>
        </section>
      </aside>
    </form>
    </>
  );
}

function Result({ label, value }: { label: string; value: number }) {
  return <div><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{currency.format(value)}</dd></div>;
}
