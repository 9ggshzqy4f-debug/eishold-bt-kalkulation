import { and, desc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { comments, projects, users } from "@/db/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { addNote, setNoteStatus } from "./actions";

const date = new Intl.DateTimeFormat("de-AT", { dateStyle: "medium", timeZone: "Europe/Vienna" });
const messages = {
  hinzugefuegt: "Notiz hinzugefügt.",
  aktualisiert: "Status aktualisiert.",
  text: "Gib einen Notiztext mit 1 bis 4.000 Zeichen ein.",
  ungueltig: "Der ausgewählte Eintrag oder Status ist ungültig.",
  zugriff: "Der Eintrag ist nicht verfügbar oder dein Zugriff ist abgelaufen.",
  lesezugriff: "Du kannst Notizen hinzufügen. Den Status können Bearbeitende ändern.",
};

export default async function NotesPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { id } = await params;
  const { project, projectRole } = await requireProjectAccess(id);
  const { db } = await import("@/db");
  const notes = await db.select({
    id: comments.id, body: comments.body, resolved: comments.resolved,
    createdAt: comments.createdAt, author: users.name,
  })
    .from(comments)
    .innerJoin(projects, eq(projects.id, comments.projectId))
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(and(
      eq(projects.id, project.id), eq(projects.organizationId, project.organizationId),
      isNull(comments.anchor), isNull(comments.parentId),
    ))
    .orderBy(desc(comments.createdAt), desc(comments.id));

  const { status } = await searchParams;
  const message = typeof status === "string" && Object.hasOwn(messages, status)
    ? messages[status as keyof typeof messages]
    : undefined;
  const create = addNote.bind(null, project.id);
  const update = setNoteStatus.bind(null, project.id);

  return (
    <>
      <Link href={`/projekte/${project.id}`} className="text-sm text-accent underline underline-offset-4">Zur Kalkulation</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">Offene Punkte und Notizen</h1>
      <p className="mt-2 break-words text-muted">{project.name}</p>
      <form action={create} className="mt-8 max-w-3xl space-y-3">
        <label htmlFor="project-note" className="block text-sm font-medium">Neue Notiz</label>
        <textarea id="project-note" name="body" required maxLength={4000} rows={3}
          className="w-full rounded-md border border-line bg-background px-3 py-2" />
        <button type="submit" className="rounded-md bg-accent px-4 py-2 font-semibold text-on-accent">Notiz hinzufügen</button>
      </form>
      {message && <p role="status" className="mt-4 text-sm font-medium">{message}</p>}
      <div className="mt-8 max-w-3xl space-y-8">
        {[false, true].map((resolved) => {
          const items = notes.filter((note) => note.resolved === resolved);
          return (
            <section key={String(resolved)}>
              <h2 className="text-xl font-semibold">{resolved ? "Erledigt" : "Offen"}</h2>
              {items.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{resolved ? "Keine erledigten Punkte." : "Keine offenen Punkte."}</p>
              ) : (
                <ul className="mt-3 divide-y divide-line border-y border-line">
                  {items.map((note) => (
                    <li key={note.id} className="space-y-3 py-4">
                      <p className="whitespace-pre-wrap break-words">{note.body}</p>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-muted">
                          {note.author && <>{note.author} · </>}
                          <time dateTime={note.createdAt.toISOString()}>{date.format(note.createdAt)}</time>
                        </p>
                        {projectRole !== "commenter" && (
                          <form action={update}>
                            <input type="hidden" name="id" value={note.id} />
                            <input type="hidden" name="resolved" value={String(!resolved)} />
                            <button type="submit" className="rounded-md border border-line px-3 py-2 text-sm">
                              {resolved ? "Wieder öffnen" : "Als erledigt markieren"}
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
