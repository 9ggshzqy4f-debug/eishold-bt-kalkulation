import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import Link from "next/link";
import { comments, projects, users } from "@/db/schema";
import { ProjectInput } from "@/lib/calc/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { commentsRealtimeEnabled } from "@/lib/server/ably";
import { addFieldComment } from "./actions";
import { commentFields } from "./anchors";
import { InviteForm, LiveComments } from "./client";

const date = new Intl.DateTimeFormat("de-AT", { dateStyle: "medium", timeZone: "Europe/Vienna" });

export default async function CollaborationPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { id } = await params;
  const { project, projectRole } = await requireProjectAccess(id);
  const { db } = await import("@/db");
  const rows = await db.select({
    id: comments.id, anchor: comments.anchor, body: comments.body, date: comments.createdAt, author: users.name,
  }).from(comments).innerJoin(projects, eq(projects.id, comments.projectId))
    .innerJoin(users, eq(users.id, comments.authorId)).where(and(
      eq(projects.id, project.id), eq(projects.organizationId, project.organizationId),
      isNotNull(comments.anchor), isNull(comments.parentId),
    )).orderBy(desc(comments.createdAt), desc(comments.id));
  const parsed = ProjectInput.safeParse(project.input);
  const fields = parsed.success ? commentFields(parsed.data) : [];
  const labels = new Map<string, string>(fields);
  const { status } = await searchParams;

  return (
    <div className="max-w-3xl space-y-6">
      <Link href={`/projekte/${project.id}`} className="text-sm text-accent underline underline-offset-4">Zur Kalkulation</Link>
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">Zusammenarbeit</h1>
        <p className="mt-2 text-muted">{project.name}</p>
      </div>
      {projectRole !== "commenter" && <InviteForm id={project.id} />}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Feldkommentare</h2>
        {commentsRealtimeEnabled() ? <LiveComments id={project.id} /> : <p className="text-sm text-muted">Live-Aktualisierung ist nicht eingerichtet.</p>}
        {fields.length > 0 && (
          <form action={addFieldComment.bind(null, project.id)} className="space-y-3">
            <label className="block space-y-1 text-sm"><span>Feld der gespeicherten Kalkulation</span>
              <select name="anchor" required className="w-full rounded-md border border-line bg-background px-3 py-2">
                <option value="">Feld wählen</option>
                {fields.map(([anchor, label]) => <option key={anchor} value={anchor}>{label}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm"><span>Kommentar</span>
              <textarea name="body" required maxLength={4000} rows={3} className="w-full rounded-md border border-line bg-background px-3 py-2" />
            </label>
            <button className="rounded-md bg-accent px-4 py-2 font-semibold text-on-accent">Kommentar hinzufügen</button>
          </form>
        )}
        {status === "ungueltig" && <p role="alert">Wähle ein verfügbares Feld und gib einen Kommentar mit 1 bis 4.000 Zeichen ein.</p>}
        {status === "zugriff" && <p role="alert">Der Kommentar konnte nicht gespeichert werden. Prüfe deinen Projektzugriff.</p>}
        {!rows.length ? <p className="text-sm text-muted">Noch keine Feldkommentare vorhanden.</p> : (
          <ul className="divide-y divide-line border-y border-line">
            {rows.map((row) => (
              <li key={row.id} className="space-y-2 py-4">
                <p className="font-medium">{labels.get(row.anchor ?? "") ?? "Nicht mehr vorhandenes Feld"}</p>
                <p className="whitespace-pre-wrap break-words">{row.body}</p>
                <p className="text-sm text-muted">{row.author && `${row.author} · `}<time dateTime={row.date.toISOString()}>{date.format(row.date)}</time></p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
