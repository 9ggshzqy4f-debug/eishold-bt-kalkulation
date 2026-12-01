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
      <h1 className="mt-4 break-words text-4xl font-semibold tracking-tight">{project.name}</h1>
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
