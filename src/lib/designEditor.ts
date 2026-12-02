export type DesignObject = {
  id: string;
  kind: "text" | "rect" | "circle" | "image" | "flower" | "star" | "triangle" | "hexagon" | "heart";
  x: number; y: number; width: number; height: number;
  rotation: number; flipped: boolean; color: string;
  text?: string; fontSize?: number; fontWeight?: number; imageData?: string;
  locked?: boolean; fontFamily?: "Pretendard" | "serif" | "sans-serif";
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

export function resizeDesign(objects: DesignObject[], fromWidth: number, fromHeight: number, toWidth: number, toHeight: number): DesignObject[] {
  const xScale = toWidth / fromWidth;
  const yScale = toHeight / fromHeight;
  return objects.map(object => ({ ...object, x: object.x * xScale, y: object.y * yScale, width: object.width * (object.kind === "image" ? Math.min(xScale, yScale) : xScale), height: object.height * (object.kind === "image" ? Math.min(xScale, yScale) : yScale), fontSize: object.fontSize ? object.fontSize * Math.min(xScale, yScale) : undefined, cornerRadius: object.cornerRadius ? object.cornerRadius * Math.min(xScale, yScale) : undefined, cornerRadii: object.cornerRadii?.map(radius => radius * Math.min(xScale, yScale)) as DesignObject["cornerRadii"] }));
}

export function renderDesignSvg(width: number, height: number, background: string, objects: DesignObject[]) {
  const elements = objects.map(object => {
    const transform = `translate(${object.x} ${object.y}) rotate(${object.rotation}) scale(${object.flipped ? -1 : 1} 1)`;
    const fill = escapeSvgText(object.color);
    const x = -object.width / 2, y = -object.height / 2;
    if (object.kind === "rect") return `<g transform="${transform}"><path d="${rectanglePath(object)}" fill="${fill}"/></g>`;
    if (object.kind === "circle") return `<g transform="${transform}"><ellipse cx="0" cy="0" rx="${object.width / 2}" ry="${object.height / 2}" fill="${fill}"/></g>`;
    if (object.kind === "flower" || object.kind === "star" || object.kind === "triangle" || object.kind === "hexagon" || object.kind === "heart") return `<g transform="${transform}"><path d="${shapePath(object.kind, object.width, object.height)}" fill="${fill}"/></g>`;
    if (object.kind === "image") {
      const safe = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(object.imageData || "") ? object.imageData : "";
      return safe ? `<g transform="${transform}"><image x="${x}" y="${y}" width="${object.width}" height="${object.height}" href="${safe}" preserveAspectRatio="xMidYMid meet"/></g>` : "";
    }
    const size = object.fontSize || 32;
    const lines = (object.text || "").split("\n");
    const first = -(lines.length - 1) * size * 0.6;
    const tspans = lines.map((line, i) => `<tspan x="0" y="${first + i * size * 1.2}">${escapeSvgText(line)}</tspan>`).join("");
    return `<g transform="${transform}"><text text-anchor="middle" dominant-baseline="middle" font-family="${object.fontFamily === "serif" ? "serif" : object.fontFamily === "sans-serif" ? "sans-serif" : "Pretendard, sans-serif"}" font-size="${size}" font-weight="${object.fontWeight || 700}" fill="${fill}">${tspans}</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${escapeSvgText(background)}"/>${elements}</svg>`;
}

