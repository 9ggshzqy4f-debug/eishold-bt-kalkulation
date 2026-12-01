import { z } from "zod";
import { milestoneKind } from "@/db/schema";

const dateOrEmpty = z.union([z.literal(""), z.iso.date().refine((value) => !value.startsWith("0000-"))]);

export const milestoneForm = z.object({
  kind: z.enum(milestoneKind.enumValues),
  date: dateOrEmpty,
  previous: dateOrEmpty,
});

export const milestoneLabels = {
  acquisition: "Ankauf",
  permit: "Baubewilligung",
  salesStart: "Verkaufsstart",
  sold75: "75 % verkauft",
  constructionStart: "Baubeginn",
  completion: "Fertigstellung",
  handover: "Übergabe",
} satisfies Record<(typeof milestoneKind.enumValues)[number], string>;
