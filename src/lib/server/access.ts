import { cache } from "react";
import "server-only";
import { and, eq, exists, or } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";
import { memberships, organizations, projectMembers, projects } from "@/db/schema";
import { getInstallationLicense } from "@/lib/license";

/** 1. Installation braucht gültige Lizenz, 2. Benutzer eingeloggt, 3. Organisation hat bezahlt. */
export const requirePaidUser = cache(async () => {
  await connection();
  const host = (await headers()).get("host") ?? undefined;
  const license = getInstallationLicense(host);
  if (!license.ok) redirect(`/lizenz?grund=${license.reason}`);

  const { auth } = await import("@/auth");
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/api/auth/signin");

  const { db } = await import("@/db");
  const [membership] = await db
    .select({ org: organizations, role: memberships.role })
    .from(memberships)
    .innerJoin(organizations, eq(organizations.id, memberships.organizationId))
    .where(eq(memberships.userId, userId))
    .limit(1);

  // Lizenz "internal" (EIE Holding) braucht kein Abo – erste Anmeldung legt die Organisation an.
  if (!membership) {
    if (license.payload.plan !== "internal") redirect("/lizenz?grund=kein-abo");
    const [org] = await db
      .insert(organizations)
      .values({ name: "eishold", subscriptionStatus: "active" })
      .returning();
    await db.insert(memberships).values({ organizationId: org.id, userId, role: "owner" });
    return { userId, org, role: "owner" as const, user: session.user };
  }

  const paid =
    license.payload.plan === "internal" ||
    membership.org.subscriptionStatus === "active" ||
    membership.org.subscriptionStatus === "trialing";
  if (!paid) redirect("/lizenz?grund=kein-abo");

  return { userId, org: membership.org, role: membership.role, user: session.user };
});

/** Projektzugriff: Mitglied der Organisation oder eingeladen. Liefert die effektive Rolle. */
export const requireProjectAccess = async (projectId: string) => {
  const ctx = await requirePaidUser();
  if (!z.uuid().safeParse(projectId).success) redirect("/projekte");
  const { db } = await import("@/db");
  const invitation = and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, ctx.userId));
  const [project] = await db.select().from(projects).where(and(
    eq(projects.id, projectId),
    or(eq(projects.organizationId, ctx.org.id), exists(db.select({ id: projectMembers.id }).from(projectMembers).where(invitation))),
  )).limit(1);
  if (!project) redirect("/projekte");

  if (project.organizationId === ctx.org.id) return { ...ctx, project, projectRole: "owner" as const };

  const [invite] = await db
    .select()
    .from(projectMembers)
    .where(invitation)
    .limit(1);
  if (!invite) redirect("/projekte");
  return { ...ctx, project, projectRole: invite.role };
};
