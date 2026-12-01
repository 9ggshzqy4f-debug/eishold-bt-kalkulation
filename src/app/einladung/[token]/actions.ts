"use server";

import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { organizations, projectMembers, projects } from "@/db/schema";
import { paidOrganization, requireLicensedUser } from "@/lib/server/access";
import { hashInviteToken, inviteToken, verifiedEmail } from "@/lib/server/invite";

export async function acceptInvite(token: string) {
  const { userId, license } = await requireLicensedUser(inviteToken.safeParse(token).success ? `/einladung/${token}` : "/projekte");
  if (!inviteToken.safeParse(token).success) redirect("/einladung/ungueltig");

  const { db } = await import("@/db");
  const valid = and(eq(projectMembers.inviteToken, hashInviteToken(token)),
    gt(projectMembers.inviteExpiresAt, sql`now()`), isNull(projectMembers.userId),
    eq(projectMembers.role, "commenter"));
  const [invite] = await db.select({ id: projectMembers.id, email: projectMembers.invitedEmail, projectId: projects.id })
    .from(projectMembers).innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(valid, paidOrganization(license.plan))).limit(1);

  if (!invite?.email) redirect(`/einladung/${token}?status=ungueltig`);
  if (!await verifiedEmail(userId, invite.email)) redirect(`/einladung/${token}?status=adresse`);

  const [accepted] = await db.update(projectMembers)
    .set({ userId, inviteToken: null, inviteExpiresAt: null })
    .from(projects).innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(valid, eq(projectMembers.id, invite.id), eq(projectMembers.projectId, projects.id),
      eq(projectMembers.invitedEmail, invite.email), paidOrganization(license.plan)))
    .returning({ projectId: projectMembers.projectId });
  if (!accepted) redirect(`/einladung/${token}?status=ungueltig`);
  redirect(`/projekte/${accepted.projectId}/zusammenarbeit`);
}
