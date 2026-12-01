import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { milestoneKind, projectMilestones } from "@/db/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { saveMilestone } from "./actions";
import { milestoneLabels } from "./milestones";

const messages = {
  gespeichert: "Meilenstein gespeichert.",
  datum: "Gib ein gültiges Datum ein oder lass das Feld leer.",
  konflikt: "Der Termin wurde zwischenzeitlich geändert oder dein Schreibzugriff ist abgelaufen. Prüfe den aktuellen Stand.",
  lesezugriff: "Du hast nur Lesezugriff.",
};

const formatDate = new Intl.DateTimeFormat("de-AT", { dateStyle: "long", timeZone: "UTC" });

export default async function TimelinePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { id } = await params;
  const { project, projectRole } = await requireProjectAccess(id);
  const { db } = await import("@/db");
  const dates = await db.select({ kind: projectMilestones.kind, date: projectMilestones.plannedDate })
    .from(projectMilestones)
    .where(and(eq(projectMilestones.projectId, project.id), eq(projectMilestones.organizationId, project.organizationId)));
  const byKind = new Map(dates.map((item) => [item.kind, item.date]));
  const readOnly = projectRole === "commenter";
  const { status } = await searchParams;
  const message = typeof status === "string" && Object.hasOwn(messages, status)
    ? messages[status as keyof typeof messages]
    : undefined;
  const save = saveMilestone.bind(null, project.id);

  return (
    <>
      <Link href={`/projekte/${project.id}`} className="text-sm text-accent underline underline-offset-4">Zur Kalkulation</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Zeitplan</h1>
      <p className="mt-2 break-words text-muted">{project.name}</p>
      {readOnly ? <p className="mt-6 text-sm text-muted">Lesezugriff</p> : (
        <p className="mt-6 text-sm text-muted">Speichere jeden Meilenstein einzeln. Ein leeres Datumsfeld entfernt den Termin.</p>
      )}
      {message && <p role="status" className="mt-4 text-sm font-medium">{message}</p>}
      <ol className="mt-6 max-w-3xl divide-y divide-line border-y border-line">
        {milestoneKind.enumValues.map((kind) => {
          const label = milestoneLabels[kind];
          const date = byKind.get(kind);
          return (
            <li key={kind} className="py-4">
              {readOnly ? (
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{label}</span>
                  {date ? <time dateTime={date}>{formatDate.format(new Date(`${date}T00:00:00Z`))}</time>
                    : <span className="text-muted">Kein Termin</span>}
                </div>
              ) : (
                <form action={save} key={`${kind}:${date ?? ""}`}
                  className="grid items-center gap-2 sm:grid-cols-[1fr_auto_auto]">
                  <label htmlFor={`milestone-${kind}`} className="font-medium">{label}</label>
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="previous" value={date ?? ""} />
                  <input id={`milestone-${kind}`} name="date" type="date" defaultValue={date ?? ""}
                    className="rounded-md border border-line bg-background px-3 py-2" />
                  <button type="submit" className="justify-self-start rounded-md border border-line px-3 py-2 text-sm"
                    aria-label={`Termin für ${label} speichern`}>Speichern</button>
                </form>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
