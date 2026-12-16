/** A person's display name, or the fallback when it's missing or blank. */
export function displayName(name: string | null | undefined, fallback: string) {
  const trimmed = name?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : fallback;
}
