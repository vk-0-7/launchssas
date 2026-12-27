/**
 * Next's data cache stores JSON, which turns Dates into strings and Maps into
 * {}. These keep both intact.
 */
const DATE = "$date";
const MAP = "$map";

export function pack(value: unknown): string {
  return JSON.stringify(
    { value },
    function (this: unknown, key, item: unknown) {
      // JSON.stringify has already called Date.toJSON on `item`: read the original.
      const original = (this as Record<string, unknown>)[key];
      if (original instanceof Date) return { [DATE]: original.getTime() };
      if (original instanceof Map) return { [MAP]: [...original.entries()] };
      return item;
    },
  );
}

export function unpack(text: string): unknown {
  const parsed = JSON.parse(text, (_key, item: unknown) => {
    if (!item || typeof item !== "object") return item;
    const keys = Object.keys(item);
    if (keys.length !== 1) return item;
    const record = item as Record<string, unknown>;
    if (keys[0] === DATE && typeof record[DATE] === "number")
      return new Date(record[DATE]);
    if (keys[0] === MAP && Array.isArray(record[MAP]))
      return new Map(record[MAP] as [unknown, unknown][]);
    return item;
  }) as { value?: unknown };
  return parsed.value;
}
