import { DesignMakerView, type SlideArt } from "./DesignMakerView";
import { renderDesignSvg, type DesignObject } from "../lib/designEditor";
import "./design-maker.css";
import { DesignHandoff } from "../components/DesignHandoff";
import { useExpandedWorkspace, WorkspaceExpandButton } from "../components/WorkspaceExpand";
import { FONT_OPTIONS, FontFamily, fontStack, embeddedFontCss, fontWeights, nearestFontWeight, WEIGHT_LABELS } from "../lib/fonts";
import { COURSE_FILE_TYPES, importCourseText } from "../lib/courseImport";
import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, FileText, Plus, Printer, SlidersHorizontal, Trash2, Upload, Search, X, Check } from "lucide-react";
import { PageTitle } from "../components/Chrome";
import { DesignThumbnail } from "../components/DesignThumbnail";
import { SampleNotice } from "../components/SampleNotice";
import { EditorGuide } from "../components/EditorGuide";
import { DesignAsset } from "../types";

type SlideVariant = "cover" | "contents" | "section" | "body" | "table";
const COURSE_PREVIEW_GUIDE = [
  { title: "교안 파일 선택", description: "왼쪽 ‘교안’에서 기획 교안을 선택하세요. 파일에서 읽은 텍스트를 미리보기에서 확인할 수 있어요." },
  { title: "참고 디자인 고르기", description: "‘참고’에서 아카이브 작업을 최대 3개까지 선택할 수 있어요." },
  { title: "원하는 방향 적기", description: "‘방향’에서 반영할 점과 제외할 점을 적어요. 샘플 버튼으로 화면 흐름도 살펴볼 수 있습니다." },
];
const COURSE_REVIEW_GUIDE = [
  { title: "수정할 페이지 선택", description: "왼쪽 목록에서 페이지를 선택하면 가운데에서 내용을 확인할 수 있어요." },
  { title: "화면에서 바로 수정", description: "제목, 본문 또는 표의 셀을 눌러 수정하세요." },
  { title: "페이지 추가와 저장", description: "페이지 추가에서 구성을 고를 수 있어요. 인쇄 화면을 통해 PDF로 저장할 수 있습니다." },
];
type Slide = { art?: SlideArt; sourceAspect?: number; id: number; title: string; body: string; layout: "basic" | "split" | "reference"; variant?: SlideVariant; table?: string[][]; tableHeaderColor?: string; tableHeaderOpacity?: number; tableBodyColor?: string; tableBodyOpacity?: number };
const makeSlide = (id: number): Slide => ({ id, title: "", body: "", layout: "basic" });
export const SAMPLE_PAGE_COUNT = 5;
export const slideTemplates: { variant: SlideVariant; label: string; description: string }[] = [
  { variant: "cover", label: "표지", description: "교안의 제목" },
  { variant: "contents", label: "목차", description: "학습 순서" },
  { variant: "section", label: "간지", description: "새 단원 구분" },
  { variant: "body", label: "본문 (텍스트)", description: "학습 내용" },
  { variant: "table", label: "본문 (표)", description: "내용 비교·정리" },
];
export function makeTemplateSlide(variant: SlideVariant, id: number): Slide {
  const common = { id, layout: "reference" as const, variant };
  switch (variant) {
    case "cover": return { ...common, title: "교안 제목을 입력하세요", body: "부제 또는 교육 과정을 입력하세요" };
    case "contents": return { ...common, title: "학습 순서", body: "01  첫 번째 내용\n02  두 번째 내용\n03  세 번째 내용" };
    case "section": return { ...common, title: "단원 제목을 입력하세요", body: "새로운 학습 내용을 시작합니다" };
    case "body": return { ...common, title: "본문 제목을 입력하세요", body: "학습 내용을 입력하세요.\n필요한 내용을 줄마다 정리해 보세요." };
    case "table": return { ...common, title: "표 제목을 입력하세요", body: "", table: [["구분", "내용"], ["항목 1", "설명을 입력하세요"], ["항목 2", "설명을 입력하세요"]] };
  }
}
export const makeSampleSlides = (): Slide[] => [
  { id: -1, title: "고객 응대의 기본", body: "고객의 마음을 이해하는 첫걸음\n고객 서비스 교육 교안", layout: "reference", variant: "cover" },
  { id: -2, title: "오늘의 학습 순서", body: "01  고객 응대의 기본\n02  경청과 공감의 방법\n03  문의 확인과 해결 안내", layout: "reference", variant: "contents" },
  { id: -3, title: "01. 고객 이해하기", body: "고객의 이야기에 귀 기울이기", layout: "reference", variant: "section" },
  { id: -4, title: "경청에서 시작하는 상담", body: "고객의 말을 끝까지 듣고\n문의 내용을 정확히 확인합니다.\n\n공감  ·  확인  ·  안내", layout: "reference", variant: "body" },
  { id: -5, title: "고객 응대 단계별 행동", body: "", layout: "reference", variant: "table", table: [["단계", "실천 방법"], ["공감", "고객의 이야기를 끝까지 듣기"], ["확인", "문의 내용과 상황 확인하기"], ["안내", "해결 방법을 쉽게 설명하기"]] },
];
export const courseSlideClassName = (slide: Slide) =>
  ["course-preview", slide.layout, slide.variant ? `course-variant-${slide.variant}` : ""].filter(Boolean).join(" ");
type CoursePalette = { background: string; accent: string; ink: string };
function referencePalette(asset?: DesignAsset): CoursePalette | undefined {
  const hex = /^#[0-9a-f]{6}$/i;
  if (!asset || !hex.test(asset.bgColor) || !hex.test(asset.accentColor)) return;
  const channels = [1, 3, 5].map(index => parseInt(asset.bgColor.slice(index, index + 2), 16) / 255)
    .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
  const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  return { background: asset.bgColor, accent: asset.accentColor, ink: luminance > .179 ? "#000000" : "#ffffff" };
}

function pageSvg(a: SlideArt) {
  return renderDesignSvg(a.width,a.height,a.background,a.objects,a.backgroundOpacity,a.backgroundImage);
}

