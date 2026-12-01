import type { ProjectInput } from "@/lib/calc/schema";
import { equityFields, generalFields, groups, unitFields } from "../fields";

export function commentFields(input: ProjectInput) {
  return [
    ...Object.entries(generalFields).map(([key, field]) => [key, field.label] as const),
    ...Object.entries(groups).flatMap(([group, definition]) => Object.entries(definition.fields)
      .map(([key, field]) => [`${group}.${key}`, `${definition.title} · ${field.label}`] as const)),
    ...input.units.flatMap((unit, index) => Object.entries(unitFields)
      .map(([key, field]) => [`units.${encodeURIComponent(unit.id)}.${key}`, `Einheit ${index + 1} · ${field.label}`] as const)),
    ...input.equitySources.flatMap((source, index) => Object.entries(equityFields)
      .map(([key, field]) => [`equitySources.${encodeURIComponent(source.id)}.${key}`, `EK-Quelle ${index + 1} · ${field.label}`] as const)),
  ];
}
