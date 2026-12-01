type Change = { path: string; old_value: unknown; new_value: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function changedFields(before: unknown, after: unknown, path = ""): Change[] {
  if (Object.is(before, after)) return [];
  if (isRecord(before) || isRecord(after)) {
    const oldFields = isRecord(before) ? before : {};
    const newFields = isRecord(after) ? after : {};
    const keys = new Set([...Object.keys(oldFields), ...Object.keys(newFields)]);
    return [...keys].flatMap((key) => {
      const field = path ? `${path}.${key}` : key;
      return changedFields(oldFields[key], newFields[key], field);
    });
  }
  return [{ path, old_value: before ?? null, new_value: after ?? null }];
}