function makeArt(slide: Slide, palette?: CoursePalette | null): SlideArt {
  const ratio = slide.sourceAspect || 16/9;
  const width = Math.round(Math.min(1200, 1800*ratio)), height = Math.round(width/ratio);
  const objects: DesignObject[] = [];
  const cover = slide.layout==="reference" && (slide.variant==="cover" || slide.variant==="section");
  const ink = palette?.ink ?? (cover ? "#ffffff" : "#162947");
  const accent = palette?.accent ?? (cover ? "#ffde76" : "#3876e7");
  const base = {rotation:0,flipped:false};
  function text(id:string, value:string, left:number, top:number, w:number, h:number, size:number, weight:number) {
    let lines:string[] = [];
    // Break by Unicode code point, including long Korean lines without spaces.
    for (;size>1;size--) {
      const limit = Math.max(1,Math.floor(w/(size*1.1)));
      lines = value.split("\n").flatMap(line=>{
        const chars = Array.from(line);
        return Array.from({length:Math.max(1,Math.ceil(chars.length/limit))},(_,i)=>chars.slice(i*limit,(i+1)*limit).join(""));
      });
      if(lines.length*size*1.25<=h) break;
    }
    const box = Math.min(h,lines.length*size*1.25);
    objects.push({...base,id,kind:"text",text:lines.join("\n"),textAlign:"left",color:ink,
      x:left+w/2,y:top+box/2,width:w,height:box,fontSize:size,fontWeight:weight});
  }
  if (cover) {
    const d=Math.min(width,height)*.26;
    objects.push({...base,id:"cover-circle",kind:"circle",width:d,height:d,x:width*.81,y:height*.72,color:accent});
  }
  text("course-title",slide.title,width*.06,height*.08,width*.88,height*.19,48,800);
  objects.push({...base,id:"rule",kind:"rect",color:accent,x:width*.12,y:height*.29,width:width*.12,height:6});
  if(slide.variant==="table" && slide.table?.length){
    const rows = slide.table;
    const w=width*.88/Math.max(1,...rows.map(r=>r.length)), h=height*.57/rows.length;
    rows.forEach((row,r)=>row.forEach((value,c)=>{
      const x=width*.06+c*w,y=height*.35+r*h;
      objects.push({...base,id:"cell-"+r+"-"+c,kind:"rect",x:x+w/2,y:y+h/2,width:w-2,height:h-2,color:accent,opacity:r===0 ? .25 : .09});
      text("value-"+r+"-"+c,value,x+w*.04,y+h*.12,w*.92,h*.76,24,r===0?700:400);
    }));
  } else text("course-body",slide.body,width*.06,height*.35,width*(cover ? .56 : .88),height*.57,30,400);
  return {width,height,objects,background:palette?.background ?? (cover ? "#3666bc" : "#ffffff"),backgroundOpacity:1,backgroundImage:undefined};
}

export function tableCellBackground(slide: Slide, header: boolean): string {
  const source = (header ? slide.tableHeaderColor : slide.tableBodyColor) || (header ? "#EEF4FF" : "#FFFFFF");
  const color = /^#[0-9a-f]{6}$/i.test(source) ? source : "#FFFFFF";
  const opacity = Math.max(0, Math.min(1, (header ? slide.tableHeaderOpacity : slide.tableBodyOpacity) ?? 1));
  return `rgba(${parseInt(color.slice(1,3),16)}, ${parseInt(color.slice(3,5),16)}, ${parseInt(color.slice(5,7),16)}, ${opacity})`;
}

export function CourseSlidePreview({ slide, pageNumber, editable = false, onUpdate, palette }: { palette?: CoursePalette; slide: Slide; pageNumber: number; editable?: boolean; onUpdate?: (patch: Partial<Slide>) => void }) {
  const pageRef = useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const page = pageRef.current;
    if (slide.art || !page || !slide.sourceAspect || palette) return;
    const inner = page.querySelector<HTMLElement>(".course-preview-inner")!;
    const fit = () => {
      if (!page.clientWidth || !page.clientHeight) return;
      // Only shrink type, never resize the page to match its contents.
      let lo = 11, hi = Math.max(lo, Math.min(26, page.clientWidth / 37));
      for (let step = 0; step < 8; step++) {
        const mid = (lo + hi) / 2;
        inner.style.fontSize = mid + "px";
        if (inner.scrollHeight > page.clientHeight || inner.scrollWidth > page.clientWidth) hi = mid;
        else lo = mid;
      }
      inner.style.fontSize = lo + "px";
      page.dataset.overflow = String(inner.scrollHeight > page.clientHeight + 1);
    };

    const observer = new ResizeObserver(fit);
    observer.observe(page);
    page.addEventListener("input", fit);
    document.fonts.addEventListener("loadingdone", fit);
    fit();
    return () => {
      observer.disconnect();
      page.removeEventListener("input", fit);
      document.fonts.removeEventListener("loadingdone", fit);
      inner.style.removeProperty("font-size");
      delete page.dataset.overflow;
    };
  }, [slide.art, slide.id, slide.sourceAspect, slide.title, slide.body, palette]);
  if (slide.art) return <img alt={slide.title || "교안 페이지"} style={{width:"100%",height:"auto"}} src={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(pageSvg(slide.art))}/>;
  return <div key={slide.id} ref={pageRef} data-manuscript={slide.sourceAspect && !palette ? "true" : undefined} className={courseSlideClassName(palette ? { ...slide, layout: "reference", variant: slide.variant || "body" } : slide)} style={palette ? { "--course-ref-bg": palette.background, "--course-ref-accent": palette.accent, "--course-ref-ink": palette.ink } as React.CSSProperties : undefined}>
    <div className="course-preview-inner">
      <span>학습 교안 · {String(pageNumber).padStart(2, "0")}</span>
      {editable
        ? <h3 key={`title-${slide.id}`} contentEditable suppressContentEditableWarning role="textbox" aria-label="교안 제목 수정" data-placeholder="제목을 입력하세요" onBlur={event => onUpdate?.({title: event.currentTarget.innerText})}>{slide.title}</h3>
        : <h3>{slide.title || "제목을 입력하세요"}</h3>}
      <div className="course-preview-line"/>
      {slide.variant === "table" && slide.table
        ? <table className="course-slide-table" aria-label="교안 표"><tbody>{slide.table.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, colIndex) => {
          const Cell = rowIndex === 0 ? "th" : "td";
          return <Cell key={colIndex} style={{backgroundColor:tableCellBackground(slide, rowIndex === 0)}} contentEditable={editable} suppressContentEditableWarning role={editable ? "textbox" : undefined} aria-label={editable ? `표 ${rowIndex + 1}행 ${colIndex + 1}열 수정` : undefined} onBlur={editable ? event => onUpdate?.({table: slide.table!.map((line, r) => line.map((value, c) => r === rowIndex && c === colIndex ? event.currentTarget.innerText : value))}) : undefined}>{cell}</Cell>;
        })}</tr>)}</tbody></table>
        : editable
        ? <p key={`body-${slide.id}`} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="교안 본문 수정" data-placeholder="학습 내용을 입력하세요" onBlur={event => onUpdate?.({body: event.currentTarget.innerText})}>{slide.body}</p>
        : <p>{slide.body || "학습 내용을 입력하세요"}</p>}
      {(palette || slide.layout === "reference") && <div className="reference-decor" aria-hidden="true"><i/><i/><i/></div>}
    </div>
  </div>;
}
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
export const toggleReference = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter(item => item !== id) : ids.length < 3 ? [...ids, id] : ids;

