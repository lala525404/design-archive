import { unzipSync } from "fflate";

export const COURSE_FILE_TYPES = ".pptx,.pdf,.docx,.txt";
type ImportedSlide = { title: string; body: string };

const drawing = "http://schemas.openxmlformats.org/drawingml/2006/main";
const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const presentation = "http://schemas.openxmlformats.org/presentationml/2006/main";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const elements = (node: Document | Element, ns: string, name: string) => Array.from(node.getElementsByTagNameNS(ns, name));

function readOfficeXml(buffer: ArrayBuffer, pptx: boolean) {
  let expanded = 0;
  const entries = unzipSync(new Uint8Array(buffer), { filter: entry => {
    const needed = pptx
      ? /^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml)$/.test(entry.name)
      : entry.name === "word/document.xml";
    if (needed && (expanded += entry.originalSize) > 24 * 1024 * 1024) {
      throw new Error("교안의 텍스트가 너무 많아요. 파일을 나눠서 추가해 주세요.");
    }
    return needed;
  } });
  return (path: string) => {
    if (!entries[path]) throw new Error("교안의 파일 구조를 읽을 수 없어요.");
    const xml = new DOMParser().parseFromString(new TextDecoder().decode(entries[path]), "application/xml");
    if (xml.querySelector("parsererror")) throw new Error("교안에 읽을 수 없는 내용이 있어요.");
    return xml;
  };
}

function toSlide(lines: string[], fallback: string): ImportedSlide {
  const content = lines.map(line => line.trim()).filter(Boolean);
  if (!content.length) return { title: fallback, body: "" };
  const first = content[0];
  return first.length <= 64 ? { title: first, body: content.slice(1).join("\n") } : { title: fallback, body: content.join("\n") };
}

function textSlides(paragraphs: string[], name: string): ImportedSlide[] {
  const groups: string[][] = [];
  let group: string[] = [], length = 0;
  for (const paragraph of paragraphs) {
    const parts = Array.from(paragraph.trim().matchAll(/[\s\S]{1,480}/gu), match => match[0]);
    for (const part of parts) {
      if (group.length && (length + part.length > 480 || group.length >= 9)) {
        groups.push(group); group = []; length = 0;
      }
      group.push(part); length += part.length;
    }
  }
  if (group.length) groups.push(group);
  return groups.map((lines, index) => index === 0 ? toSlide(lines, name) : { title: `${name} · ${index + 1}`, body: lines.join("\n") });
}

export async function importCourseText(file: File): Promise<ImportedSlide[]> {
  const name = file.name.replace(/\.[^.]+$/, "");
  const extension = file.name.split(".").pop()?.toLowerCase();
  let slides: ImportedSlide[];
  let hasText = false;
  if (extension === "txt") {
    slides = textSlides((await file.text()).split(/\r\n?|\n/), name);
    hasText = slides.length > 0;
  } else if (extension === "docx") {
    const xml = readOfficeXml(await file.arrayBuffer(), false)("word/document.xml");
    slides = textSlides(elements(xml, word, "p").map(p => elements(p, word, "t").map(t => t.textContent).join("")), name);
    hasText = slides.length > 0;
  } else if (extension === "pptx") {
    const read = readOfficeXml(await file.arrayBuffer(), true);
    const presentationXml = read("ppt/presentation.xml");
    const rels = read("ppt/_rels/presentation.xml.rels");
    const targets = new Map(Array.from(rels.getElementsByTagNameNS("*", "Relationship")).map(rel => [rel.getAttribute("Id"), rel.getAttribute("Target")]));
    slides = elements(presentationXml, presentation, "sldId").map((slide, index) => {
      const target = targets.get(slide.getAttributeNS(relationships, "id"));
      const path = target?.startsWith("/") ? target.slice(1) : `ppt/${target}`;
      const lines = elements(read(path), drawing, "p").map(p => elements(p, drawing, "t").map(t => t.textContent).join(""));
      if (lines.some(line => line.trim())) hasText = true;
      return toSlide(lines, `슬라이드 ${index + 1}`);
    });
  } else if (extension === "pdf") {
    const [{ getDocument, GlobalWorkerOptions }, { default: workerSrc }] = await Promise.all([
      import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ]);
    GlobalWorkerOptions.workerSrc = workerSrc;
    const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 100) throw new Error("100페이지 이하의 PDF를 추가해 주세요.");
      slides = [];
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        const content = await page.getTextContent();
        const lines = content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").split("\n");
        if (lines.some(line => line.trim())) hasText = true;
        slides.push(toSlide(lines, `페이지 ${index}`));
      }
    } finally {
      await task.destroy();
    }
  } else {
    throw new Error("PPTX, PDF, DOCX 또는 TXT 파일로 추가해 주세요.");
  }
  if (!hasText || !slides.length) throw new Error("읽을 수 있는 텍스트가 없어요. 스캔 이미지로 된 파일은 텍스트가 포함된 파일로 추가해 주세요.");
  if (slides.length > 100) throw new Error("교안이 100페이지를 넘어요. 파일을 나눠서 추가해 주세요.");
  return slides;
}
