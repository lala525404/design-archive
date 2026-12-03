export const FONT_OPTIONS = [
  { value: "Pretendard", label: "프리텐다드" },
  { value: "Noto Sans KR", label: "노토 산스 KR" },
  { value: "Noto Serif KR", label: "노토 세리프 KR" },
  { value: "Nanum Gothic", label: "나눔고딕" },
  { value: "Nanum Myeongjo", label: "나눔명조" },
] as const;
export type FontFamily = typeof FONT_OPTIONS[number]["value"];
export const WEIGHT_LABELS: Record<number, string> = {
  100: "100 Thin · 가장 얇게", 200: "200 ExtraLight · 아주 얇게", 300: "300 Light · 얇게",
  400: "400 Regular · 보통", 500: "500 Medium · 중간", 600: "600 SemiBold · 약간 굵게",
  700: "700 Bold · 굵게", 800: "800 ExtraBold · 아주 굵게", 900: "900 Black · 가장 굵게",
};
const ALL_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];
export function fontWeights(family?: string): number[] {
  if (family === "Nanum Gothic" || family === "Nanum Myeongjo") return [400, 700, 800];
  if (family === "Noto Serif KR") return ALL_WEIGHTS.slice(1);
  if (family === "serif" || family === "sans-serif") return [400, 700];
  return ALL_WEIGHTS;
}
export function nearestFontWeight(family: string | undefined, requested: number): number {
  return fontWeights(family).reduce((best, weight) => Math.abs(weight - requested) < Math.abs(best - requested) ? weight : best);
}
function cssFamily(family: string) {
  return family === "Noto Sans KR" || family === "Noto Serif KR" ? `${family} Variable` : family;
}
export function fontStack(family?: FontFamily | "serif" | "sans-serif") {
  if (family === "serif" || family === "sans-serif") return family;
  return `${cssFamily(family || "Pretendard")}, ${family === "Noto Serif KR" || family === "Nanum Myeongjo" ? "serif" : "sans-serif"}`;
}
type FontUsage = {family: string; weight: number; text: string};
const dataCache = new Map<string, Promise<string>>();
function fontData(url: string) {
  if (!dataCache.has(url)) dataCache.set(url, fetch(url).then(response => {
    if (!response.ok) throw new Error("font download failed");
    return response.blob();
  }).then(blob => new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onerror = () => reject(new Error("font read failed"));
    reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(blob);
  })).catch(error => { dataCache.delete(url); throw error; }));
  return dataCache.get(url)!;
}
function covers(range: string, text: string) {
  if (!range) return true;
  const intervals = range.split(",").map(piece => {
    const value = piece.trim().replace(/^U\+/i, "");
    if (value.includes("?")) return [parseInt(value.replace(/\?/g,"0"),16), parseInt(value.replace(/\?/g,"F"),16)];
    const [start,end] = value.split("-"); return [parseInt(start,16),parseInt(end || start,16)];
  });
  return Array.from(text).some(char => { const code = char.codePointAt(0)!; return intervals.some(([start,end]) => code >= start && code <= end); });
}
/** Embed only font subsets used by the design: SVG images do not inherit page fonts. */
export async function embeddedFontCss(usages: FontUsage[]): Promise<string> {
  const rules: {family:string; weight:string; range:string; url:string}[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let cssRules: CSSRuleList;
    try { cssRules = sheet.cssRules; } catch { continue; }
    for (const rule of Array.from(cssRules)) {
      if (rule.type !== CSSRule.FONT_FACE_RULE) continue;
      const style = (rule as CSSFontFaceRule).style;
      const family = style.getPropertyValue("font-family").replace(/^['"]|['"]$/g, "");
      if (!FONT_OPTIONS.some(font => cssFamily(font.value) === family)) continue;
      const src = style.getPropertyValue("src").match(/url\(["']?([^"')]+)["']?\)/);
      if (src) rules.push({ family, weight: style.getPropertyValue("font-weight") || "400", range: style.getPropertyValue("unicode-range"), url: new URL(src[1], sheet.href || document.baseURI).href });
    }
  }
  const chosen = new Map<string, typeof rules[number]>();
  for (const usage of usages) {
    if (!FONT_OPTIONS.some(font => font.value === usage.family) || !usage.text) continue;
    const available = rules.filter(rule => rule.family === cssFamily(usage.family));
    if (!available.length) throw new Error(`font not available: ${usage.family}`);
    const target = nearestFontWeight(usage.family, usage.weight);
    const distance = (rule: typeof rules[number]) => { const values = rule.weight.split(/\s+/).map(Number); return values.length > 1 && target >= values[0] && target <= values[1] ? 0 : Math.abs(values[0] - target); };
    const best = Math.min(...available.map(distance));
    available.filter(rule => distance(rule) === best && covers(rule.range, usage.text)).forEach(rule => chosen.set(`${rule.family}|${rule.weight}|${rule.url}`,rule));
  }
  return (await Promise.all(Array.from(chosen.values()).map(async rule => `@font-face{font-family:'${rule.family}';font-style:normal;font-weight:${rule.weight};src:url('${await fontData(rule.url)}') format('woff2');${rule.range ? `unicode-range:${rule.range};` : ""}}`))).join("");
}