export type SampleJob = { status: "idle" | "running" | "complete"; startedAt: number; progress: number };
export const sampleProgressAt = (elapsedMs: number) => Math.min(SAMPLE_PAGE_COUNT, Math.max(0, Math.floor(elapsedMs / 8000 * SAMPLE_PAGE_COUNT)));
export const showSampleJobIndicator = (courseVisible: boolean, status: SampleJob["status"]) => !courseVisible && status !== "idle";
const idleJob: SampleJob = { status: "idle", startedAt: 0, progress: 0 };
export function CourseStudioView({ onBack, allAssets, sampleJob = idleJob, onStartSample, onResetSample, visible = true, onCourseVisibilityChange, openJobRequest = 0 }: { onBack: () => void; allAssets: DesignAsset[]; sampleJob?: SampleJob; onStartSample?: () => void; onResetSample?: () => void; visible?: boolean; onCourseVisibilityChange?: (visible: boolean) => void; openJobRequest?: number }) {
  const workspace = useExpandedWorkspace(visible);
  const [slides, setSlides] = useState<Slide[]>([makeSlide(1)]);
  const [currentId, setCurrentId] = useState(1);
  const [printError, setPrintError] = useState("");
  const [courseFont, setCourseFont] = useState<FontFamily>("Pretendard");
  const [courseFontWeight, setCourseFontWeight] = useState<number | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sampleSource, setSampleSource] = useState(false);
  const [revision,setRevision] = useState(0);
  const [useTools,setUseTools] = useState(false);
  const [samplePreview, setSamplePreview] = useState(false);
  const [stage, setStage] = useState<"preview" | "progress" | "review">("preview");
  const [sourceError, setSourceError] = useState("");
  const [draggingSource, setDraggingSource] = useState(false);
  const sourceDragDepth = useRef(0);
  const [sourceBusy, setSourceBusy] = useState(false);
  const importRequest = useRef(0);

  const selectSourceFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    if (files.length !== 1) {
      setSourceError("교안 파일을 한 번에 하나만 추가해 주세요.");
      return;
    }
    const file = files[0];
    if (!COURSE_FILE_TYPES.split(",").includes(file.name.slice(file.name.lastIndexOf(".")).toLowerCase())) {
      setSourceError("PPTX, PDF, DOCX 또는 TXT 파일을 추가해 주세요. 이전 형식의 PPT·DOC는 새 형식으로 변환해 주세요.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setSourceError("20MB 이하의 파일을 추가해 주세요.");
      return;
    }
    if ((sourceFile || samplePreview || manualStarted) && !window.confirm("새 파일의 내용으로 현재 교안을 바꿀까요?")) return;
    const request = ++importRequest.current;
    setSourceError("");
    setSourceBusy(true);
    try {
      const content = await importCourseText(file);
      if (request !== importRequest.current) return;
      onResetSample?.();
      setSampleSource(false);
      setUseTools(false); setSamplePreview(false);
      setSourceFile(file);
      setPaletteReferenceId("");
      setSlides(content.map((page, index) => ({ ...page, id: index + 1, layout: "basic" })));
      setCurrentId(1);
      setManualStarted(true);
      setOpenSection(null);
    } catch (error) {
      if (request !== importRequest.current) return;
      const message = error instanceof Error && /[가-힣]/.test(error.message) ? error.message : "내용을 읽지 못했어요. 파일 형식이나 암호 설정을 확인해 주세요.";
      setSourceError(message);
    } finally {
      if (request === importRequest.current) setSourceBusy(false);
    }
  };
  const [search, setSearch] = useState("");
  const [referencePage, setReferencePage] = useState(0);
  const [referenceIds, setReferenceIds] = useState<string[]>([]);
  const [referenceConfirmed, setReferenceConfirmed] = useState(false);
  const [directionConfirmed, setDirectionConfirmed] = useState(false);
  const [paletteReferenceId, setPaletteReferenceId] = useState("");
  const [manualStarted, setManualStarted] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [openSection, setOpenSection] = useState<"source" | "reference" | "direction" | null>("source");
  const [coursePanelOpen, setCoursePanelOpen] = useState(true);
  const [instructions, setInstructions] = useState("");
  const [exclusions, setExclusions] = useState("");
  const selectedReferences = referenceIds.map(id => allAssets.find(asset => asset.id === id)).filter((asset): asset is DesignAsset => Boolean(asset));
  const palette = referencePalette(selectedReferences.find(asset => asset.id === paletteReferenceId));
  const palettePicker = selectedReferences.some(asset => referencePalette(asset)) && (
    <label className="course-field course-palette-picker">교안 색상
      <select value={palette ? paletteReferenceId : ""} onChange={event => setPaletteReferenceId(event.target.value)}>
        <option value="">기본 색상</option>
        {selectedReferences.filter(asset => referencePalette(asset)).map(asset => <option key={asset.id} value={asset.id}>{asset.title} · {asset.id}</option>)}
      </select>
    </label>
  );
  const query = search.trim().toLocaleLowerCase();
  const matches = allAssets.filter(asset => !query || [asset.id, asset.title, asset.project, asset.requestNo || "", asset.type].some(value => value.toLocaleLowerCase().includes(query)));
  const visibleReferences = matches.slice(referencePage * 4, referencePage * 4 + 4);
  const current = slides.find(slide => slide.id === currentId) || slides[0];
  useEffect(() => {
    onCourseVisibilityChange?.(visible);
    return () => onCourseVisibilityChange?.(false);
  }, [visible, onCourseVisibilityChange]);
  useEffect(() => {
    if (openJobRequest > 0) setStage(sampleJob.status === "complete" ? "review" : "progress");
  }, [openJobRequest]);
  const loadSample = () => {
    const hasWork = Boolean(sourceFile || sampleSource || referenceIds.length || instructions.trim() || exclusions.trim() || slides.some(slide => slide.title.trim() || slide.body.trim()));
    if (hasWork && !window.confirm("현재 선택하고 작성한 내용이 샘플로 바뀝니다. 샘플을 불러올까요?")) return;
    importRequest.current++;
    setSourceBusy(false);
    onResetSample?.();
    setSourceFile(null);
    setSourceError("");
    setSampleSource(true);
    setReferenceConfirmed(true);
    setDirectionConfirmed(true);
    setSamplePreview(true);
    const sampleReference = allAssets.find(asset => asset.id === "asset-1");
    setReferenceIds(sampleReference ? [sampleReference.id] : []);
    setSearch("");
    setReferencePage(0);
    setInstructions("색채학 레퍼런스의 파란 배경과 노란 원을 참고하고, 제목은 흰색의 굵은 글자로 크게 만들어 주세요.");
    setExclusions("사진과 화려한 그라데이션은 제외해 주세요.");
    setSlides(makeSampleSlides());
    setCurrentId(-1);
    setStage("preview");
    setManualStarted(true);
    setOpenSection(null);
  };
  const update = (patch: Partial<Slide>) => setSlides(previous => previous.map(s => s.id === current.id ? { ...s, ...patch } : s));
  const addSlide = (variant: SlideVariant) => {
    const id = Math.max(0, ...slides.map(s => s.id)) + 1;
    setSlides(previous => [...previous, {...makeTemplateSlide(variant, id),sourceAspect: current.sourceAspect}]);
    setCurrentId(id);
    setShowTemplates(false);
  };
  const rich = Boolean(slides.some(s=>s.art) || current.art || useTools || palette || samplePreview || current.layout==="reference");
  const removeSlide = () => {
    if (slides.length === 1) return;
    if (!window.confirm("현재 페이지를 삭제할까요? 삭제한 내용은 되돌릴 수 없습니다.")) return;
    const remaining = slides.filter(slide => slide.id !== current.id);
    setSlides(remaining);
    setCurrentId(remaining[0].id);
  };
  const fontPicker = <><label className="course-font-picker">글꼴 <select aria-label="교안 글꼴" value={courseFont} onChange={event => { const family = event.target.value as FontFamily; setCourseFont(family); if (courseFontWeight !== null) setCourseFontWeight(nearestFontWeight(family, courseFontWeight)); }}>{FONT_OPTIONS.map(font => <option value={font.value} key={font.value}>{font.label}</option>)}</select></label><label className="course-font-picker">굵기 <select aria-label="교안 글자 굵기" value={courseFontWeight ?? "auto"} onChange={event => setCourseFontWeight(event.target.value === "auto" ? null : Number(event.target.value))}><option value="auto">기본 스타일</option>{fontWeights(courseFont).map(weight => <option value={weight} key={weight}>{WEIGHT_LABELS[weight]}</option>)}</select></label></>;
  const sourceAspect = slides.find(page => page.sourceAspect)?.sourceAspect || 16 / 9;
  const slidePreview = (editable: boolean) => <div className={`course-frame${courseFontWeight === null ? "" : " course-font-weight-override"}`} style={{"--page-ratio":sourceAspect, fontFamily: fontStack(courseFont), "--course-font-weight": courseFontWeight ?? undefined} as React.CSSProperties}><CourseSlidePreview slide={current} pageNumber={slides.findIndex(s => s.id === current.id) + 1} editable={editable} onUpdate={update} palette={palette} />
    {current.sourceAspect && !palette && <small className="manuscript-status">원고 보기 · 텍스트만 가져옵니다. 그림과 원본 배치는 포함되지 않습니다.
      {!current.body.trim() && " 본문이 비어 있습니다. 원본을 확인하세요."}
      <strong> 긴 원고는 화면 안에서 스크롤해 확인하세요.</strong></small>}
  </div>;
  const print = async () => {
    const win = window.open("", "_blank");
    if (!win) { setPrintError("인쇄 창을 열지 못했어요. 브라우저의 팝업 차단을 해제해 주세요."); return; }
    setPrintError("");
    const printBody = (slide: Slide) => slide.variant === "table" && slide.table
      ? `<table>${slide.table.map((row, index) => `<tr>${row.map(cell => index === 0 ? `<th style="background-color:${tableCellBackground(slide, true)}">${escapeHtml(cell)}</th>` : `<td style="background-color:${tableCellBackground(slide, false)}">${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</table>`
      : `<p>${escapeHtml(slide.body || "학습 내용을 입력해 주세요")}</p>`;
    const pages = slides.map((slide, index) => slide.art ? `<article style="padding:0;display:grid;place-items:center"><img style="width:100%;height:96vh;object-fit:contain" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(pageSvg(slide.art))}"></article>` : (palette || slide.layout === "reference")
      ? `<article class="reference ${slide.variant || ""}"><div class="reference-hero"><div class="kicker">학습 교안 · ${String(index + 1).padStart(2, "0")}</div><h1>${escapeHtml(slide.title || "제목을 입력해 주세요")}</h1><span class="reference-circle"></span></div><div class="reference-body">${printBody(slide)}<div class="reference-chips"><i></i><i></i><i></i></div></div></article>`
      : `<article class="${slide.layout}"><div class="kicker">학습 교안 · ${String(index + 1).padStart(2, "0")}</div><h1>${escapeHtml(slide.title || "제목을 입력해 주세요")}</h1><div class="line"></div>${printBody(slide)}</article>`).join("");
    let fontCss: string;
    try {
      const text = slides.map(slide => `${slide.title} ${slide.body} ${(slide.table || []).flat().join(" ")}`).join(" ") + "학습 교안 제목을 입력해 주세요";
      fontCss = await embeddedFontCss((courseFontWeight === null ? [400, 700] : [courseFontWeight]).map(weight => ({family:courseFont, weight, text})));
    } catch { win.close(); setPrintError("글꼴을 불러오지 못했어요. 다시 시도해 주세요."); return; }
    win.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>교안 미리보기</title><style>${fontCss}${courseFontWeight === null ? "" : `article :is(h1,p,span,div,th,td){font-weight:${courseFontWeight}!important}`}@page{size:landscape;margin:0}*{box-sizing:border-box}body{margin:0;font-family:${fontStack(courseFont)}}article{min-height:100vh;padding:7%;page-break-after:always;print-color-adjust:exact;-webkit-print-color-adjust:exact}article:last-child{page-break-after:auto}.kicker{font-size:15px;color:#246bfd;font-weight:700}h1{font-size:46px;margin:32px 0 24px;word-break:keep-all}.line{width:55px;height:5px;background:#246bfd;margin-bottom:35px}p{font-size:24px;line-height:1.7;white-space:pre-wrap;word-break:keep-all}.split{background:linear-gradient(90deg,#f4f7ff 36%,white 36%)}article.reference{padding:0}.reference-hero{position:relative;background:${palette?.background || "#6e9bf7"};color:${palette?.ink || "white"};padding:6% 7%;min-height:42vh}.reference-hero h1{position:relative;z-index:1;color:${palette?.ink || "white"};max-width:72%;font-size:54px}.reference-hero .kicker{color:${palette?.ink || "white"}}.reference-circle{position:absolute;right:8%;top:15%;width:120px;height:120px;border-radius:50%;background:${palette?.accent || "#f5cc55"}}.reference-body{padding:3% 7%}.reference-body p{font-size:22px;margin:0}.reference-chips{display:flex;gap:12px;margin-top:20px}.reference-chips i{width:54px;height:35px;border-radius:5px;background:${palette?.accent || "#f5cc55"}}.reference-chips i:nth-child(2){background:${palette?.background || "#6e9bf7"}}.reference-chips i:nth-child(3){background:#efeae4}.reference.cover,.reference.section{background:${palette?.background || "#6e9bf7"}}.reference.cover .reference-body,.reference.section .reference-body{background:${palette?.background || "#6e9bf7"};color:${palette?.ink || "white"}}table{border-collapse:collapse;width:100%;font-size:18px}th,td{border:1px solid #d4dbe5;text-align:left;padding:8px 12px}.reference.cover .reference-chips i:nth-child(2){background:white}h1,p,td,th{overflow-wrap:anywhere}h1{white-space:pre-wrap}</style></head><body>${pages}</body></html>`);
    win.document.close();
    await Promise.all(Array.from(win.document.images, image=>image.decode().catch(()=>undefined)));
    await win.document.fonts.ready;
    win.focus();
    win.print();
  };
  const takeHandoffSnapshot = () => ({ slides, currentId, courseFont, courseFontWeight, referenceIds, paletteReferenceId, instructions, exclusions });
  const restoreHandoffSnapshot = (snapshot: ReturnType<typeof takeHandoffSnapshot>) => {
    setRevision(n=>n+1);
    setUseTools(false);
    setSlides(snapshot.slides);
    setCurrentId(snapshot.currentId);
    setCourseFont(snapshot.courseFont);
    setCourseFontWeight(snapshot.courseFontWeight);
    setReferenceIds(snapshot.referenceIds);
    setPaletteReferenceId(snapshot.paletteReferenceId);
    setInstructions(snapshot.instructions);
    setExclusions(snapshot.exclusions);
  };
  return (
    <main className={`page-shell course-studio${workspace.expanded ? " workspace-expanded" : ""}`}>
      <div className="course-title-row">
      <span className="workspace-expanded-label">교안 작업 화면</span>
      <PageTitle title={stage === "preview" ? "교안 만들기" : stage === "progress" ? "교안 제작 상태" : "교안 검토 · 내용 수정"} subtitle={stage === "preview" ? "원고를 확인하고 제작 방식을 선택하세요. 참고 디자인과 작업 방향은 선택 사항입니다." : stage === "progress" ? "샘플 제작 흐름을 체험해 보세요." : "페이지를 선택하고 내용과 디자인을 수정하세요."} onBack={stage === "preview" ? onBack : () => setStage("preview")} />
        {stage === "preview" && <nav className="course-progress course-progress-top" aria-label="교안 제작 진행 단계">
          {([
            { key: "source", label: "교안", complete: Boolean(sourceFile || sampleSource) },
            { key: "reference", label: "참고", complete: referenceConfirmed && referenceIds.length > 0 },
            { key: "direction", label: "방향", complete: directionConfirmed },
          ] as const).map((step, index) => {
            const active = openSection === step.key;
            const status = active ? "현재 단계" : step.complete ? "완료" : "진행 전";
            return <button
              key={step.key}
              type="button"
              className={`course-progress-step ${step.complete ? "is-complete" : ""} ${active ? "is-current" : ""}`}
              aria-label={`${index + 1}단계 ${step.label}, ${status}`}
              aria-current={active ? "step" : undefined}
              onClick={() => { setCoursePanelOpen(true); setOpenSection(step.key); }}
            >
              <span className="course-progress-marker" aria-hidden="true">{step.complete ? <Check size={15}/> : index + 1}</span>
              <span>{step.label}</span>
              <small aria-hidden="true">{active ? "현재" : step.complete ? "완료" : "대기"}</small>
            </button>;
          })}
          <button type="button" className="course-progress-toggle" onClick={() => setCoursePanelOpen(value => !value)} aria-label={coursePanelOpen ? "도구 패널 접기" : "도구 패널 열기"} aria-expanded={coursePanelOpen}><span>{coursePanelOpen ? "접기" : "펼치기"}</span></button>
        </nav>}
        <WorkspaceExpandButton expanded={workspace.expanded} onChange={workspace.setExpanded} buttonRef={workspace.toggleRef}/>
      </div>
      <DesignHandoff kind="course" preparing={stage!=="review"}
        styleDraft={selectedReferences.some(asset=>referencePalette(asset)) ? ()=>{
          const choice = selectedReferences.find(asset=>asset.id===paletteReferenceId) ?? selectedReferences.find(asset=>referencePalette(asset));
          if(choice) setPaletteReferenceId(choice.id);
        } : undefined} takeSnapshot={takeHandoffSnapshot} restoreSnapshot={restoreHandoffSnapshot}
        enterEditor={() => { setManualStarted(true); setStage("review"); }}
        initialNotes={[instructions, exclusions && `제외할 점: ${exclusions}`].filter(Boolean).join("\n")}
        disabled={sourceBusy || stage === "progress"}>
      {nextButton => stage === "preview" ? <>
      <SampleNotice onClick={loadSample}/>
      <div className={`course-workspace course-editor-shell ${coursePanelOpen ? "" : "course-panel-collapsed"}`}>

        <section className="course-editor" aria-label="교안 편집" hidden={!coursePanelOpen}>
          <div className="brief-section">
            <button type="button" className="brief-trigger" aria-expanded={openSection === "source"} aria-controls="course-source" onClick={() => setOpenSection(openSection === "source" ? null : "source")}><span className="brief-number">01</span><span className="brief-trigger-copy"><strong>기획 교안</strong><small>{sampleSource ? "샘플 교안 · 고객 응대 기본" : sourceFile ? sourceFile.name : "원본 파일을 선택해 주세요"}</small></span><ChevronDown size={18}/></button>
            <div id="course-source" className="brief-content" hidden={openSection !== "source"}>
            <label
              className={`source-upload source-dropzone ${draggingSource ? "is-dragging" : ""}`}
              onDragEnter={event => {
                if (!event.dataTransfer.types.includes("Files")) return;
                event.preventDefault();
                sourceDragDepth.current++;
                setDraggingSource(true);
              }}
              onDragOver={event => {
                if (!event.dataTransfer.types.includes("Files")) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
              }}
              onDragLeave={() => {
                sourceDragDepth.current = Math.max(0, sourceDragDepth.current - 1);
                if (sourceDragDepth.current === 0) setDraggingSource(false);
              }}
              onDrop={event => {
                event.preventDefault();
                sourceDragDepth.current = 0;
                setDraggingSource(false);
                selectSourceFiles(event.dataTransfer.files);
              }}
            >
              <Upload size={18} aria-hidden="true"/>
              <span>{sourceFile || sampleSource ? "파일 다시 선택" : "교안 파일 선택"}</span>
              <small>{draggingSource ? "여기에 파일을 놓으세요" : "파일을 여기로 끌어다 놓을 수도 있어요"}</small>
              <input type="file" aria-label="교안 파일 선택" accept={COURSE_FILE_TYPES} onChange={event => {
                selectSourceFiles(event.currentTarget.files);
                event.currentTarget.value = "";
              }}/>
            </label>
            {sampleSource && <div className="sample-source"><strong>샘플 기획 내용</strong><p>고객 응대의 기본: 고객의 말을 끝까지 듣고 문의 내용을 정확히 확인한다. 고객 응대는 공감, 확인, 안내의 3단계로 진행한다.</p><small>사용 흐름을 보여주기 위한 예시 내용이며, 실제 업로드된 파일이 아닙니다.</small></div>}
            {sourceFile && <div className="source-file"><FileText size={16}/><span>{sourceFile.name}</span></div>}
            <p className="brief-hint">PPTX·PDF·DOCX·TXT · 최대 20MB<br/>텍스트만 가져옵니다. 그림과 원본 배치는 포함되지 않습니다.</p><p role="status" className="course-error">{sourceBusy ? "교안 내용을 읽는 중이에요…" : sourceError}</p>
            </div>
          </div>
          <div className="brief-section">
            <button type="button" className="brief-trigger" aria-expanded={openSection === "reference"} aria-controls="course-reference" onClick={() => setOpenSection(openSection === "reference" ? null : "reference")}><span className="brief-number">02</span><span className="brief-trigger-copy"><strong>레퍼런스 선택</strong><small>{referenceIds.length ? `${referenceIds.length}개 선택됨 · 최대 3개` : "선택 사항 · 최대 3개"}</small></span><ChevronDown size={18}/></button>
            {openSection !== "reference" && selectedReferences.length > 0 && <div className="reference-summary" aria-label="선택한 레퍼런스">{selectedReferences.map(asset => <div className="reference-summary-item" key={asset.id} title={asset.title}><div className="reference-image"><DesignThumbnail asset={asset}/></div><span>{asset.title}</span></div>)}</div>}
            <div id="course-reference" className="brief-content" hidden={openSection !== "reference"}><p>마음에 드는 디자인을 1~3개 선택해 주세요. <strong>{referenceIds.length} / 3개</strong></p>
            {!sampleSource && sourceFile && referenceIds.length === 0 && <p className="guide-caption">② 작업을 검색하고 아래에서 선택해 주세요.</p>}<label className={`reference-search ${!sampleSource && sourceFile && referenceIds.length === 0 ? "guide-focus" : ""}`}><Search size={17}/><span className="sr-only">레퍼런스 검색</span><input value={search} onChange={event => { setSearch(event.target.value); setReferencePage(0); }} placeholder="작업명 · 요청번호 · 자산 ID" /></label>
            {selectedReferences.length > 0 && <div className="selected-reference-list" aria-label="선택한 레퍼런스">{selectedReferences.map(asset => <div className="selected-reference" key={asset.id}><div className="reference-image"><DesignThumbnail asset={asset}/></div><div><strong>{asset.title}</strong><small>{asset.id} · {asset.type}{asset.device ? ` ${asset.device}` : ""} · {asset.version}</small></div><button type="button" aria-label={`${asset.title} 선택 해제`} onClick={() => { setReferenceConfirmed(false); setReferenceIds(ids => ids.filter(id => id !== asset.id)); }}><X size={16}/></button></div>)}</div>}
            <div className="reference-results">{visibleReferences.map(asset => { const selected = referenceIds.includes(asset.id); return <button type="button" className={`reference-choice ${selected ? "is-selected" : ""}`} key={asset.id} aria-pressed={selected} aria-label={`${asset.title}, ${asset.type}${asset.device ? ` ${asset.device}` : ""}, ${asset.id}`} title={`${asset.title} · ${asset.type}${asset.device ? ` ${asset.device}` : ""} · ${asset.id}`} disabled={!selected && referenceIds.length >= 3} onClick={() => { setReferenceConfirmed(false); setReferenceIds(ids => toggleReference(ids, asset.id)); }}><div className="reference-image"><DesignThumbnail asset={asset}/>{selected && <span className="reference-selected-badge">선택됨</span>}</div><span className="reference-card-info"><strong>{asset.title}</strong><small>{asset.type}{asset.device ? ` · ${asset.device}` : ""}</small></span></button>})}{matches.length === 0 && <p>일치하는 작업이 없어요. 다른 검색어를 입력해 주세요.</p>}</div>
            {matches.length > 4 && <div className="reference-pager"><button type="button" disabled={referencePage === 0} onClick={() => setReferencePage(page => page - 1)}>이전</button><span>{referencePage + 1} / {Math.ceil(matches.length / 4)}</span><button type="button" disabled={(referencePage + 1) * 4 >= matches.length} onClick={() => setReferencePage(page => page + 1)}>다음</button></div>}
            {referenceIds.length === 3 && <p className="brief-hint" role="status">최대 3개까지 선택할 수 있어요. 다른 작업을 선택하려면 기존 선택을 해제해 주세요.</p>}
            <p className="brief-hint">원본 이미지가 없는 작업은 샘플 그래픽으로 표시됩니다. 현재 ID는 임시 식별자이며, 요청번호는 여러 작업에 공통으로 쓰일 수 있어요.</p>
            <button type="button" className={`brief-done ${!sampleSource && referenceIds.length > 0 ? "guide-focus" : ""}`} disabled={referenceIds.length === 0} onClick={() => { setReferenceConfirmed(true); setOpenSection("direction"); }}>선택 완료</button>
            </div>
          </div>
          <div className="brief-section">
            <button type="button" className="brief-trigger" aria-expanded={openSection === "direction"} aria-controls="course-direction" onClick={() => setOpenSection(openSection === "direction" ? null : "direction")}><span className="brief-number">03</span><span className="brief-trigger-copy"><strong>제작 방향</strong><small>{instructions || exclusions ? "작성한 내용을 확인하거나 수정하기" : "선택 사항 · 반영할 점과 제외할 점"}</small></span><ChevronDown size={18}/></button>
            <div id="course-direction" className="brief-content" hidden={openSection !== "direction"}><p>참고할 요소와 적용하지 않을 요소를 짧고 구체적으로 적어 주세요.</p>
            {!sampleSource && sourceFile && referenceIds.length > 0 && !instructions.trim() && <p className="guide-caption">③ 반영할 점을 적고 작성 완료를 눌러 주세요.</p>}<label className="course-field">반영할 점<textarea className={!sampleSource && sourceFile && referenceIds.length > 0 && !instructions.trim() ? "guide-focus" : ""} rows={2} value={instructions} onChange={event => { setDirectionConfirmed(false); setInstructions(event.target.value); }} placeholder="예: 레퍼런스의 컬러 구성을 참고하고, 제목은 더 굵고 크게 만들어 주세요." maxLength={1000}/></label>
            <label className="course-field">제외할 점 <span className="optional-label">선택</span><textarea rows={2} value={exclusions} onChange={event => { setDirectionConfirmed(false); setExclusions(event.target.value); }} placeholder="예: 파란색, 장식 아이콘, 지나치게 긴 문장은 제외해 주세요." maxLength={1000}/></label>
            <div className="prompt-example"><strong>이렇게 적으면 좋아요</strong><p>“레퍼런스의 차분한 컬러와 여백을 참고해 주세요. 제목은 더 굵게 하고, 파란색과 장식 아이콘은 제외해 주세요.”</p></div>
            <button type="button" className={`brief-done ${!sampleSource && instructions.trim() ? "guide-focus" : ""}`} onClick={() => { setDirectionConfirmed(true); setOpenSection(null); }}>작성 완료</button>
            </div>
          </div>
          <div style={{marginTop:14}}>{nextButton}</div>
        </section>
        <section className="course-design-stage" aria-label="디자인 방향 미리보기">
          <div className="course-panel-heading"><div><span className="course-overline">디자인 방향</span><h2>미리보기</h2></div><div className="editor-heading-actions course-preview-actions">{fontPicker}{palettePicker}<EditorGuide guideId="course-preview" steps={COURSE_PREVIEW_GUIDE} active={visible && stage === "preview"}/><span className="course-preview-label">{samplePreview ? "샘플 예시 · 16:9" : "16:9"}</span></div></div>
          <div className="course-preview-panel">
            {manualStarted || palette ? slidePreview(false) : <div className="course-preview-empty"><FileText size={28}/><strong>디자인 예시가 여기에 표시됩니다</strong><p>샘플로 표지·목차·본문을 확인해 보세요.</p></div>}
          </div>
          {sourceFile && slides.length > 1 && <div className="course-slide-list sample-slides" aria-label="가져온 교안 페이지">
            <button type="button" disabled={current.id === slides[0].id} onClick={() => setCurrentId(slides[slides.indexOf(current) - 1].id)}>이전</button>
            <span aria-live="polite">{slides.indexOf(current) + 1} / {slides.length}페이지</span>
            <button type="button" disabled={current.id === slides[slides.length - 1].id} onClick={() => setCurrentId(slides[slides.indexOf(current) + 1].id)}>다음</button>
          </div>}
          {samplePreview ? <>
            <div className="course-slide-list sample-slides" aria-label="샘플 디자인 페이지">{slides.filter(slide => slide.id < 0).map((slide, index) => <button key={slide.id} type="button" className={slide.id === current.id ? "active" : ""} aria-pressed={slide.id === current.id} onClick={() => setCurrentId(slide.id)}>{slideTemplates.find(template => template.variant === slide.variant)?.label ?? `${index + 1}페이지`}</button>)}</div>
            <div className="stage-action"><p>미리 제작한 5장 예시입니다. 변경한 요청으로 자동 생성되지는 않아요.</p><button type="button" className="btn" onClick={() => { if (sampleJob.status === "idle") onStartSample?.(); setStage(onStartSample ? "progress" : "review"); }}>샘플 제작 과정 보기</button></div>
          </> : <div className="stage-action"><p>{sourceFile ? `교안 ${slides.length}페이지 · 텍스트 가져옴` : "원고를 불러오거나 기본 교안으로 시작하세요."}</p>{!coursePanelOpen && nextButton}</div>}
        </section>
      </div>
      </> : stage === "progress" ? <>
        <div className="course-notice"><FileText size={18}/><span>실제 AI 생성이 아닌 샘플 체험입니다. 다른 메뉴로 이동해도 브라우저 탭을 열어둔 동안 상태가 이어져요. 새로고침하면 초기화됩니다.</span></div>
        <section className="sample-progress" aria-live="polite">
          <div className="progress-tag">샘플 교안 · 고객 응대의 기본</div>
          <h2>{sampleJob.status === "complete" ? "샘플 교안이 준비됐어요" : "샘플 제작 과정을 보여드리고 있어요"}</h2>
          <p>{sampleJob.status === "complete" ? "미리 준비된 5장의 예시를 확인하고 내용을 수정할 수 있어요." : "체험을 위해 약 8초 동안 진행 상태를 보여드립니다."}</p>
          <div className="progress-track" role="progressbar" aria-label="샘플 진행률" aria-valuemin={0} aria-valuemax={SAMPLE_PAGE_COUNT} aria-valuenow={sampleJob.progress}><span style={{width: `${(sampleJob.progress / SAMPLE_PAGE_COUNT) * 100}%`}}/></div>
          <div className="progress-caption"><strong>{sampleJob.progress} / {SAMPLE_PAGE_COUNT}페이지</strong><span>{sampleJob.status === "complete" ? "샘플 준비 완료" : "샘플 체험 중"}</span></div>
          <div className="progress-actions">{sampleJob.status === "complete" ? <button type="button" className="btn btn-primary" onClick={() => setStage("review")}>교안 확인하기</button> : <p>다른 메뉴로 이동하면 완료 시 알림이 표시됩니다.</p>}<button type="button" className="btn" onClick={() => setStage("preview")}>디자인 확인으로 돌아가기</button></div>
        </section>
      </> : rich ? <>
        <div className="review-stage-bar" style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
          <button type="button" className="review-back" onClick={()=>setStage("preview")}>← 제작 설정</button>
          <select aria-label="편집할 교안 페이지" value={current.id} onChange={e=>setCurrentId(Number(e.target.value))} style={{maxWidth:"36%",padding:8}}>
            {slides.map((item,i)=><option key={item.id} value={item.id}>{i+1} / {slides.length} · {item.art?.objects.find(o=>o.id==="course-title")?.text || item.title || "빈 페이지"}</option>)}
          </select>
          <select aria-label="교안 페이지 추가" value="" onChange={e=>addSlide(e.target.value as SlideVariant)} style={{padding:8}}>
            <option value="" disabled>＋ 페이지 추가</option>
            {slideTemplates.map(t=><option key={t.variant} value={t.variant}>{t.label}</option>)}
          </select>
          <button type="button" className="btn" onClick={removeSlide} disabled={slides.length===1}>페이지 삭제</button>
          <button type="button" className="btn" onClick={print}>전체 교안 인쇄 · PDF 저장</button>
        </div>
        <small role="status">{printError || "도구창의 내보내기는 현재 페이지만 저장합니다. 전체 교안은 상단에서 저장하세요."}</small>
        <DesignMakerView key={revision+"-"+current.id} initialStage="edit" visible={visible} allAssets={allAssets}
          pageArt={current.art ?? makeArt(current,palette)} onArtChange={art=>update({art})} onBack={()=>setStage("preview")}/>
      </> : <>
        {palettePicker}
        <div className="review-stage-bar"><button type="button" className="review-back" onClick={() => setStage("preview")}><ArrowLeft size={16}/> 디자인 확인으로 돌아가기</button><span>수정한 내용은 이 화면을 오가도 유지됩니다.</span></div>
        <div className="course-notice"><FileText size={18}/><span>{samplePreview ? "미리 제작한 샘플 5장입니다. 실제 전체 교안 자동 생성은 아직 연결되지 않았어요." : sourceFile ? "가져온 교안의 제목과 본문을 편집할 수 있어요." : "기본 교안을 직접 편집하는 화면입니다."}</span></div>
        <div className="course-review">
          <aside className="review-pages" aria-label="교안 페이지"><h2>페이지 <span>{slides.length}</span></h2><div className="review-pages-list">{slides.map((slide, index) => <button key={slide.id} type="button" className={slide.id === current.id ? "active" : ""} aria-pressed={slide.id === current.id} onClick={() => setCurrentId(slide.id)}><div className="review-thumb"><CourseSlidePreview slide={slide} pageNumber={index + 1} palette={palette}/></div><span className="review-page-label"><small>{String(index + 1).padStart(2, "0")}</small><strong>{slide.title || "새 페이지"}</strong></span></button>)}</div><button type="button" className="review-add" aria-expanded={showTemplates} aria-controls="page-template-picker" onClick={() => setShowTemplates(open => !open)}><Plus size={16}/> 페이지 추가</button>{showTemplates && <div className="page-template-picker" id="page-template-picker"><p>추가할 페이지를 선택하세요</p>{slideTemplates.map(template => <button type="button" key={template.variant} onClick={() => addSlide(template.variant)}><span className={`page-template-mark mark-${template.variant}`} aria-hidden="true"/><span><strong>{template.label}</strong><small>{template.description}</small></span></button>)}</div>}</aside>
          <section className="review-work" aria-label="페이지 내용 편집"><div className="review-topline"><div><strong>{slides.findIndex(s => s.id === current.id) + 1}페이지</strong><span>제목·내용이나 표의 셀을 눌러 수정하세요</span></div><div className="editor-heading-actions"><button type="button" className="btn" onClick={()=>setUseTools(true)}>디자인 도구 열기</button>{fontPicker}<EditorGuide guideId="course-review" steps={COURSE_REVIEW_GUIDE} active={visible && stage === "review"}/><button type="button" className="course-remove" onClick={removeSlide} disabled={slides.length === 1}><Trash2 size={15}/> 페이지 삭제</button></div></div>{current.variant === "table" && <div className="course-table-settings" aria-label="표 배경 설정">{([ ["머리글", "tableHeaderColor", "tableHeaderOpacity", "#EEF4FF", 1], ["본문", "tableBodyColor", "tableBodyOpacity", "#FFFFFF", 1] ] as const).map(([name, colorKey, opacityKey, defaultColor, defaultOpacity]) => <div className="course-table-fill" key={name}><label>{name} 배경<input type="color" aria-label={`표 ${name} 배경색`} value={current[colorKey] || defaultColor} onChange={event => update({[colorKey]:event.target.value, [opacityKey]: current[opacityKey] ?? 1})}/></label><label>{name} 투명도 <strong>{Math.round((1 - (current[opacityKey] ?? defaultOpacity)) * 100)}%</strong><input type="range" aria-label={`표 ${name} 배경 투명도`} min="0" max="100" value={Math.round((1 - (current[opacityKey] ?? defaultOpacity)) * 100)} onChange={event => update({[opacityKey]:1 - Number(event.target.value) / 100})}/></label></div>)}</div>}<div className="review-canvas">{slidePreview(true)}</div><div className="review-actions"><p>수정한 내용은 새로고침하면 사라집니다.</p><button type="button" className="btn btn-primary" onClick={print}><Printer size={16}/> 인쇄 · PDF 저장</button></div><p role="status" className="course-error">{printError}</p></section>
        </div>
      </>}
      </DesignHandoff>
    </main>
  );
}

