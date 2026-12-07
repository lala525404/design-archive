import { FontFamily, fontStack } from "./fonts";
export type DesignObject = {
  id: string;
  kind: "text" | "rect" | "circle" | "image" | "flower" | "star" | "triangle" | "hexagon" | "heart" | "chart";
  x: number; y: number; width: number; height: number;
  rotation: number; flipped: boolean; color: string;
  textAlign?: "none" | "left" | "center" | "right"; gradient?: { enabled: boolean; endColor: string; angle: number; midStops?: {color: string; offset: number}[] };
  opacity?: number; chartBackground?: string; chartBackgroundOpacity?: number;
  imageEffects?: { softEdge?: number; shadow?: boolean; reflection?: boolean; glow?: boolean; glowColor?: string };
  text?: string; fontSize?: number; fontWeight?: number; letterSpacing?: number; lineHeight?: number; imageData?: string;
  chartType?: "horizontal" | "vertical" | "line"; chartData?: {label: string; value: number; color?: string; opacity?: number}[];
  locked?: boolean; fontFamily?: FontFamily | "serif" | "sans-serif";
  cornerRadius?: number; cornerRadii?: [number, number, number, number]; originalImageData?: string; originalImageRatio?: number;
};

export function rectanglePath(object: Pick<DesignObject, "width" | "height" | "cornerRadius" | "cornerRadii">): string {
  const w = object.width, h = object.height, limit = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = (object.cornerRadii || Array(4).fill(object.cornerRadius || 0)).map(radius => Math.max(0, Math.min(radius || 0, limit)));
  const l = -w / 2, r = w / 2, t = -h / 2, b = h / 2;
  return `M ${l + tl} ${t} H ${r - tr} Q ${r} ${t} ${r} ${t + tr} V ${b - br} Q ${r} ${b} ${r - br} ${b} H ${l + bl} Q ${l} ${b} ${l} ${b - bl} V ${t + tl} Q ${l} ${t} ${l + tl} ${t} Z`;
}
export const defaultShapeSize = (width: number, height: number) => Math.min(width * 0.22, height * 0.3);

export type ShapeKind = "flower" | "star" | "triangle" | "hexagon" | "heart";
export function shapePath(kind: ShapeKind, width: number, height: number): string {
  if (kind === "heart") return `M 0 ${height * .44} C ${-width * .55} ${height * .08}, ${-width * .58} ${-height * .44}, ${-width * .25} ${-height * .44} C ${-width * .10} ${-height * .44}, 0 ${-height * .30}, 0 ${-height * .22} C 0 ${-height * .30}, ${width * .10} ${-height * .44}, ${width * .25} ${-height * .44} C ${width * .58} ${-height * .44}, ${width * .55} ${height * .08}, 0 ${height * .44} Z`;
  const count = kind === "flower" ? 96 : kind === "star" ? 10 : kind === "triangle" ? 3 : 6;
  return Array.from({ length: count }, (_, i) => { const angle = -Math.PI / 2 + i * 2 * Math.PI / count; const radius = kind === "flower" ? .78 + .22 * Math.cos(i * 12 * Math.PI / count) : kind === "star" && i % 2 ? .42 : 1; return `${i ? "L" : "M"} ${(Math.cos(angle) * width * .5 * radius).toFixed(2)} ${(Math.sin(angle) * height * .5 * radius).toFixed(2)}`; }).join(" ") + " Z";
}
export function snapPosition(active: DesignObject, x: number, y: number, others: DesignObject[], width: number, height: number, threshold: number) {
  const extents = (o: DesignObject) => { const a = o.rotation * Math.PI / 180; return { w: Math.abs(Math.cos(a)) * o.width + Math.abs(Math.sin(a)) * o.height, h: Math.abs(Math.sin(a)) * o.width + Math.abs(Math.cos(a)) * o.height }; };
  const size = extents(active);
  const targetsX = [0, width / 2, width], targetsY = [0, height / 2, height];
  for (const other of others) { const e = extents(other); targetsX.push(other.x - e.w / 2, other.x, other.x + e.w / 2); targetsY.push(other.y - e.h / 2, other.y, other.y + e.h / 2); }
  const closest = (center: number, half: number, targets: number[]) => { let delta = threshold + 1, guide: number | null = null; for (const source of [center - half, center, center + half]) for (const target of targets) { const d = target - source; if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(delta)) { delta = d; guide = target; } } return { center: guide === null ? center : center + delta, guide }; };
  const sx = closest(x, size.w / 2, targetsX), sy = closest(y, size.h / 2, targetsY);
  return { x: sx.center, y: sy.center, guideX: sx.guide, guideY: sy.guide };
}

