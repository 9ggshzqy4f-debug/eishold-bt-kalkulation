import Link from "next/link";
import { ProjectInput } from "@/lib/calc/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { ProjectEditor } from "./editor";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project, projectRole } = await requireProjectAccess(id);
  const input = ProjectInput.safeParse(project.input);

  return (
    <>
      <Link href="/projekte" className="text-sm text-accent underline underline-offset-4">Alle Projekte</Link>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="break-words text-4xl font-semibold tracking-tight">{project.name}</h1>
        <nav aria-label="Projektansichten" className="flex flex-wrap gap-4 text-sm text-accent underline-offset-4">
          <Link href={`/projekte/${project.id}/zeitplan`} className="underline">Zeitplan</Link>
          <Link href={`/projekte/${project.id}/notizen`} className="underline">Offene Punkte und Notizen</Link>
          <Link href={`/projekte/${project.id}/zusammenarbeit`} className="underline">Zusammenarbeit</Link>
          <Link href={`/projekte/${project.id}/exporte`} className="underline">PDF-Exporte</Link>
        </nav>
      </div>
      {input.success ? (
        <ProjectEditor
          key={project.id}
          id={project.id}
          initialInput={input.data}
          initialRevision={project.updatedAt.toISOString()}
          readOnly={projectRole === "commenter"}
        />
      ) : (
        <p role="alert" className="mt-6">Die gespeicherte Kalkulation hat ein ungültiges Format.</p>
      )}
    </>
  );
}
