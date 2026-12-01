import { z } from "zod";
import { ProjectInput } from "@/lib/calc/schema";
import { renderProjectPdf } from "@/lib/exports/project-pdf";
import { requireProjectAccess } from "@/lib/server/access";

const download = z.object({
  kind: z.enum(["investoren", "bank"]),
  contractedNet: z.union([
    z.literal("").transform(() => null),
    z.string().regex(/^\d{1,15}(?:[.,]\d{1,2})?$/).transform((value) => Number(value.replace(",", "."))),
  ]),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await requireProjectAccess(id);
  const form = await request.formData().catch(() => null);
  const options = download.safeParse({
    kind: form?.get("kind"),
    contractedNet: form?.get("contractedNet") ?? "",
  });
  const input = ProjectInput.safeParse(project.input);
  if (!options.success || !input.success) {
    return Response.redirect(new URL(`/projekte/${project.id}/exporte?status=${input.success ? "wert" : "eingaben"}`, request.url), 303);
  }

  const bytes = await renderProjectPdf({
    name: project.name, updatedAt: project.updatedAt, input: input.data, ...options.data,
  });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="eishold-${options.data.kind}-${project.id}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
