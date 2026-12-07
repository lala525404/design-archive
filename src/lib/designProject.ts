import type { DesignObject } from "./designEditor";

const kinds = ["text", "rect", "circle", "image", "flower", "star", "triangle", "hexagon", "heart", "chart"];
const hex = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const image = (value: unknown) => typeof value === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export const PROJECT_LIMIT = 64 * 1024 * 1024;
export type DesignProject = { width: number; height: number; background: string; backgroundOpacity?: number; backgroundImage?: string; objects: DesignObject[] };

export function readDesignProject(text: string): DesignProject {
  const { format, version, width, height, background, backgroundOpacity, backgroundImage, objects } = JSON.parse(text);
  const dimension = (value: unknown) => number(value) && Number.isInteger(value) && value >= 100 && value <= 4096;
  const invalid = () => { throw new Error("Invalid project"); };
  if (format !== "design-archive" || version !== 1 || !dimension(width) || !dimension(height) || !hex(background) || !Array.isArray(objects) || objects.length > 2000) invalid();
  const unit = (value: unknown) => number(value) && value >= 0 && value <= 1;
  if (backgroundOpacity !== undefined && !unit(backgroundOpacity)) invalid();
  if (backgroundImage !== undefined && backgroundImage !== null && !image(backgroundImage)) invalid();
  const ids = new Set<string>();
  for (const o of objects) {
    if (!o || typeof o.id !== "string" || ids.has(o.id) || !kinds.includes(o.kind) || !hex(o.color) ||
      ![o.x, o.y, o.width, o.height, o.rotation].every(v => number(v) && Math.abs(v) <= 1e7) ||
      o.width <= 0 || o.height <= 0 || typeof o.flipped !== "boolean") invalid();
    ids.add(o.id);
    if (o.textAlign !== undefined && !["none", "left", "center", "right"].includes(o.textAlign)) invalid();
    if (o.gradient !== undefined && (!o.gradient || typeof o.gradient !== "object" || typeof o.gradient.enabled !== "boolean" || !hex(o.gradient.endColor) || !number(o.gradient.angle) || Math.abs(o.gradient.angle) > 360 || (o.gradient.midStops !== undefined && (!Array.isArray(o.gradient.midStops) || o.gradient.midStops.length > 6 || o.gradient.midStops.some((stop: any) => !stop || !hex(stop.color) || !number(stop.offset) || stop.offset < 0 || stop.offset > 100))))) invalid();
    if (o.opacity !== undefined && !unit(o.opacity)) invalid();
    if (o.chartBackgroundOpacity !== undefined && !unit(o.chartBackgroundOpacity)) invalid();
    if (o.chartBackground !== undefined && !hex(o.chartBackground)) invalid();
    if (o.imageEffects !== undefined) {
      const e = o.imageEffects;
      if (!e || typeof e !== "object" || (e.softEdge !== undefined && (!number(e.softEdge) || e.softEdge < 0 || e.softEdge > 30)) ||
        [e.shadow, e.reflection, e.glow].some(v => v !== undefined && typeof v !== "boolean") || (e.glowColor !== undefined && !hex(e.glowColor))) invalid();
    }
    if (o.text !== undefined && typeof o.text !== "string") invalid();
    if (o.fontSize !== undefined && (!number(o.fontSize) || o.fontSize <= 0)) invalid();
    if (o.fontWeight !== undefined && !number(o.fontWeight)) invalid();
    if (o.letterSpacing !== undefined && (!number(o.letterSpacing) || Math.abs(o.letterSpacing) > 1e7)) invalid();
    if (o.lineHeight !== undefined && (!number(o.lineHeight) || o.lineHeight <= 0 || o.lineHeight > 10)) invalid();
    if (o.fontFamily !== undefined && !["Pretendard", "Noto Sans KR", "Noto Serif KR", "Nanum Gothic", "Nanum Myeongjo", "serif", "sans-serif"].includes(o.fontFamily)) invalid();
    if (o.locked !== undefined && typeof o.locked !== "boolean") invalid();
    if ((o.kind === "image" || o.imageData !== undefined) && !image(o.imageData)) invalid();
    if (o.originalImageData !== undefined && !image(o.originalImageData)) invalid();
    if (o.originalImageRatio !== undefined && (!number(o.originalImageRatio) || o.originalImageRatio <= 0)) invalid();
    if (o.cornerRadius !== undefined && !number(o.cornerRadius)) invalid();
    if (o.cornerRadii !== undefined && (!Array.isArray(o.cornerRadii) || o.cornerRadii.length !== 4 || !o.cornerRadii.every(number))) invalid();
    if (o.chartType !== undefined && !["horizontal", "vertical", "line"].includes(o.chartType)) invalid();
    if (o.chartData !== undefined && (!Array.isArray(o.chartData) || o.chartData.length > 8 ||
      o.chartData.some((row: any) => !row || typeof row.label !== "string" || !number(row.value) || (row.color !== undefined && !hex(row.color)) || (row.opacity !== undefined && !unit(row.opacity))))) invalid();
  }
  return { width, height, background, backgroundOpacity: backgroundOpacity ?? 1, backgroundImage: backgroundImage ?? undefined, objects };
}
