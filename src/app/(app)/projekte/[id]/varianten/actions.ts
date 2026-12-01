"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { calculate, DETAIL_ENGINE_VERSION } from "@/lib/calc/calc";
import { ProjectInput } from "@/lib/calc/schema";
import { requireProjectAccess } from "@/lib/server/access";

const variant = z.object({
  label: z.string().trim().min(1).max(100),
  input: ProjectInput,
});

export async function createVariant(id: string, value: unknown) {
  const { project, projectRole, userId, org } = await requireProjectAccess(id);
  if (projectRole === "commenter") return { error: "Du hast nur Lesezugriff." };

  const parsed = variant.safeParse(value);
  if (!parsed.success) return { error: "Gib einen Variantennamen ein und prüfe die Kalkulation." };

  const { label, input } = parsed.data;
  const result = calculate(input);
  const { db } = await import("@/db");

  // Der Projektstand bleibt unabhängig vom eingefrorenen Entwurf.
  // Bei gleichzeitiger Nummernvergabe liest der nächste Versuch einen neuen Stand.
  for (let attempt = 0; attempt < 4; attempt++) {
    const saved = await db.execute<{ number: number }>(sql`
      INSERT INTO project_versions (project_id, number, label, input, result, engine_version, created_by)
      SELECT p.id,
        COALESCE((SELECT max(v.number) FROM project_versions v WHERE v.project_id = p.id), 0) + 1,
        ${label}, ${JSON.stringify(input)}::jsonb, ${JSON.stringify(result)}::jsonb,
        ${DETAIL_ENGINE_VERSION}, ${userId}
      FROM projects p
      WHERE p.id = ${project.id} AND p.organization_id = ${project.organizationId} AND (
        (p.organization_id = ${org.id} AND EXISTS (
          SELECT 1 FROM memberships m WHERE m.organization_id = p.organization_id AND m.user_id = ${userId}
        )) OR EXISTS (
          SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ${userId}
            AND pm.role IN ('owner', 'editor')
        )
      )
      ON CONFLICT (project_id, number) DO NOTHING
      RETURNING number
    `);

    if (saved.rows[0]) {
      revalidatePath(`/projekte/${id}/varianten`);
      return { number: saved.rows[0].number };
    }
  }

  return { error: "Die Variante konnte nicht gespeichert werden. Prüfe deinen Zugriff oder versuche es erneut." };
}
