"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ProjectInput } from "@/lib/calc/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { changedFields } from "./audit";

const submission = z.object({
  revision: z.iso.datetime(),
  input: ProjectInput,
});

export async function saveProject(id: string, value: unknown) {
  const { project, projectRole, userId, org } = await requireProjectAccess(id);
  if (projectRole === "commenter") return { error: "Du hast nur Lesezugriff." };

  const parsed = submission.safeParse(value);
  if (!parsed.success) return { error: "Prüfe die Eingaben und versuche es erneut." };

  const { revision, input } = parsed.data;
  if (revision !== project.updatedAt.toISOString()) {
    return { error: "Das Projekt wurde inzwischen geändert. Lade die Seite neu." };
  }

  const changes = changedFields(ProjectInput.parse(project.input), input);
  if (!changes.length) return { revision };

  const { db } = await import("@/db");
  const result = await db.execute<{ revision: string }>(sql`
    WITH updated AS (
      UPDATE projects
      SET input = ${JSON.stringify(input)}::jsonb,
          address = ${input.address || null},
          updated_at = GREATEST(clock_timestamp(), updated_at + interval '1 millisecond')
      WHERE id = ${project.id} AND organization_id = ${project.organizationId}
        AND input = ${JSON.stringify(project.input)}::jsonb
        AND updated_at >= ${revision}::timestamptz
        AND updated_at < ${revision}::timestamptz + interval '1 millisecond'
        AND (
          (organization_id = ${org.id} AND EXISTS (
            SELECT 1 FROM memberships m
            WHERE m.organization_id = projects.organization_id AND m.user_id = ${userId}
          ))
          OR EXISTS (
            SELECT 1 FROM project_members pm
            WHERE pm.project_id = projects.id AND pm.user_id = ${userId}
              AND pm.role IN ('owner', 'editor')
          )
        )
      RETURNING id, updated_at
    ), logged AS (
      INSERT INTO audit_log (project_id, user_id, path, old_value, new_value)
      SELECT updated.id, ${userId}, entry.path, entry.old_value, entry.new_value
      FROM updated CROSS JOIN jsonb_to_recordset(${JSON.stringify(changes)}::jsonb)
        AS entry(path text, old_value jsonb, new_value jsonb)
    )
    SELECT updated_at AS revision FROM updated
  `);

  const row = result.rows[0];
  if (!row) return { error: "Das Projekt wurde inzwischen geändert oder der Zugriff ist abgelaufen." };
  revalidatePath("/projekte");
  revalidatePath(`/projekte/${id}`);
  return { revision: new Date(row.revision).toISOString() };
}
