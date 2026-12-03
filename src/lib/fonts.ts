export const FONT_OPTIONS = [
  { value: "Pretendard", label: "프리텐다드" },
  { value: "Noto Sans KR", label: "노토 산스 KR" },
  { value: "Noto Serif KR", label: "노토 세리프 KR" },
  { value: "Nanum Gothic", label: "나눔고딕" },
  { value: "Nanum Myeongjo", label: "나눔명조" },
] as const;
export type FontFamily = typeof FONT_OPTIONS[number]["value"];
export function fontStack(family?: FontFamily | "serif" | "sans-serif") {
  if (family === "serif" || family === "sans-serif") return family;
  return `${family || "Pretendard"}, ${family === "Noto Serif KR" || family === "Nanum Myeongjo" ? "serif" : "sans-serif"}`;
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
      if (!FONT_OPTIONS.some(font => font.value === family)) continue;
      const src = style.getPropertyValue("src").match(/url\(["']?([^"')]+)["']?\)/);
      if (src) rules.push({ family, weight: style.getPropertyValue("font-weight") || "400", range: style.getPropertyValue("unicode-range"), url: new URL(src[1], sheet.href || document.baseURI).href });
    }
  }
  const chosen = new Map<string, typeof rules[number]>();
  for (const usage of usages) {
    if (!FONT_OPTIONS.some(font => font.value === usage.family) || !usage.text) continue;
    const available = rules.filter(rule => rule.family === usage.family);
    if (!available.length) throw new Error(`font not available: ${usage.family}`);
    const target = usage.weight === 600 ? 700 : usage.weight;
    const distance = (rule: typeof rules[number]) => { const values = rule.weight.split(/\s+/).map(Number); return values.length > 1 && target >= values[0] && target <= values[1] ? 0 : Math.abs(values[0] - target); };
    const best = Math.min(...available.map(distance));
    available.filter(rule => distance(rule) === best && covers(rule.range, usage.text)).forEach(rule => chosen.set(`${rule.family}|${rule.weight}|${rule.url}`,rule));
  }
  return (await Promise.all(Array.from(chosen.values()).map(async rule => `@font-face{font-family:'${rule.family}';font-style:normal;font-weight:${rule.weight};src:url('${await fontData(rule.url)}') format('woff2');${rule.range ? `unicode-range:${rule.range};` : ""}}`))).join("");
}
