import { z } from "zod";

export const milestoneRefs = {
  acquisition: { cell: "B36", label: "A36", pattern: /ankauf/ },
  permit: { cell: "E36", label: "D36", pattern: /baubewill/ },
  salesStart: { cell: "B37", label: "A37", pattern: /beginn verkauf|verkaufsstart/ },
  sold75: { cell: "E37", label: "D37", pattern: /75\s*%/ },
  constructionStart: { cell: "E38", label: "D38", pattern: /baubeginn/ },
  completion: { cell: "J36", label: "G36", pattern: /fertigstellung/ },
  handover: { cell: "J37", label: "G37", pattern: /übergabe/ },
} as const;

export const importedDates = z.partialRecord(z.enum(Object.keys(milestoneRefs) as (keyof typeof milestoneRefs)[]), z.iso.date().refine((value) => !value.startsWith("0000-")));
