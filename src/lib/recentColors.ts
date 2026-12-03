export const RECENT_COLOR_LIMIT = 12;
export const RECENT_COLOR_STORAGE_KEY = "design-archive-recent-colors-v1";
export const normalizeColor = (value: unknown): string | null =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null;

export function rememberColor(history: string[], value: string): string[] {
  const color = normalizeColor(value);
  if (!color) return history;
  return [color, ...history.map(normalizeColor).filter((item): item is string => item !== null && item !== color)]
    .filter((item, index, items) => items.indexOf(item) === index).slice(0, RECENT_COLOR_LIMIT);
}

export function parseRecentColors(value: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeColor).filter((color): color is string => color !== null)
      .filter((color, index, colors) => colors.indexOf(color) === index).slice(0, RECENT_COLOR_LIMIT);
  } catch { return []; }
}
