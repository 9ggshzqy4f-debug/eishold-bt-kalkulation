"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProjectAccess } from "@/lib/server/access";

const noteBody = z.string().trim().min(1).max(4000);
const statusChange = z.object({ id: z.uuid(), resolved: z.enum(["true", "false"]) });

function projectPermission(orgId: string, userId: string, write: boolean) {
  const inviteRole = write ? sql`AND pm.role IN ('owner', 'editor')` : sql``;
  return sql`(
    (p.organization_id = ${orgId} AND EXISTS (
      SELECT 1 FROM memberships m WHERE m.organization_id = p.organization_id AND m.user_id = ${userId}
    )) OR EXISTS (
      SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ${userId}
        ${inviteRole}
    )
  )`;
}

export async function addNote(projectId: string, form: FormData) {
  const { project, userId, org } = await requireProjectAccess(projectId);
  const path = `/projekte/${project.id}/notizen`;
  const body = noteBody.safeParse(form.get("body"));
  if (!body.success) redirect(`${path}?status=text`);

  const { db } = await import("@/db");
  const saved = await db.execute(sql`
    INSERT INTO comments (project_id, body, author_id)
    SELECT p.id, ${body.data}, ${userId} FROM projects p
    WHERE p.id = ${project.id} AND p.organization_id = ${project.organizationId}
      AND ${projectPermission(org.id, userId, false)}
    RETURNING id
  `);
  if (!saved.rows.length) redirect(`${path}?status=zugriff`);
  revalidatePath(path);
  redirect(`${path}?status=hinzugefuegt`);
}

export async function setNoteStatus(projectId: string, form: FormData) {
  const { project, projectRole, userId, org } = await requireProjectAccess(projectId);
  const path = `/projekte/${project.id}/notizen`;
  if (projectRole === "commenter") redirect(`${path}?status=lesezugriff`);

  const change = statusChange.safeParse({ id: form.get("id"), resolved: form.get("resolved") });
  if (!change.success) redirect(`${path}?status=ungueltig`);

  const { db } = await import("@/db");
  const saved = await db.execute(sql`
    UPDATE comments c SET resolved = ${change.data.resolved === "true"}
    FROM projects p
    WHERE c.id = ${change.data.id} AND c.project_id = p.id
      AND c.anchor IS NULL AND c.parent_id IS NULL
      AND p.id = ${project.id} AND p.organization_id = ${project.organizationId}
      AND ${projectPermission(org.id, userId, true)}
    RETURNING c.id
  `);
  if (!saved.rows.length) redirect(`${path}?status=zugriff`);
  revalidatePath(path);
  redirect(`${path}?status=aktualisiert`);
}
