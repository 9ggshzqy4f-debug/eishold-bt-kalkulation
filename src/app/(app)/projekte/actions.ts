"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { projects } from "@/db/schema";
import { ProjectInput } from "@/lib/calc/schema";
import { requirePaidUser } from "@/lib/server/access";

const projectName = z.string().trim().min(1).max(120);

export async function createProject(formData: FormData) {
  const { org, userId, guest } = await requirePaidUser();
  if (guest) redirect("/projekte");
  const name = projectName.safeParse(formData.get("name"));
  if (!name.success) redirect("/projekte?fehler=name");

  const input = ProjectInput.parse({
    address: "",
    acquisition: { purchasePrice: 0, notaryFlat: 0 },
    financing: { loanAmount: 0 },
    construction: {},
    sale: { marketingFlat: 0 },
    hold: {},
    units: [{
      id: crypto.randomUUID(),
      name: "",
      kind: "wohnen",
      area: 0,
      constructionCostPerSqm: 0,
      salePricePerSqm: 0,
    }],
  });

  const { db } = await import("@/db");
  await db.insert(projects).values({ organizationId: org.id, createdBy: userId, name: name.data, input });
  revalidatePath("/projekte");
  redirect("/projekte");
}
