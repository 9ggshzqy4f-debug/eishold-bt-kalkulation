"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProjectAccess } from "@/lib/server/access";
import { milestoneForm } from "./milestones";

export async function saveMilestone(id: string, form: FormData) {
  const { project, projectRole, userId, org } = await requireProjectAccess(id);
  const path = `/projekte/${project.id}/zeitplan`;
  if (projectRole === "commenter") redirect(`${path}?status=lesezugriff`);

  const parsed = milestoneForm.safeParse({
    kind: form.get("kind"), date: form.get("date"), previous: form.get("previous"),
  });
  if (!parsed.success) redirect(`${path}?status=datum`);

  const { kind, date, previous } = parsed.data;
  const { db } = await import("@/db");
  const saved = await db.execute(sql`
    INSERT INTO project_milestones (organization_id, project_id, kind, planned_date)
    SELECT p.organization_id, p.id, ${kind}::milestone_kind, ${date || null}::date
    FROM projects p
    WHERE p.id = ${project.id} AND p.organization_id = ${project.organizationId} AND (
      (p.organization_id = ${org.id} AND EXISTS (
        SELECT 1 FROM memberships m WHERE m.organization_id = p.organization_id AND m.user_id = ${userId}
      )) OR EXISTS (
        SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ${userId}
          AND pm.role IN ('owner', 'editor')
      )
    )
    ON CONFLICT (organization_id, project_id, kind) DO UPDATE SET planned_date = excluded.planned_date
    WHERE project_milestones.planned_date IS NOT DISTINCT FROM ${previous || null}::date
    RETURNING kind
  `);

  if (!saved.rows.length) redirect(`${path}?status=konflikt`);
  revalidatePath(path);
  redirect(`${path}?status=gespeichert`);
}
