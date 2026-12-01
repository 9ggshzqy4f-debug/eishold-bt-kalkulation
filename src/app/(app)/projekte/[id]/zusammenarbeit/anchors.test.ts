import { describe, expect, it } from "vitest";
import { ProjectInput } from "@/lib/calc/schema";
import { musterprojektA } from "@/lib/calc/fixtures/musterprojekt-a";
import { commentFields } from "./anchors";

describe("Feldkommentare", () => {
  it("hält den Anker beim Umsortieren der Einheiten stabil", () => {
    const input = ProjectInput.parse(musterprojektA);
    const unit = input.units[0];
    const anchor = `units.${encodeURIComponent(unit.id)}.area`;
    const before = new Map(commentFields(input));
    const after = new Map(commentFields({ ...input, units: [...input.units].reverse() }));
    expect(before.get(anchor)).toContain("Einheit 1");
    expect(after.get(anchor)).toContain(`Einheit ${input.units.length}`);
    expect(after.has("acquisition.purchasePrice")).toBe(true);
  });
});