export const escapeSvgText = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char] || char));
export const clampNumber = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));

export function renderChartContent(object: DesignObject): string {
  const color = /^#[0-9a-f]{6}$/i.test(object.color) ? object.color : "#246BFD";
  const data = (object.chartData || []).slice(0, 8).map(row => ({ label: String(row.label).slice(0, 12), value: Math.max(0, Number.isFinite(row.value) ? row.value : 0), color: row.color && /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : color, opacity: row.opacity ?? 1 }));
  const max = Math.max(1, ...data.map(row => row.value));
  const text = (x:number,y:number,value:string,extra="") => `<text x="${x}" y="${y}" font-family="Pretendard, sans-serif" font-size="11" fill="#424242" ${extra}>${escapeSvgText(value)}</text>`;
  let body = `<rect width="320" height="200" fill="${/^#[0-9a-f]{6}$/i.test(object.chartBackground || "") ? object.chartBackground : "#ffffff"}" fill-opacity="${object.chartBackgroundOpacity ?? 1}"/>`;
  if (object.chartType === "horizontal") {
    const step = 170 / Math.max(1, data.length);
    data.forEach((row,i) => { const y = 15 + i * step, bar = row.value / max * 200; body += text(74,y+step*.58,row.label,`text-anchor="end"`) + `<rect x="82" y="${y+step*.2}" width="${bar}" height="${Math.max(2,step*.45)}" rx="2" fill="${row.color}" fill-opacity="${row.opacity}"/>` + text(Math.min(306,85+bar),y+step*.58,String(row.value)); });
  } else {
    const bottom = 160, top = 20, step = 260 / Math.max(1,data.length), points: string[] = [];
    body += `<line x1="38" y1="${bottom}" x2="305" y2="${bottom}" stroke="#d7d7d7"/>` + text(34,top+4,String(max),`text-anchor="end"`) + text(34,bottom+4,"0",`text-anchor="end"`);
    data.forEach((row,i) => { const x = 42 + step*(i+.5), y = bottom - row.value / max * (bottom-top); points.push(`${x},${y}`); if (object.chartType !== "line") body += `<rect x="${x-step*.28}" y="${y}" width="${step*.56}" height="${bottom-y}" rx="2" fill="${row.color}" fill-opacity="${row.opacity}"/>`; body += text(x,180,row.label,`text-anchor="middle" font-size="10"`) + text(x,Math.max(11,y-5),String(row.value),`text-anchor="middle"`); });
    if (object.chartType === "line" && points.length) body += `<polyline points="${points.join(" ")}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` + points.map((point,i) => { const [x,y]=point.split(","); return `<circle cx="${x}" cy="${y}" r="4" fill="${data[i].color}" fill-opacity="${data[i].opacity}"/>`; }).join("");
  }
  return body;
}

export function resizeDesign(objects: DesignObject[], fromWidth: number, fromHeight: number, toWidth: number, toHeight: number): DesignObject[] {
  const xScale = toWidth / fromWidth;
  const yScale = toHeight / fromHeight;
  return objects.map(object => ({ ...object, x: object.x * xScale, y: object.y * yScale, width: object.width * (object.kind === "image" ? Math.min(xScale, yScale) : xScale), height: object.height * (object.kind === "image" ? Math.min(xScale, yScale) : yScale), fontSize: object.fontSize ? object.fontSize * Math.min(xScale, yScale) : undefined, letterSpacing: object.letterSpacing !== undefined ? object.letterSpacing * Math.min(xScale, yScale) : undefined, cornerRadius: object.cornerRadius ? object.cornerRadius * Math.min(xScale, yScale) : undefined, cornerRadii: object.cornerRadii?.map(radius => radius * Math.min(xScale, yScale)) as DesignObject["cornerRadii"] }));
}

/** Resize from the object's centre while keeping its content proportional. */
export function scaleObjectFromCenter(initial: DesignObject, requestedFactor: number): DesignObject {
  const fontSize = initial.fontSize || 32;
  const min = Math.max(10 / initial.width, 10 / initial.height, initial.kind === "text" ? 8 / fontSize : 0);
  const max = Math.min(8192 / initial.width, 8192 / initial.height, initial.kind === "text" ? 1000 / fontSize : Infinity);
  const factor = clampNumber(requestedFactor, Math.min(min, max), max);
  return { ...initial, width: initial.width * factor, height: initial.height * factor,
    ...(initial.kind === "text" ? { fontSize: fontSize * factor, letterSpacing: initial.letterSpacing === undefined ? undefined : initial.letterSpacing * factor } : {}) };
}
/** Prefer the bottom rotation handle, falling back to the top at the canvas edge. */
export function rotationHandleSide(object: DesignObject, canvasWidth: number, canvasHeight: number, offset: number, radius: number): 1 | -1 {
  const angle = object.rotation * Math.PI / 180;
  const fits = (side: 1 | -1) => {
    const distance = side * (object.height / 2 + offset);
    const x = object.x - Math.sin(angle) * distance, y = object.y + Math.cos(angle) * distance;
    return x >= radius && x <= canvasWidth - radius && y >= radius && y <= canvasHeight - radius;
  };
  return fits(1) || !fits(-1) ? 1 : -1;
}

