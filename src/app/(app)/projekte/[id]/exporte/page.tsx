import Link from "next/link";
import { requireProjectAccess } from "@/lib/server/access";

const actionClass = "rounded-md bg-accent px-4 py-2 font-semibold text-on-accent";

export default async function ExportsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { id } = await params;
  const { project } = await requireProjectAccess(id);
  const { status } = await searchParams;
  const action = `/projekte/${project.id}/exporte/pdf`;

  return (
    <>
      <Link href={`/projekte/${project.id}`} className="text-sm text-accent underline underline-offset-4">Zur Kalkulation</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">PDF-Exporte</h1>
      <p className="mt-2 break-words text-muted">{project.name}</p>
      <p className="mt-4 text-sm text-muted">Die PDFs verwenden den zuletzt gespeicherten Projektstand.</p>
      {status === "wert" && <p role="alert" className="mt-4">Gib einen gültigen Netto-Verkaufserlös mit höchstens zwei Nachkommastellen ein.</p>}
      {status === "eingaben" && <p role="alert" className="mt-4">Die gespeicherte Kalkulation hat ein ungültiges Format.</p>}
      <div className="mt-8 grid max-w-4xl items-start gap-5 md:grid-cols-2">
        <form method="post" action={action} className="space-y-4 rounded-lg border border-line p-5">
          <h2 className="text-xl font-semibold">Investoren-Exposé</h2>
          <p className="text-sm text-muted">Projektkennzahlen, Investitionskosten und geplante Bestandswerte.</p>
          <button type="submit" name="kind" value="investoren" className={actionClass}>Exposé als PDF herunterladen</button>
        </form>
        <form method="post" action={action} className="space-y-4 rounded-lg border border-line p-5">
          <h2 className="text-xl font-semibold">Bankaufbereitung</h2>
          <p className="text-sm text-muted">Finanzierung, Eigenkapital und Sicherheiten, Vorverwertung und Stresstabelle.</p>
          <label className="block space-y-1 text-sm">
            <span>Vertraglich gesicherter Netto-Verkaufserlös (€), optional</span>
            <input name="contractedNet" type="number" min={0} step="0.01"
              className="w-full rounded-md border border-line bg-background px-3 py-2" />
          </label>
          <p className="text-sm text-muted">Der Betrag gehört nur zu diesem Export. Ohne Eingabe bleibt die Vorverwertungsquote offen.</p>
          <button type="submit" name="kind" value="bank" className={actionClass}>Bankaufbereitung als PDF herunterladen</button>
        </form>
      </div>
    </>
  );
}
