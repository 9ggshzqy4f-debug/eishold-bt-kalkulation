import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, exists, or } from "drizzle-orm";
import { organizations, projectMembers, projects } from "@/db/schema";
import { paidOrganization, requirePaidUser } from "@/lib/server/access";
import { createProject } from "./actions";

export const metadata: Metadata = { title: "Projekte" };

const date = new Intl.DateTimeFormat("de-AT", { dateStyle: "medium", timeZone: "Europe/Vienna" });

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ fehler?: string }>;
}) {
  const { org, guest, userId, license } = await requirePaidUser();
  const { db } = await import("@/db");
  const { fehler } = await searchParams;
  const rows = await db
    .select({ id: projects.id, name: projects.name, address: projects.address, updatedAt: projects.updatedAt, archived: projects.archived })
    .from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(paidOrganization(license.plan), or(
      guest ? undefined : eq(projects.organizationId, org.id),
      exists(db.select({ id: projectMembers.id }).from(projectMembers)
        .where(and(eq(projectMembers.projectId, projects.id), eq(projectMembers.userId, userId)))),
    )))
    .orderBy(desc(projects.updatedAt), desc(projects.id));

  return (
    <>
      <p className="text-sm font-semibold text-accent">{guest ? "Eingeladene Projekte" : org.name}</p>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-4xl font-semibold tracking-tight">Projekte</h1>
        {!guest && <Link href="/projekte/import" className="text-sm text-accent underline underline-offset-4">Excel importieren</Link>}
      </div>
      {!guest && <form action={createProject} className="mt-10 flex max-w-2xl flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label htmlFor="name" className="mb-2 block text-sm font-medium">Projektname</label>
          <input id="name" name="name" required maxLength={120}
            aria-invalid={fehler === "name" || undefined}
            aria-describedby={fehler === "name" ? "projektname-fehler" : undefined}
            className="w-full rounded-md border border-line bg-background px-3 py-2.5" />
        </div>
        <button className="rounded-md bg-accent px-4 py-2.5 font-semibold text-on-accent">Neues Projekt</button>
        {fehler === "name" && <p id="projektname-fehler" role="alert" className="w-full text-sm">Gib einen Projektnamen mit 1 bis 120 Zeichen ein.</p>}
      </form>}
      {rows.length === 0 ? (
        <p className="mt-10 border-t border-line pt-5 text-muted">Für diese Organisation sind noch keine Projekte angelegt.</p>
      ) : (
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {rows.map((project) => (
            <li key={project.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4">
              <div className="min-w-0 break-words">
                <p className="font-medium"><Link href={`/projekte/${project.id}`} className="text-accent underline underline-offset-4">{project.name}</Link>{project.archived && <span className="ml-2 text-sm text-muted">Archiviert</span>}</p>
                {project.address && <p className="text-sm text-muted">{project.address}</p>}
              </div>
              <time className="text-sm text-muted" dateTime={project.updatedAt.toISOString()}>{date.format(project.updatedAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