/** Vertically center all lines around the text object's position. */
export function textLineOffset(object: Pick<DesignObject, "fontSize" | "lineHeight">, index: number, count: number) {
  return (index - (count - 1) / 2) * (object.fontSize || 32) * (object.lineHeight ?? 1.2);
}

export function textAlignment(object: Pick<DesignObject, "width" | "textAlign">): { anchor: "start" | "middle" | "end"; x: number } {
  if (object.textAlign === "left") return {anchor:"start", x:-object.width / 2};
  if (object.textAlign === "right") return {anchor:"end", x:object.width / 2};
  return {anchor:"middle", x:0};
}
export const GRADIENT_MAX_COLORS = 8;
type GradientStop = { color: string; offset: number };
export function gradientStops(object: DesignObject): GradientStop[] {
  if (!object.gradient) return [];
  const start = /^#[0-9a-f]{6}$/i.test(object.color) ? object.color : "#000000";
  const end = /^#[0-9a-f]{6}$/i.test(object.gradient.endColor) ? object.gradient.endColor : "#FFFFFF";
  const middle = (object.gradient.midStops || []).slice(0, GRADIENT_MAX_COLORS - 2)
    .filter(stop => /^#[0-9a-f]{6}$/i.test(stop.color) && Number.isFinite(stop.offset) && stop.offset >= 0 && stop.offset <= 100);
  return [{color:start, offset:0}, ...middle, {color:end, offset:100}].sort((a,b) => a.offset - b.offset);
}
export function nextGradientStop(object: DesignObject): GradientStop {
  const stops = gradientStops(object);
  let left = stops[0], right = stops[stops.length - 1];
  for (let i=0; i<stops.length-1; i++) if (stops[i+1].offset-stops[i].offset > right.offset-left.offset || i === 0) { left=stops[i]; right=stops[i+1]; }
  const offset = Math.round((left.offset + right.offset) / 2);
  const blend = [1,3,5].map(i => Math.round((parseInt(left.color.slice(i,i+2),16) + parseInt(right.color.slice(i,i+2),16)) / 2).toString(16).padStart(2,"0")).join("");
  return {color:`#${blend.toUpperCase()}`, offset};
}
export function gradientDefinition(object: DesignObject, id: string): string {
  if (!object.gradient?.enabled || object.kind === "text" || object.kind === "image" || object.kind === "chart") return "";
  const radians = object.gradient.angle * Math.PI / 180;
  const dx = Math.cos(radians) * 50, dy = Math.sin(radians) * 50;
  const stops = gradientStops(object).map(stop => `<stop offset="${stop.offset}%" stop-color="${stop.color}"/>`).join("");
  return `<linearGradient id="${id}" x1="${50-dx}%" y1="${50-dy}%" x2="${50+dx}%" y2="${50+dy}%">${stops}</linearGradient>`;
}

/** Shared by the live canvas and exported SVG so image effects match. */
export function renderImageContent(object: DesignObject, id: string): string {
  const image = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(object.imageData || "") ? object.imageData : "";
  if (!image) return "";
  const effects = object.imageEffects || {}, soft = clampNumber(effects.softEdge || 0, 0, 30);
  const glowColor = /^#[0-9a-f]{6}$/i.test(effects.glowColor || "") ? effects.glowColor : "#36A6FF";
  const w = object.width, h = object.height, x = -w / 2, y = -h / 2;
  const filterId = `${id}-fx`, gradientId = `${id}-gradient`, maskId = `${id}-mask`;
  const hasFilter = !!(soft || effects.shadow || effects.glow);
  let primitives = soft ? `<feGaussianBlur in="SourceAlpha" stdDeviation="${soft / 2}" result="edge"/><feComposite in="SourceGraphic" in2="edge" operator="in" result="base"/>` : "";
  const base = soft ? "base" : "SourceGraphic";
  if (effects.shadow) primitives += `<feGaussianBlur in="SourceAlpha" stdDeviation="6" result="shadowBlur"/><feOffset in="shadowBlur" dx="8" dy="8" result="shadowOffset"/><feFlood flood-color="#000000" flood-opacity="0.4" result="shadowColor"/><feComposite in="shadowColor" in2="shadowOffset" operator="in" result="shadow"/>`;
  if (effects.glow) primitives += `<feGaussianBlur in="SourceAlpha" stdDeviation="9" result="glowBlur"/><feFlood flood-color="${glowColor}" flood-opacity="0.9" result="glowColor"/><feComposite in="glowColor" in2="glowBlur" operator="in" result="glow"/>`;
  if (hasFilter) primitives += `<feMerge>${effects.shadow ? '<feMergeNode in="shadow"/>' : ""}${effects.glow ? '<feMergeNode in="glow"/>' : ""}<feMergeNode in="${base}"/></feMerge>`;
  const filter = hasFilter ? `<filter id="${filterId}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">${primitives}</filter>` : "";
  const reflectionDefs = effects.reflection ? `<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="0" y1="${h / 2}" x2="0" y2="${h * 1.5}"><stop offset="0" stop-color="white" stop-opacity="0.4"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient><mask id="${maskId}" maskUnits="userSpaceOnUse" x="${x}" y="${h / 2}" width="${w}" height="${h}"><rect x="${x}" y="${h / 2}" width="${w}" height="${h}" fill="url(#${gradientId})"/></mask>` : "";
  const attrs = `x="${x}" y="${y}" width="${w}" height="${h}" href="${image}" preserveAspectRatio="xMidYMid meet"${hasFilter ? ` filter="url(#${filterId})"` : ""}`;
  return `${filter || reflectionDefs ? `<defs>${filter}${reflectionDefs}</defs>` : ""}${effects.reflection ? `<g mask="url(#${maskId})"><image ${attrs} transform="translate(0 ${h}) scale(1 -1)"/></g>` : ""}<image ${attrs}/>`;
}

export function renderDesignSvg(width: number, height: number, background: string, objects: DesignObject[], backgroundOpacity = 1, backgroundImage?: string) {
  const elements = objects.map((object, index) => {
    const transform = `translate(${object.x} ${object.y}) rotate(${object.rotation}) scale(${object.flipped ? -1 : 1} 1)`;
    const gradientId = `export-gradient-${index}`;
    const gradient = gradientDefinition(object, gradientId);
    const fill = gradient ? `url(#${gradientId})` : escapeSvgText(object.color);
    const defs = gradient ? `<defs>${gradient}</defs>` : "";
    const x = -object.width / 2, y = -object.height / 2;
    if (object.kind === "chart") return `<g transform="${transform}" opacity="${object.opacity ?? 1}"><svg x="${x}" y="${y}" width="${object.width}" height="${object.height}" viewBox="0 0 320 200" preserveAspectRatio="none">${renderChartContent(object)}</svg></g>`;
    if (object.kind === "rect") return `<g transform="${transform}" opacity="${object.opacity ?? 1}">${defs}<path d="${rectanglePath(object)}" fill="${fill}"/></g>`;
    if (object.kind === "circle") return `<g transform="${transform}" opacity="${object.opacity ?? 1}">${defs}<ellipse cx="0" cy="0" rx="${object.width / 2}" ry="${object.height / 2}" fill="${fill}"/></g>`;
    if (object.kind === "flower" || object.kind === "star" || object.kind === "triangle" || object.kind === "hexagon" || object.kind === "heart") return `<g transform="${transform}" opacity="${object.opacity ?? 1}">${defs}<path d="${shapePath(object.kind, object.width, object.height)}" fill="${fill}"/></g>`;
    if (object.kind === "image") {
      return `<g transform="${transform}" opacity="${object.opacity ?? 1}">${renderImageContent(object, `export-image-${index}`)}</g>`;
    }
    const size = object.fontSize || 32;
    const lines = (object.text || "").split("\n");
    const align = textAlignment(object);
    const tspans = lines.map((line, i) => `<tspan x="${align.x}" y="${textLineOffset(object, i, lines.length)}">${escapeSvgText(line)}</tspan>`).join("");
    return `<g transform="${transform}" opacity="${object.opacity ?? 1}"><text text-anchor="${align.anchor}" dominant-baseline="middle" font-family="${fontStack(object.fontFamily)}" font-size="${size}" font-weight="${object.fontWeight || 700}" letter-spacing="${object.letterSpacing ?? 0}" fill="${fill}">${tspans}</text></g>`;
  }).join("");
  const safeBackground = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(backgroundImage || "") ? backgroundImage : "";
  const image = safeBackground ? `<image href="${safeBackground}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g opacity="${backgroundOpacity}"><rect width="100%" height="100%" fill="${escapeSvgText(background)}"/>${image}</g>${elements}</svg>`;
}

