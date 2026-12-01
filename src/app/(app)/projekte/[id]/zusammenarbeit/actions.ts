"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ProjectInput } from "@/lib/calc/schema";
import { requireProjectAccess } from "@/lib/server/access";
import { createInviteToken, hashInviteToken } from "@/lib/server/invite";
import { commentStream, notifyFieldComment } from "@/lib/server/ably";
import { commentFields } from "./anchors";

type InvitationState = { link?: string; error?: string };

export async function inviteCommenter(projectId: string, _state: InvitationState, form: FormData): Promise<InvitationState> {
  const { project, projectRole, userId, license } = await requireProjectAccess(projectId);
  if (projectRole === "commenter") return { error: "Du darfst keine Personen einladen." };
  const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(form.get("email"));
  if (!email.success) return { error: "Gib eine gültige E-Mail-Adresse ein." };

  const token = createInviteToken();
  const { db } = await import("@/db");
  const saved = await db.execute(sql`
    INSERT INTO project_members (project_id, invited_email, invite_token, invite_expires_at, role)
    SELECT p.id, ${email.data}, ${hashInviteToken(token)}, now() + interval '7 days', 'commenter'
    FROM projects p JOIN organizations o ON o.id = p.organization_id
    WHERE p.id = ${project.id} AND p.organization_id = ${project.organizationId}
      AND (${license.plan === "internal"} OR o.subscription_status IN ('active', 'trialing'))
      AND (
        EXISTS (SELECT 1 FROM memberships m WHERE m.organization_id = p.organization_id AND m.user_id = ${userId})
        OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ${userId}
          AND pm.role IN ('owner', 'editor'))
      )
    RETURNING id
  `);
  if (!saved.rows.length) return { error: "Die Einladung konnte nicht erstellt werden. Prüfe deinen Projektzugriff." };
  return { link: `/einladung/${token}` };
}

export async function addFieldComment(projectId: string, form: FormData) {
  const { project, userId, license } = await requireProjectAccess(projectId);
  const path = `/projekte/${project.id}/zusammenarbeit`;
  const parsed = z.object({ anchor: z.string().min(1).max(512), body: z.string().trim().min(1).max(4000) })
    .safeParse({ anchor: form.get("anchor"), body: form.get("body") });
  const input = ProjectInput.safeParse(project.input);
  if (!parsed.success || !input.success || !commentFields(input.data).some(([anchor]) => anchor === parsed.data.anchor)) {
    redirect(`${path}?status=ungueltig`);
  }

  const { db } = await import("@/db");
  const saved = await db.execute(sql`
    INSERT INTO comments (project_id, author_id, anchor, body)
    SELECT p.id, ${userId}, ${parsed.data.anchor}, ${parsed.data.body}
    FROM projects p JOIN organizations o ON o.id = p.organization_id
    WHERE p.id = ${project.id} AND p.organization_id = ${project.organizationId}
      AND (${license.plan === "internal"} OR o.subscription_status IN ('active', 'trialing'))
      AND (
        EXISTS (SELECT 1 FROM memberships m WHERE m.organization_id = p.organization_id AND m.user_id = ${userId})
        OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ${userId})
      )
    RETURNING id
  `);
  if (!saved.rows.length) redirect(`${path}?status=zugriff`);
  revalidatePath(path);
  await notifyFieldComment(project.id);
  redirect(path);
}

export async function openCommentStream(projectId: string) {
  const { project } = await requireProjectAccess(projectId);
  try {
    return await commentStream(project.id);
  } catch {
    return null;
  }
}
