import { cache } from "react";
import "server-only";
import { and, eq, exists, inArray, or, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { memberships, organizations, projectMembers, projects } from "@/db/schema";
import { getInstallationLicense } from "@/lib/license";

export const requireLicensedUser = cache(async (callbackUrl = "/projekte") => {
  await connection();
  const host = (await headers()).get("host") ?? undefined;
  const license = getInstallationLicense(host);
  if (!license.ok) redirect(`/lizenz?grund=${license.reason}`);

  const { auth } = await import("@/auth");
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect(`/api/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return { userId, license: license.payload, user: session.user };
});

export function paidOrganization(plan: string) {
  return plan === "internal" ? sql`true` : inArray(organizations.subscriptionStatus, ["active", "trialing"]);
}

export const requirePaidUser = cache(async () => {
  const identity = await requireLicensedUser();
  const { userId, license } = identity;
  const { db } = await import("@/db");
  const [membership] = await db
    .select({ org: organizations, role: memberships.role })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(eq(memberships.userId, userId))
    .limit(1);

  if (membership && (license.plan === "internal" ||
      membership.org.subscriptionStatus === "active" || membership.org.subscriptionStatus === "trialing")) {
    return { ...identity, org: membership.org, role: membership.role, guest: false as const };
  }

  const [invited] = await db.select({ org: organizations }).from(projectMembers)
    .innerJoin(projects, eq(projects.id, projectMembers.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(eq(projectMembers.userId, userId), paidOrganization(license.plan))).limit(1);
  if (invited) return { ...identity, org: invited.org, role: "guest" as const, guest: true as const };

  if (license.plan !== "internal") redirect("/lizenz?grund=kein-abo");
  const [org] = await db.insert(organizations).values({ name: "eishold", subscriptionStatus: "active" }).returning();
  await db.insert(memberships).values({ organizationId: org.id, userId, role: "owner" });
  return { ...identity, org, role: "owner" as const, guest: false as const };
});

/** Projektzugriff: Mitglied der Organisation oder eingeladen. Liefert die effektive Rolle. */
export const requireProjectAccess = async (projectId: string) => {
  const ctx = await requirePaidUser();
  if (!z.uuid().safeParse(projectId).success) redirect("/projekte");
  const { db } = await import("@/db");
  const invitation = and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, ctx.userId));
  const [row] = await db.select({ project: projects }).from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.organizationId)).where(and(
    eq(projects.id, projectId),
    paidOrganization(ctx.license.plan),
    or(ctx.guest ? undefined : eq(projects.organizationId, ctx.org.id), exists(db.select({ id: projectMembers.id }).from(projectMembers).where(invitation))),
  )).limit(1);
  if (!row) redirect("/projekte");
  const { project } = row;

  if (!ctx.guest && project.organizationId === ctx.org.id) return { ...ctx, project, projectRole: "owner" as const };

  const [invite] = await db
    .select()
    .from(projectMembers)
    .where(invitation)
    .limit(1);
  if (!invite) redirect("/projekte");
  return { ...ctx, project, projectRole: invite.role };
};
