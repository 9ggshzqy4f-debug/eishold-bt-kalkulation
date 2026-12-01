import { and, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { z } from "zod";
import { projectVersions } from "@/db/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { VatMode } from "@/lib/calc/schema";
import { vatLabels } from "../fields";
import { compareVariants } from "./comparison";

const currency = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" });
const signedCurrency = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR", signDisplay: "exceptZero" });
const vatInput = z.object({ vatMode: VatMode.optional() });
const versionNumber = z.coerce.number().int().min(1).max(2147483647);
const selectClass = "w-full rounded-md border border-line bg-background px-3 py-2";

function selection(value: string | string[] | undefined, choices: { number: number }[]) {
  if (typeof value !== "string") return undefined;
  const number = versionNumber.safeParse(value);
  return number.success ? choices.find((choice) => choice.number === number.data)?.number : undefined;
}

function taxLabel(input: unknown) {
  const value = vatInput.safeParse(input);
  return value.data?.vatMode ? vatLabels[value.data.vatMode] : "USt-Modus unbekannt";
}

export default async function VariantsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ basis?: string | string[]; vergleich?: string | string[] }>;
}) {
  const { id } = await params;
  const { project } = await requireProjectAccess(id);
  const { db } = await import("@/db");
  const choices = await db.select({ number: projectVersions.number, label: projectVersions.label })
    .from(projectVersions).where(eq(projectVersions.projectId, project.id)).orderBy(desc(projectVersions.number));

  const query = await searchParams;
  const first = selection(query.basis, choices) ?? choices[1]?.number ?? choices[0]?.number;
  const second = selection(query.vergleich, choices) ?? choices[0]?.number;
  const selected = first && second && first !== second
    ? await db.select({ number: projectVersions.number, label: projectVersions.label, result: projectVersions.result, input: projectVersions.input })
      .from(projectVersions).where(and(eq(projectVersions.projectId, project.id), inArray(projectVersions.number, [first, second])))
    : [];
  const left = selected.find((version) => version.number === first);
  const right = selected.find((version) => version.number === second);
  const rows = left && right ? compareVariants(left.result, right.result) : null;

  return (
    <>
      <Link href={`/projekte/${project.id}`} className="text-sm text-accent underline underline-offset-4">Zur Kalkulation</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Variantenvergleich</h1>
      <p className="mt-2 break-words text-muted">{project.name}</p>
      {choices.length < 2 ? (
        <p className="mt-8 text-muted">
          {choices.length === 0 ? "Es gibt noch keine gespeicherten Varianten." : `Gespeichert: ${choices[0].label}.`}
          {" "}Sobald zwei Varianten gespeichert sind, kannst du sie hier vergleichen.
        </p>
      ) : (
        <>
          <form method="get" className="mt-8 grid max-w-3xl items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            {([["basis", "Basisvariante", first], ["vergleich", "Vergleichsvariante", second]] as const).map(([key, label, value]) => (
              <label key={key} className="space-y-1 text-sm">
                <span>{label}</span>
                <select name={key} defaultValue={value} className={selectClass}>
                  {choices.map((choice) => <option key={choice.number} value={choice.number}>#{choice.number} · {choice.label}</option>)}
                </select>
              </label>
            ))}
            <button type="submit" className="rounded-md bg-accent px-4 py-2 font-semibold text-on-accent">Vergleichen</button>
          </form>
          {left && right && rows ? (
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[36rem] border-collapse text-sm">
                <caption className="mb-3 text-left text-muted">Differenz = Vergleichsvariante minus Basisvariante</caption>
                <thead className="border-y border-line">
                  <tr>
                    <th scope="col" className="p-3 text-left">Kennzahl</th>
                    {[left, right].map((version) => (
                      <th scope="col" key={version.number} className="p-3 text-right">
                        #{version.number} · {version.label}
                        <span className="block font-normal text-muted">{taxLabel(version.input)}</span>
                      </th>
                    ))}
                    <th scope="col" className="p-3 text-right">Differenz</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label} className="border-b border-line">
                      <th scope="row" className="p-3 text-left font-medium">{row.label}</th>
                      <td className="p-3 text-right tabular-nums">{currency.format(row.baseline)}</td>
                      <td className="p-3 text-right tabular-nums">{currency.format(row.comparison)}</td>
                      <td className="p-3 text-right font-semibold tabular-nums">{signedCurrency.format(row.difference)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p role="status" className="mt-8 text-muted">
            {first === second ? "Wähle zwei verschiedene Varianten." : "Die gespeicherten Ergebnisse können nicht verglichen werden."}
          </p>}
        </>
      )}
    </>
  );
}
