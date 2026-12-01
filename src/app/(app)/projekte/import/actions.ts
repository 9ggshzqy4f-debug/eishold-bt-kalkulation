"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { projects } from "@/db/schema";
import { importedDates } from "@/lib/calc/import/dates";
import { ProjectInput } from "@/lib/calc/schema";
import { requirePaidUser } from "@/lib/server/access";

const projectImport = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  input: ProjectInput,
  dates: importedDates,
});

export async function saveWorkbookProject(value: unknown) {
  const { org, userId, guest, license } = await requirePaidUser();
  if (guest) return { error: "Für den Import brauchst du einen eigenen Arbeitsbereich." };
  const parsed = projectImport.safeParse(value);
  if (!parsed.success) return { error: "Prüfe den Projektnamen und die Importvorschau." };
  const { id, name, input, dates } = parsed.data;
  if (input.units.length > 3 || input.vatMode === "excel-legacy") return { error: "Ungültige Excel-Projektdaten." };

  const { db } = await import("@/db");
  const saved = await db.execute(sql`
    WITH imported AS (
      INSERT INTO projects (id, organization_id, name, address, input, created_by)
      SELECT ${id}::uuid, o.id, ${name}, ${input.address || null}, ${JSON.stringify(input)}::jsonb, ${userId}
      FROM organizations o
      WHERE o.id = ${org.id} AND (${license.plan === "internal"} OR o.subscription_status IN ('active', 'trialing'))
        AND EXISTS (SELECT 1 FROM memberships m WHERE m.organization_id = o.id AND m.user_id = ${userId})
      ON CONFLICT (id) DO NOTHING
      RETURNING id, organization_id
    ), schedule AS (
      INSERT INTO project_milestones (organization_id, project_id, kind, planned_date)
      SELECT imported.organization_id, imported.id, entry.key::milestone_kind, entry.value::date
      FROM imported CROSS JOIN jsonb_each_text(${JSON.stringify(dates)}::jsonb) AS entry
    )
    SELECT id FROM imported
  `);
  if (!saved.rows.length) {
    const [existing] = await db.select({ id: projects.id }).from(projects).where(and(
      eq(projects.id, id), eq(projects.organizationId, org.id), eq(projects.createdBy, userId),
    ));
    if (!existing) return { error: "Das Projekt konnte nicht angelegt werden. Prüfe deinen Zugriff." };
  }
  revalidatePath("/projekte");
  redirect(`/projekte/${id}`);
}
