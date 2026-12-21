import { DesignHandoff } from "../components/DesignHandoff";
import { useExpandedWorkspace, WorkspaceExpandButton } from "../components/WorkspaceExpand";
import { ColorPicker } from "../components/ColorPicker";
import { rememberColor, parseRecentColors, RECENT_COLOR_STORAGE_KEY } from "../lib/recentColors";
import { FONT_OPTIONS, fontStack, embeddedFontCss, fontWeights, nearestFontWeight, WEIGHT_LABELS } from "../lib/fonts";
import { PROJECT_LIMIT, readDesignProject } from "../lib/designProject";
import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Circle, Download, FlipHorizontal2, ImagePlus, Layers, Settings2, Square, Trash2, Type, Copy, Lock, Unlock, MoreHorizontal, Sparkles, Undo2, Redo2, History, BarChart3, RotateCw, Image as ImageIcon } from "lucide-react";
import { PageTitle } from "../components/Chrome";
import { DesignThumbnail } from "../components/DesignThumbnail";
import { SampleNotice } from "../components/SampleNotice";
import { EditorGuide } from "../components/EditorGuide";
import { ImageLayerSplitter, SplitPart } from "../components/ImageLayerSplitter";
import { DesignAsset } from "../types";
import { jpegToPdf } from "../lib/designExport";
import { clampNumber, DesignObject, renderDesignSvg, resizeDesign, shapePath, snapPosition, rectanglePath, defaultShapeSize, renderChartContent, ShapeKind, textLineOffset, scaleObjectFromCenter, rotationHandleSide, renderImageContent, textAlignment, gradientDefinition, GRADIENT_MAX_COLORS, nextGradientStop } from "../lib/designEditor";

function SpacingInput({ label, unit, value, min, max, step, onChange, sidebar = false }: { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; sidebar?: boolean }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = () => {
    if (draft.trim() === "" || !Number.isFinite(Number(draft))) { setDraft(String(value)); return; }
    const next = clampNumber(Number(draft), min, max);
    setDraft(String(next)); if (next !== value) onChange(next);
  };
  return <label className={sidebar ? "maker-number maker-spacing" : "maker-spacing"}>{label}<span><input type="text" inputMode="decimal" role="spinbutton" aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-label={`${sidebar ? "요소 편집 " : ""}${label} (${unit})`} value={draft} onChange={event => { const text = event.target.value; setDraft(text); if (!text.trim() || /\.$/.test(text)) return; const next = Number(text); if (Number.isFinite(next) && next >= min && next <= max) onChange(next); }} onBlur={commit} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); const next = clampNumber(value + (event.key === "ArrowUp" ? step : -step), min, max); setDraft(String(next)); if (next !== value) onChange(next); } }}/><small>{unit}</small></span></label>;
}

function TransparencyControl({label, opacity, onChange}: {label: string; opacity: number; onChange: (value: number) => void}) {
  const transparency = Math.round((1 - opacity) * 100);
  return <label className="maker-transparency"><span>{label}<strong>{transparency}%</strong></span><input type="range" aria-label={label} min="0" max="100" step="1" value={transparency} onChange={event => onChange(1 - Number(event.target.value) / 100)}/><small>0% 불투명 · 100% 투명</small></label>;
}

function pixelLight(r:number, g:number, b:number) {
  const linear = (byte:number) => {
    const c = byte/255;
    return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  };
  return .2126*linear(r) + .7152*linear(g) + .0722*linear(b);
}

function readableInk(color:string, light:number) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const rgb = parseInt(color.slice(1),16);
  const ink = pixelLight(rgb>>16,(rgb>>8)&255,rgb&255);
  const contrast = (Math.max(light,ink)+.05)/(Math.min(light,ink)+.05);
  if (contrast >= 4.5) return color;
  return light < Math.sqrt(.0525)-.05 ? "#ffffff" : "#000000";
}

type DesignSnapshot = { objects: DesignObject[]; width: number; height: number; background: string; backgroundOpacity: number; backgroundImage: string | undefined; label: string };
export type SlideArt = Omit<DesignSnapshot, "label">;
type Props = { pageArt?: SlideArt; onArtChange?: (value: SlideArt) => void; allAssets: DesignAsset[]; onBack: () => void; requestedReferenceId?: string; openDesignRequest?: number; initialStage?: "brief" | "edit"; visible?: boolean };
const DESIGN_BRIEF_GUIDE = [
  { title: "작업 크기 정하기", description: "왼쪽 ‘요청’에서 가로와 세로 크기를 정하고 적용해 주세요." },
  { title: "레퍼런스와 요청 입력", description: "아카이브 작업을 고른 뒤 반영할 점과 제외할 점을 적어 보세요." },
  { title: "샘플로 먼저 살펴보기", description: "샘플로 전후를 비교하고 상세 수정 화면으로 넘어갈 수 있어요. AI 자동 생성은 준비 중입니다." },
];
const DESIGN_EDIT_GUIDE = [
  { title: "요소 추가하기", description: "왼쪽 ‘요소’에서 텍스트·도형·이미지를 추가할 수 있어요." },
  { title: "선택하고 수정하기", description: "작업 화면에서 요소를 누르면 편집 패널이 열려요. 끌어서 위치를 바꿀 수도 있습니다." },
  { title: "이미지로 저장하기", description: "완성한 화면은 PNG·JPG·PDF로 저장하세요. 편집 내용은 새로고침하면 초기화됩니다." },
];
const COURSE_EDIT_GUIDE = [
  { title:"페이지 선택", description:"상단에서 슬라이드를 선택하고 페이지 추가와 삭제를 관리하세요." },
  ...DESIGN_EDIT_GUIDE.slice(0,2),
  { title:"저장 범위 선택", description:"내 작업 · 저장에서 교안을 보관하세요. 전체 인쇄·PDF는 교안 전체를, 현재 페이지 저장은 한 장만 내보냅니다." },
];
const INITIAL: DesignObject[] = [
  { id: "shape-1", kind: "rect", x: 600, y: 337, width: 1100, height: 575, rotation: 0, flipped: false, color: "#ffffff" },
  { id: "shape-2", kind: "circle", x: 925, y: 200, width: 200, height: 200, rotation: 0, flipped: false, color: "#A9D3FF" },
  { id: "text-1", kind: "text", x: 475, y: 265, width: 640, height: 170, rotation: 0, flipped: false, color: "#191919", text: "새로운 배움의 시작", fontSize: 60, fontWeight: 800 },
  { id: "text-2", kind: "text", x: 475, y: 405, width: 580, height: 80, rotation: 0, flipped: false, color: "#555555", text: "내용을 선택해 자유롭게 수정해 보세요", fontSize: 28, fontWeight: 400 },
];
const SAMPLE: DesignObject[] = [
  { id: "sample-band", kind: "rect", x: 600, y: 556, width: 1200, height: 238, rotation: 0, flipped: false, color: "#ffffff" },
  { id: "sample-circle", kind: "circle", x: 1005, y: 155, width: 180, height: 180, rotation: 0, flipped: false, color: "#FFE59A" },
  { id: "sample-title", kind: "text", x: 435, y: 220, width: 720, height: 130, rotation: 0, flipped: false, color: "#ffffff", text: "새로운 배움의 시작", fontSize: 64, fontWeight: 800 },
  { id: "sample-body", kind: "text", x: 435, y: 330, width: 700, height: 80, rotation: 0, flipped: false, color: "#ffffff", text: "일상에 필요한 실무를 한 걸음씩", fontSize: 30, fontWeight: 400 },
  { id: "sample-caption", kind: "text", x: 395, y: 550, width: 620, height: 70, rotation: 0, flipped: false, color: "#191919", text: "나를 위한 새로운 학습을 만나보세요", fontSize: 26, fontWeight: 600 },
];
const SAMPLE_TEXT = SAMPLE.filter(object => object.kind === "text").map(object => ({ ...object, color: "#191919" }));
export const makeDesignSample = (width: number, height: number) => resizeDesign(SAMPLE.map(item => ({ ...item })), 1200, 675, width, height);
export const makeDesignSampleOriginal = (width: number, height: number) => resizeDesign(SAMPLE_TEXT.map(item => ({ ...item })), 1200, 675, width, height);
const SHAPES = [{ kind: "rect", name: "사각형", symbol: "■" }, { kind: "circle", name: "원형", symbol: "●" }, { kind: "flower", name: "꽃", symbol: "✿" }, { kind: "star", name: "별", symbol: "★" }, { kind: "triangle", name: "삼각형", symbol: "▲" }, { kind: "hexagon", name: "육각형", symbol: "⬢" }, { kind: "heart", name: "하트", symbol: "♥" }] as const;
const objectName = (object: DesignObject) => object.kind === "text" ? (object.text || "텍스트").split("\n")[0].slice(0, 20) : object.kind === "image" ? "업로드 이미지" : object.kind === "chart" ? "차트" : SHAPES.find(shape => shape.kind === object.kind)?.name || "도형";

export function DesignMakerView({ pageArt, onArtChange, allAssets, onBack, requestedReferenceId, openDesignRequest = 0, initialStage = "brief", visible = true }: Props) {
  const workspace = useExpandedWorkspace(visible);
  const [width, setWidth] = useState(pageArt?.width ?? 1200);
  const [height, setHeight] = useState(pageArt?.height ?? 675);
  const [draftWidth, setDraftWidth] = useState(String(width));
  const [draftHeight, setDraftHeight] = useState(String(height));
  const [background, setBackground] = useState(pageArt?.background ?? "#F7F3EF");
  const [backgroundOpacity, setBackgroundOpacity] = useState(pageArt?.backgroundOpacity ?? 1);
  const [backgroundImage, setBackgroundImage] = useState<string | undefined>(pageArt?.backgroundImage);
  const [backgroundImageBusy, setBackgroundImageBusy] = useState(false);
  const backgroundRequest = useRef(0);
  useEffect(() => () => { backgroundRequest.current++; }, []);
  const [recentColors, setRecentColors] = useState<string[]>(() => { try { return typeof window === "undefined" ? [] : parseRecentColors(window.localStorage.getItem(RECENT_COLOR_STORAGE_KEY)); } catch { return []; } });
  const rememberUsedColor = (color: string) => setRecentColors(current => rememberColor(current, color));
  useEffect(() => { try { window.localStorage.setItem(RECENT_COLOR_STORAGE_KEY, JSON.stringify(recentColors)); } catch { /* Browser storage may be disabled; keep this session usable. */ } }, [recentColors]);
  const [objects, setObjects] = useState<DesignObject[]>(pageArt?.objects ?? INITIAL.map(item => ({ ...item })));
  const [selectedId, setSelectedId] = useState<string | null>(pageArt ? objects.find(o=>o.kind==="text")?.id ?? null : "text-1");
  const [textGuideColors, setTextGuideColors] = useState<Map<string, "#fff" | "#191919">>(() => new Map());
  const previousTextGuideColors = useRef<Map<string, "#fff" | "#191919">>(new Map());
  const [dismissedTextGuides, setDismissedTextGuides] = useState<Set<string>>(() => new Set());
  const dismissTextGuide = (id: string) => setDismissedTextGuides(current => current.has(id) ? current : new Set([...current, id]));
  const [referenceId, setReferenceId] = useState("");
  const [referenceSearch, setReferenceSearch] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const projectInput = useRef<HTMLInputElement>(null);
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const [stage, setStage] = useState<"brief" | "edit">(initialStage);
  const [sampleMode, setSampleMode] = useState(false);
  const [comparison, setComparison] = useState<"before" | "after">("after");
  const [positive, setPositive] = useState("");
  const [negative, setNegative] = useState("");
  const [guideStep, setGuideStep] = useState(0);
  const [toolPanel, setToolPanel] = useState<"settings" | "add" | "chart" | "background" | "properties" | null>("add");
  const [briefPanelOpen, setBriefPanelOpen] = useState(true);
  const priorDraft = useRef<{ objects: DesignObject[]; background: string; backgroundOpacity: number; backgroundImage?: string; referenceId: string; referenceSearch: string; positive: string; negative: string; selectedId: string | null; width: number; height: number; draftWidth: string; draftHeight: string } | null>(null);
  const nextId = useRef(3);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const resizeDrag = useRef<{ id: string; cx: number; cy: number; startDistance: number; initial: DesignObject } | null>(null);
  const rotateDrag = useRef<{ id: string; cx: number; cy: number; angle: number; rotation: number } | null>(null);
  const cropStart = useRef<{ x: number; y: number } | null>(null);
  const [cropId, setCropId] = useState<string | null>(null);
  const [splitId, setSplitId] = useState<string | null>(null);
  const [cropBox, setCropBox] = useState({ x: 0, y: 0, w: 1, h: 1 });
  const [cropError, setCropError] = useState("");
  const [objectMenu, setObjectMenu] = useState<"more" | "fonts" | "rotate" | null>(null);
  const [clipboard, setClipboard] = useState<DesignObject | null>(null);
  const [styleClipboard, setStyleClipboard] = useState<DesignObject | null>(null);
  const [cornersLinked, setCornersLinked] = useState(true);
  const [showRelated, setShowRelated] = useState(false);
  const [relatedSearch, setRelatedSearch] = useState("");
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [guides, setGuides] = useState<{x: number | null; y: number | null}>({x: null, y: null});
  const [sizeReference, setSizeReference] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [, refreshHistory] = useState(0);
  const history = useRef<DesignSnapshot[]>([{ objects, width, height, background, backgroundOpacity, backgroundImage, label: "처음 상태" }]);
  const historyIndex = useRef(0);
  const historyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentSnapshot = useRef({ objects, width, height, background, backgroundOpacity, backgroundImage });
  currentSnapshot.current = { objects, width, height, background, backgroundOpacity, backgroundImage };
  const recordHistory = () => {
    if (historyTimer.current) { clearTimeout(historyTimer.current); historyTimer.current = null; }
    const next = currentSnapshot.current, previous = history.current[historyIndex.current];
    if (next.objects === previous.objects && next.width === previous.width && next.height === previous.height && next.background === previous.background && next.backgroundOpacity === previous.backgroundOpacity && next.backgroundImage === previous.backgroundImage) return;
    const label = next.objects.length < previous.objects.length ? "개체 삭제" : next.objects.length > previous.objects.length ? "개체 추가" : next.width !== previous.width || next.height !== previous.height ? "작업 크기 변경" : (next.background !== previous.background || next.backgroundOpacity !== previous.backgroundOpacity || next.backgroundImage !== previous.backgroundImage) ? "배경 변경" : "개체 편집";
    const items = [...history.current.slice(0, historyIndex.current + 1), { ...next, label }].slice(-40);
    history.current = items; historyIndex.current = items.length - 1; refreshHistory(value => value + 1);
  };
  const goToHistory = (index: number) => {
    if (historyTimer.current) { clearTimeout(historyTimer.current); historyTimer.current = null; }
    const item = history.current[index]; if (!item) return;
    historyIndex.current = index; currentSnapshot.current = item;
    setObjects(item.objects); setWidth(item.width); setHeight(item.height); setDraftWidth(String(item.width)); setDraftHeight(String(item.height)); setBackground(item.background); setBackgroundOpacity(item.backgroundOpacity); setBackgroundImage(item.backgroundImage);
    setSelectedId(previous => item.objects.some(object => object.id === previous) ? previous : null); setObjectMenu(null); refreshHistory(value => value + 1);
  };
  const undo = () => { recordHistory(); if (historyIndex.current > 0) goToHistory(historyIndex.current - 1); };
  const redo = () => { recordHistory(); if (historyIndex.current < history.current.length - 1) goToHistory(historyIndex.current + 1); };
  useEffect(() => {
    const capture = () => { if (drag.current || resizeDrag.current || rotateDrag.current) { historyTimer.current = setTimeout(capture, 350); return; } recordHistory(); };
    historyTimer.current = setTimeout(capture, 350);
    return () => { if (historyTimer.current) clearTimeout(historyTimer.current); historyTimer.current = null; };
  }, [objects, width, height, background, backgroundOpacity, backgroundImage]);
  // A manual ink choice lasts until the background beneath that text changes.
  const manualInk = useRef(new Map<string,number | undefined>());
  const lastLight = useRef(new Map<string,number>());
  useEffect(() => { setDismissedTextGuides(new Set()); }, [background, backgroundOpacity, backgroundImage]);
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const textObjects = objects.map((object, index) => ({ object, index })).filter(({ object }) => object.kind === "text");
      if (!textObjects.length) { previousTextGuideColors.current = new Map(); setTextGuideColors(new Map()); return; }
      const lights = new Map<string,number>();
      void Promise.all(textObjects.map(({ object, index }) => new Promise<[string, "#fff" | "#191919"] | null>(resolve => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 256 / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) { resolve(null); return; }
        const svg = renderDesignSvg(width, height, background, objects.slice(0, index).filter(item => item.kind !== "text"), backgroundOpacity, backgroundImage);
        const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        const image = new Image();
        image.onload = () => {
          try {
            context.fillStyle = "#f6f6f6"; context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const angle = object.rotation * Math.PI / 180;
            const points = [[0, 0], [-.3, -.25], [.3, -.25], [-.3, .25], [.3, .25]];
            const samples:number[] = [];
            for (const [dx, dy] of points) {
              const x = object.x + dx * object.width * Math.cos(angle) - dy * object.height * Math.sin(angle);
              const y = object.y + dx * object.width * Math.sin(angle) + dy * object.height * Math.cos(angle);
              if (x < 0 || x >= width || y < 0 || y >= height) continue;
              const pixel = context.getImageData(Math.min(canvas.width - 1, Math.floor(x / width * canvas.width)), Math.min(canvas.height - 1, Math.floor(y / height * canvas.height)), 1, 1).data;
              samples.push(pixelLight(pixel[0],pixel[1],pixel[2]));
            }
            if (!samples.length) { resolve(null); return; }
            const light = samples.sort((a,b)=>a-b)[Math.floor(samples.length/2)];
            lights.set(object.id,light);
            resolve([object.id,light < .179 ? "#fff" : "#191919"]);
          } catch { resolve(null); } finally { URL.revokeObjectURL(url); }
        };
        image.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
        image.src = url;
      }))).then(entries => {
        if (cancelled) return;
        const colors = new Map(entries.filter((entry): entry is [string, "#fff" | "#191919"] => entry !== null));
        const previous = previousTextGuideColors.current;
        const changed = new Set([...colors].filter(([id, color]) => previous.has(id) && previous.get(id) !== color).map(([id]) => id));
        previousTextGuideColors.current = colors;
        if (changed.size) setDismissedTextGuides(current => new Set([...current].filter(id => !changed.has(id))));
        setTextGuideColors(colors);
        lastLight.current = lights;
        const next = objects.map(object => {
          const light = lights.get(object.id);
          if (object.kind !== "text" || object.locked || light === undefined) return object;
          if (manualInk.current.has(object.id)) {
            const original = manualInk.current.get(object.id) ?? light;
            if (Math.abs(original-light)<.001) {
              manualInk.current.set(object.id,original);
              return object;
            }
            manualInk.current.delete(object.id);
          }
          const color = readableInk(object.color,light);
          return color === object.color ? object : {...object,color};
        });
        if (next.some((item,i)=>item!==objects[i])) {
          setObjects(current=>current===objects ? next : current);
        }
      });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [objects, width, height, background, backgroundOpacity, backgroundImage]);
  const selected = objects.find(object => object.id === selectedId);
  const cropTarget = objects.find(object => object.id === cropId);
  const splitTarget = objects.find(object => object.id === splitId && object.kind === "image");
  useEffect(() => { setShowRelated(selected?.kind === "image"); setRelatedSearch(""); }, [selectedId]);
  useEffect(() => { if (openDesignRequest && requestedReferenceId) setReferenceId(requestedReferenceId); }, [openDesignRequest, requestedReferenceId]);
  const reference = allAssets.find(asset => asset.id === referenceId);
  const search = referenceSearch.trim().toLowerCase();
  const filtered = allAssets.filter(asset => !search || [asset.id, asset.title, asset.project, asset.requestNo || ""].some(v => v.toLowerCase().includes(search))).slice(0, 30);
  const loadSample = () => {
    if ((sampleMode || positive || negative || referenceId || backgroundOpacity !== 1 || backgroundImage || objects.some((object, index) => JSON.stringify(object) !== JSON.stringify(INITIAL[index])) || objects.length !== INITIAL.length) && !window.confirm("현재 작업이 샘플로 바뀝니다. 계속할까요?")) return;
    if (!sampleMode) priorDraft.current = { objects: objects.map(object => ({ ...object })), background, backgroundOpacity, backgroundImage, referenceId, referenceSearch, positive, negative, selectedId, width, height, draftWidth, draftHeight };
    setObjects(makeDesignSample(width, height));
    setBackground("#6E9BF7"); setBackgroundOpacity(1); setBackgroundImage(undefined); backgroundRequest.current++; setBackgroundImageBusy(false);
    setReferenceId(allAssets.find(asset => asset.id === "asset-1")?.id || "");
    setReferenceSearch("");
    setPositive("레퍼런스의 파란 배경과 굵은 흰색 제목을 참고하고, 노란 원형 포인트를 넣어 주세요.");
    setNegative("사진과 복잡한 장식, 강한 그라데이션은 제외해 주세요.");
    setSelectedId(null); setSampleMode(true); setComparison("before"); setStage("brief"); setMessage("");
  };
  const exitSample = () => {
    if (!window.confirm("샘플에서 수정한 내용은 사라지고, 샘플을 열기 전 작업으로 돌아갑니다. 계속할까요?")) return;
    const previous = priorDraft.current;
    if (previous) {
      setObjects(previous.objects); setBackground(previous.background); setBackgroundOpacity(previous.backgroundOpacity); setBackgroundImage(previous.backgroundImage); setReferenceId(previous.referenceId); setReferenceSearch(previous.referenceSearch); setPositive(previous.positive); setNegative(previous.negative); setSelectedId(previous.selectedId);
      setWidth(previous.width); setHeight(previous.height); setDraftWidth(previous.draftWidth); setDraftHeight(previous.draftHeight);
    }
    priorDraft.current = null; setSampleMode(false); setComparison("after"); setStage("brief"); setMessage("");
  };
  const beforeObjects = makeDesignSampleOriginal(width, height);
  const change = (patch: Partial<DesignObject>) => {
    if (selected?.kind==="text" && !selected.locked && patch.color) {
      manualInk.current.set(selected.id,lastLight.current.get(selected.id));
    }
    setObjects(current => current.map(object => object.id === selectedId && !object.locked ? { ...object, ...patch, ...(object.kind === "chart" && patch.color && !patch.chartData ? { chartData: object.chartData?.map(row => ({ ...row, color: patch.color })) } : {}) } : object));
  };
  const pasteObject = (source: DesignObject) => {
    const id = `added-${nextId.current++}`;
    setObjects(current => [...current, { ...source, id, locked: false, x: Math.min(width, source.x + 24), y: Math.min(height, source.y + 24) }]);
    setSelectedId(id); setObjectMenu(null); setToolPanel("properties");
  };
  const toggleLock = () => { if (!selected) return; setObjects(current => current.map(object => object.id === selected.id ? { ...object, locked: !object.locked } : object)); setObjectMenu(null); };
  const deleteObject = () => { if (!selected || selected.locked) return; recordHistory(); setObjects(current => current.filter(object => object.id !== selected.id)); setSelectedId(null); setObjectMenu(null); setMessage("개체를 삭제했어요. 되돌리기로 복원할 수 있어요."); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!visible || stage !== "edit" || cropId || splitId || event.isComposing || target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName || "")) return;
      if (target && target !== document.body && !target.closest(".maker-layout")) return;
      const key = event.key.toLowerCase(), mod = event.ctrlKey || event.metaKey;
      if (mod && key === "z" && !event.altKey) { event.preventDefault(); event.shiftKey ? redo() : undo(); return; }
      if (mod && key === "y" && !event.shiftKey && !event.altKey) { event.preventDefault(); redo(); return; }
      if (mod && !event.shiftKey && !event.altKey && key === "c" && selected && !window.getSelection()?.toString()) { event.preventDefault(); setClipboard({...selected}); setMessage("개체를 복사했어요."); return; }
      if (mod && !event.shiftKey && !event.altKey && key === "v" && clipboard) { event.preventDefault(); pasteObject(clipboard); return; }
      if (mod && !event.shiftKey && !event.altKey && key === "d" && selected) { event.preventDefault(); pasteObject(selected); return; }
      if (!mod && !event.altKey && (key === "delete" || key === "backspace") && selected) { event.preventDefault(); if (!selected.locked) deleteObject(); return; }
      if (!mod && !event.altKey && key === "escape") { setObjectMenu(null); setSelectedId(null); return; }
      if (!mod && !event.altKey && selected && !selected.locked && target?.tagName !== "BUTTON" && ["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)) {
        event.preventDefault(); const step = event.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0, dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        change({x:clampNumber(selected.x + dx, 0, width), y:clampNumber(selected.y + dy, 0, height)});
      }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  });
  const applyCopiedStyle = () => {
    if (!selected || !styleClipboard || selected.kind !== styleClipboard.kind || selected.locked) return;
    const { color, fontSize, fontWeight, fontFamily, letterSpacing, lineHeight, cornerRadius, cornerRadii, textAlign, gradient, opacity, chartBackground, chartBackgroundOpacity, imageEffects } = styleClipboard;
    change({ color, fontSize, fontWeight, fontFamily, letterSpacing, lineHeight, cornerRadius, cornerRadii, textAlign, gradient, opacity, chartBackground, chartBackgroundOpacity, imageEffects }); setObjectMenu(null); setMessage("복사한 스타일을 적용했어요.");
  };
  const shiftLayer = (direction: -1 | 1) => setObjects(current => {
    const index = current.findIndex(object => object.id === selectedId);
    const next = index + direction;
    if (index < 0 || current[index].locked || next < 0 || next >= current.length) return current;
    const updated = [...current];
    [updated[index], updated[next]] = [updated[next], updated[index]];
    return updated;
  });
  const applyReferenceColors = () => {
    if (!reference) return;
    const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
    const bg = isHex(reference.bgColor) ? reference.bgColor : "";
    const accent = isHex(reference.accentColor) ? reference.accentColor : "";
    const circle = objects.find(object => object.kind === "circle");
    if (bg) { setBackground(bg); rememberUsedColor(bg); }
    if (accent && circle) { setObjects(current => current.map(object => object.id === circle.id ? { ...object, color: accent } : object)); rememberUsedColor(accent); }
    setMessage(bg || (accent && circle) ? "등록된 색상 정보를 적용했어요." : "적용할 수 있는 등록 색상이 없어요.");
  };
  const applySize = () => {
    const w = Number(draftWidth), h = Number(draftHeight);
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 100 || h < 100 || w > 4096 || h > 4096) { setMessage("가로와 세로에 100~4096 사이의 정수를 입력해 주세요."); return; }
    setObjects(current => resizeDesign(current, width, height, w, h));
    setWidth(w); setHeight(h); setMessage("크기를 적용했어요. 요소 위치와 크기는 새 화면 비율에 맞춰 조정됩니다."); if (stage === "brief" && !sampleMode) setGuideStep(referenceId ? 2 : 1);
    return true;
  };
  const add = (kind: DesignObject["kind"], imageData?: string, imageRatio = 1) => {
    const id = `added-${nextId.current++}`;
    const imageW = Math.min(width * 0.45, height * 0.45 * imageRatio);
    const shapeSize = defaultShapeSize(width, height);
    const w = kind === "image" ? imageW : kind === "text" ? width * 0.55 : shapeSize, h = kind === "image" ? imageW / imageRatio : kind === "text" ? height * 0.16 : shapeSize;
    setObjects(current => [...current, { id, kind, x: width / 2, y: height / 2, width: w, height: h, rotation: 0, flipped: false, color: kind === "text" ? "#191919" : "#A9D3FF", ...(kind === "text" ? { text: "텍스트를 입력하세요", fontSize: Math.min(width, height) * 0.07, fontWeight: 700 } : {}), ...(imageData ? { imageData, originalImageData: imageData, originalImageRatio: imageRatio } : {}) }]);
    setSelectedId(id);
    setToolPanel("properties");
  };
  const addChart = (chartType: "horizontal" | "vertical" | "line") => {
    const id = `added-${nextId.current++}`, w = Math.min(width * .55, height * .85);
    setObjects(current => [...current, { id, kind: "chart", chartType, chartData: [{label:"항목 1",value:60},{label:"항목 2",value:48},{label:"항목 3",value:75},{label:"항목 4",value:55}], x:width/2, y:height/2, width:w, height:w * .625, rotation:0, flipped:false, color:"#246BFD" }]);
    setSelectedId(id); setToolPanel("properties");
  };
  const imageUpload = (file?: File, replaceId?: string) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) { setMessage("PNG·JPG·WEBP 이미지를 5MB 이하로 선택해 주세요."); return; }
    setIsLoadingImage(true);
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result !== "string") { setIsLoadingImage(false); return; } const imageData = reader.result; const image = new Image(); image.onload = () => { const ratio = image.naturalWidth / image.naturalHeight; if (!Number.isFinite(ratio) || ratio <= 0) { setMessage("이미지 크기를 읽지 못했어요."); setIsLoadingImage(false); return; } if (replaceId) { setObjects(current => current.map(object => object.id === replaceId && object.kind === "image" ? { ...object, imageData, originalImageData: imageData, originalImageRatio: ratio, height: object.width / ratio } : object)); setMessage("이미지를 교체했어요."); } else { add("image", imageData, ratio); setMessage("이미지를 추가했어요."); } setIsLoadingImage(false); }; image.onerror = () => { setMessage("이미지를 읽지 못했어요."); setIsLoadingImage(false); }; image.src = imageData; };
    reader.onerror = () => { setMessage("이미지를 읽지 못했어요."); setIsLoadingImage(false); };
    reader.readAsDataURL(file);
  };
  const point = (event: React.PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * width / bounds.width, y: (event.clientY - bounds.top) * height / bounds.height };
  };
  const applySplit = (parts: [SplitPart, SplitPart]) => {
    const target = objects.find(object => object.id === splitId && object.kind === "image" && !object.locked);
    if (!target) { setSplitId(null); return; }
    recordHistory();
    const angle = target.rotation * Math.PI / 180;
    const created = parts.map(part => {
      const w = target.width * part.width / part.sourceWidth, h = target.height * part.height / part.sourceHeight;
      const dx = ((part.x + part.width / 2) / part.sourceWidth - .5) * target.width * (target.flipped ? -1 : 1);
      const dy = ((part.y + part.height / 2) / part.sourceHeight - .5) * target.height;
      return { ...target, id: `added-${nextId.current++}`, imageData: part.data, originalImageData: part.data, originalImageRatio: part.width / part.height, width: w, height: h, x: target.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: target.y + dx * Math.sin(angle) + dy * Math.cos(angle) };
    });
    setObjects(current => current.flatMap(object => object.id === target.id ? created : [object]));
    setSelectedId(created[1].id); setSplitId(null); setMessage("이미지를 두 요소로 분리했어요. 선택한 요소를 이동해 확인하세요.");
  };
  const applyCrop = () => {
    const target = objects.find(object => object.id === cropId && object.kind === "image");
    if (!target?.imageData || cropBox.w < 0.02 || cropBox.h < 0.02) { setCropError("자를 영역을 드래그해서 선택해 주세요."); return; }
    const image = new Image();
    image.onload = () => {
      try {
        const sx = Math.round(cropBox.x * image.naturalWidth), sy = Math.round(cropBox.y * image.naturalHeight);
        const sw = Math.max(1, Math.min(image.naturalWidth - sx, Math.round(cropBox.w * image.naturalWidth))), sh = Math.max(1, Math.min(image.naturalHeight - sy, Math.round(cropBox.h * image.naturalHeight)));
        const canvas = document.createElement("canvas"); canvas.width = sw; canvas.height = sh;
        const context = canvas.getContext("2d"); if (!context) throw new Error("canvas unavailable");
        context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
        const imageData = canvas.toDataURL("image/png");
        setObjects(current => current.map(object => object.id === target.id ? { ...object, imageData, width: object.width * sw / image.naturalWidth, height: object.height * sh / image.naturalHeight } : object));
        setCropId(null); setCropError(""); setMessage("이미지를 잘랐어요. 원본 복원으로 되돌릴 수 있어요.");
      } catch { setCropError("이미지를 자르지 못했어요. 다시 시도해 주세요."); }
    };
    image.onerror = () => setCropError("이미지를 읽지 못했어요.");
    image.src = target.imageData;
  };
  const uploadBackground = (file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) { setMessage("배경 이미지는 PNG·JPG·WEBP, 5MB 이하로 선택해 주세요."); return; }
    const request = ++backgroundRequest.current; setBackgroundImageBusy(true);
    const fail = () => { if (request === backgroundRequest.current) { setBackgroundImageBusy(false); setMessage("배경 이미지를 읽지 못했어요."); } };
    const reader = new FileReader(); reader.onerror = fail;
    reader.onload = () => {
      if (typeof reader.result !== "string") { fail(); return; }
      const data = reader.result, image = new Image(); image.onerror = fail;
      image.onload = () => { if (request !== backgroundRequest.current) return; setBackgroundImage(data); setBackgroundImageBusy(false); setMessage("배경 이미지를 적용했어요."); };
      image.src = data;
    };
    reader.readAsDataURL(file);
  };
  const saveProject = () => {
    setExportOpen(false);
    const blob = new Blob([JSON.stringify({ format: "design-archive", version: 1, width, height, background, backgroundOpacity, backgroundImage, objects })], { type: "application/json" });
    if (blob.size > PROJECT_LIMIT || objects.length > 2000) { setMessage("작업 파일이 너무 커요. 이미지나 개체 수를 줄여 주세요."); return; }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "디자인-작업.design.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("편집 가능한 작업 파일을 다운로드했어요.");
  };

  const advanceObjectIds = (imported: DesignObject[]) => {
    nextId.current = Math.max(nextId.current, ...imported.map(object => {
      const index = Number(/^added-(\d{1,12})$/.exec(object.id)?.[1] || 0);
      return index + 1;
    }));
  };

  const openProject = async (file?: File) => {
    if (!file) return;
    setExportOpen(false);
    try {
      if (file.size > PROJECT_LIMIT) throw new Error("File too large");
      const project = readDesignProject(await file.text());
      if (!window.confirm("이 작업 파일을 열까요? 편집 내역에서 이전 작업으로 돌아갈 수 있어요.")) return;
      recordHistory();
      advanceObjectIds(project.objects);
      setObjects(project.objects);
      setWidth(project.width); setHeight(project.height);
      setDraftWidth(String(project.width)); setDraftHeight(String(project.height));
      setBackground(project.background); setBackgroundOpacity(project.backgroundOpacity ?? 1); setBackgroundImage(project.backgroundImage); backgroundRequest.current++; setBackgroundImageBusy(false); setSelectedId(null); setObjectMenu(null);
      setStage("edit"); setToolPanel("add");
      setMessage("작업 파일을 열었어요.");
    } catch {
      setMessage("작업 파일을 열 수 없어요. 이 편집기에서 저장한 64MB 이하의 파일을 선택해 주세요.");
    }
  };
  const exportDesign = async (format: "png" | "jpg" | "pdf") => {
    setExportOpen(false); setMessage(""); setBusy(true);
    let fontCss: string;
    try {
      const usages = objects.filter(object => object.kind === "text").map(object => ({ family: object.fontFamily || "Pretendard", weight: object.fontWeight || 700, text: object.text || "" }));
      objects.filter(object => object.kind === "chart").forEach(object => usages.push({ family: "Pretendard", weight: 400, text: (object.chartData || []).map(row => `${row.label}${row.value}`).join("") }));
      fontCss = await embeddedFontCss(usages);
    } catch { setBusy(false); setMessage("글꼴을 불러오지 못해 저장하지 못했어요. 다시 시도해 주세요."); return; }
    const svg = renderDesignSvg(width, height, background, objects, backgroundOpacity, backgroundImage).replace(/^(<svg[^>]*>)/, `$1<style>${fontCss}</style>`);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
        const context = canvas.getContext("2d"); if (!context) throw new Error("canvas unavailable");
        if (format !== "png") { context.fillStyle = "#ffffff"; context.fillRect(0, 0, width, height); } context.drawImage(image, 0, 0);
        canvas.toBlob(async blob => {
          URL.revokeObjectURL(url);
          try {
            if (!blob) throw new Error("image export failed");
            const output = format === "pdf" ? new Blob([new Uint8Array(jpegToPdf(new Uint8Array(await blob.arrayBuffer()), width, height)).buffer], {type:"application/pdf"}) : blob;
            const link = document.createElement("a"), download = URL.createObjectURL(output);
            link.href = download; link.download = `디자인-시안.${format}`; link.click(); window.setTimeout(() => URL.revokeObjectURL(download), 1000);
            setMessage(`${format.toUpperCase()}로 저장했어요.`);
          } catch { setMessage("파일을 저장하지 못했어요. 다시 시도해 주세요."); } finally { setBusy(false); }
        }, format === "png" ? "image/png" : "image/jpeg", .93);
      } catch { URL.revokeObjectURL(url); setBusy(false); setMessage("파일을 저장하지 못했어요."); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); setBusy(false); setMessage("미리보기를 이미지로 변환하지 못했어요."); };
    image.src = url;
  };
  const numeric = (label: string, value: number, field: keyof DesignObject, min: number, max: number) =>
    <label className="maker-number">{label}<input type="number" value={Math.round(value)} min={min} max={max} onChange={event => { const n = event.target.valueAsNumber; if (Number.isFinite(n)) { const v = clampNumber(n, min, max); if (selected?.kind === "image" && field === "width") change({ width: v, height: v * selected.height / selected.width }); else if (selected?.kind === "image" && field === "height") change({ height: v, width: v * selected.width / selected.height }); else change({ [field]: v }); } }}/></label>;
  const takeHandoffSnapshot = () => ({ objects, width, height, background, backgroundOpacity, backgroundImage, referenceId, positive, negative });
  const restoreHandoffSnapshot = (snapshot: ReturnType<typeof takeHandoffSnapshot>) => {
    recordHistory();
    advanceObjectIds(snapshot.objects);
    setObjects(snapshot.objects);
    setWidth(snapshot.width);
    setHeight(snapshot.height);
    setDraftWidth(String(snapshot.width));
    setDraftHeight(String(snapshot.height));
    setBackground(snapshot.background);
    setBackgroundOpacity(snapshot.backgroundOpacity);
    setBackgroundImage(snapshot.backgroundImage);
    setReferenceId(snapshot.referenceId);
    setPositive(snapshot.positive);
    setNegative(snapshot.negative);
    setSelectedId(null);
    setObjectMenu(null);
  };
  const previewFrameStyle = {
    "--preview-width": `${width}px`,
    "--preview-ratio": width / height,
  } as React.CSSProperties;
  const previewMessageOutside = width < 260 || height < 160 || width / height < 0.5 || width / height > 3;
  const renderTools = () => <>
    <div className={`maker-layout editor-shell ${toolPanel === null ? "editor-collapsed" : ""}`}>
      <nav className="editor-rail" aria-label="디자인 도구">
        <button type="button" aria-pressed={toolPanel === "settings"} onClick={() => setToolPanel(toolPanel === "settings" ? null : "settings")}><Settings2 size={20}/><span>설정</span></button>
        <button type="button" aria-pressed={toolPanel === "add"} onClick={() => setToolPanel(toolPanel === "add" ? null : "add")}><Layers size={20}/><span>요소</span></button>
        <button type="button" aria-pressed={toolPanel === "chart"} onClick={() => setToolPanel(toolPanel === "chart" ? null : "chart")}><BarChart3 size={20}/><span>차트</span></button>
        <button type="button" aria-pressed={toolPanel === "background"} onClick={() => setToolPanel(toolPanel === "background" ? null : "background")}><ImageIcon size={20}/><span>배경</span></button>
        <button type="button" aria-pressed={toolPanel === "properties"} onClick={() => setToolPanel(toolPanel === "properties" ? null : "properties")}><Type size={20}/><span>편집</span></button>
      </nav>
      <div className="maker-main-column">
      <aside className="maker-panel maker-left" hidden={toolPanel !== "settings" && toolPanel !== "add" && toolPanel !== "chart" && toolPanel !== "background"}>
        <div className="maker-panel-content">
        <div hidden={toolPanel !== "settings"}><h2>작업 설정</h2>
        <label className="maker-label">작업 크기 <span>픽셀</span></label>
        <div className="maker-size"><label>가로<input type="number" value={draftWidth} min="100" max="4096" onChange={event => setDraftWidth(event.target.value)} /></label><span>×</span><label>세로<input type="number" value={draftHeight} min="100" max="4096" onChange={event => setDraftHeight(event.target.value)} /></label></div>
        <button type="button" className="maker-outline maker-full" onClick={applySize}>크기 적용</button>
        <div className="maker-divider"/>
        <label className="maker-label" htmlFor="maker-search">아카이브 레퍼런스</label>
        <input id="maker-search" className="maker-input" value={referenceSearch} onChange={event => setReferenceSearch(event.target.value)} placeholder="작업명 · 요청번호 · ID 검색"/>
        <select className="maker-input" aria-label="레퍼런스 선택" value={referenceId} onChange={event => setReferenceId(event.target.value)}><option value="">참고할 작업 선택</option>{filtered.map(asset => <option key={asset.id} value={asset.id}>{asset.title} · {asset.id}</option>)}{reference && !filtered.some(asset => asset.id === reference.id) && <option value={reference.id}>{reference.title} · {reference.id}</option>}</select>
        {reference && <><div className="maker-reference"><div><DesignThumbnail asset={reference}/></div><span><strong>{reference.title}</strong><small>{reference.id} · {reference.type}</small></span></div><button type="button" className="maker-outline maker-full" onClick={applyReferenceColors}>등록된 색상 적용</button></>}
        <p className="maker-note">등록된 배경색과 포인트색을 적용할 수 있어요. 이미지 분석이나 레이아웃 자동 반영은 연결 전입니다.</p>
        <div className="maker-divider"/>
        </div>
        <div hidden={toolPanel !== "chart"}><h2>차트 추가</h2><p className="maker-note">차트를 고른 후 항목과 숫자를 직접 입력해 보세요.</p><div className="maker-chart-choices"><button type="button" onClick={() => addChart("horizontal")}><span aria-hidden="true">☰</span>가로 막대</button><button type="button" onClick={() => addChart("vertical")}><BarChart3 size={23}/>세로 막대</button><button type="button" onClick={() => addChart("line")}><span aria-hidden="true">⌁</span>꺾은선</button></div><p className="maker-note">0 이상의 숫자와 최대 8개 항목을 사용할 수 있어요.</p></div>
        <div hidden={toolPanel !== "background"}><h2>배경</h2><div className="maker-color"><ColorPicker label="배경색" showHex value={background} onChange={setBackground} onRemember={rememberUsedColor} recentColors={recentColors}/></div><div className="maker-background-image"><label className="maker-outline maker-replace"><ImagePlus size={16}/>{backgroundImageBusy ? "이미지 읽는 중" : backgroundImage ? "배경 이미지 교체" : "배경 이미지 추가"}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={backgroundImageBusy} onChange={event => { uploadBackground(event.target.files?.[0]); event.target.value = ""; }}/></label>{backgroundImage && <button type="button" className="maker-outline" onClick={() => { backgroundRequest.current++; setBackgroundImage(undefined); setBackgroundImageBusy(false); }}>배경 이미지 삭제</button>}<p className="maker-note">이미지는 화면을 채우며 가장자리가 잘릴 수 있어요. 위에 놓인 도형은 그대로 유지됩니다. 최대 5MB</p></div><TransparencyControl label="작업 배경 투명도" opacity={backgroundOpacity} onChange={setBackgroundOpacity}/></div>
        <div hidden={toolPanel !== "add"}>
        <h3>요소 추가</h3>
        <div className="maker-add"><button type="button" onClick={() => add("text")}><Type size={17}/>텍스트</button><button type="button" onClick={() => add("rect")}><Square size={17}/>사각형</button><button type="button" onClick={() => add("circle")}><Circle size={17}/>원형</button>{SHAPES.filter(shape => shape.kind !== "rect" && shape.kind !== "circle").map(shape => <button type="button" key={shape.kind} onClick={() => add(shape.kind)}><span className="maker-shape-symbol" aria-hidden="true">{shape.symbol}</span>{shape.name}</button>)}<label><ImagePlus size={17}/>이미지<input type="file" accept="image/png,image/jpeg,image/webp" disabled={isLoadingImage} onChange={event => { imageUpload(event.target.files?.[0]); event.target.value = ""; }}/></label></div>
        <p className="maker-note">이미지는 PNG·JPG·WEBP, 최대 5MB입니다.</p>
        </div>
        </div>
      </aside>
      <section className="maker-work" aria-label="디자인 캔버스">
        <div className="maker-work-head"><div><strong>작업 화면</strong><span>{width} × {height} px</span><label className="maker-snap-toggle"><input type="checkbox" checked={snapEnabled} onChange={event => { setSnapEnabled(event.target.checked); setGuides({x:null,y:null}); }}/> 자석 정렬</label></div><div className="editor-heading-actions"><details className="maker-shortcuts"><summary>단축키</summary><div className="maker-shortcuts-panel"><strong>편집 단축키</strong><p>Windows는 Ctrl, Mac은 ⌘를 사용해요.</p><dl><div><dt>되돌리기</dt><dd>Ctrl / ⌘ + Z</dd></div><div><dt>다시 실행</dt><dd>Ctrl / ⌘ + Shift + Z</dd></div><div><dt>복사 · 붙여넣기</dt><dd>Ctrl / ⌘ + C · V</dd></div><div><dt>복제</dt><dd>Ctrl / ⌘ + D</dd></div><div><dt>삭제</dt><dd>Delete / Backspace</dd></div><div><dt>이동</dt><dd>방향키</dd></div><div><dt>크게 이동</dt><dd>Shift + 방향키</dd></div><div><dt>선택 해제</dt><dd>Esc</dd></div></dl><p>텍스트 입력 중에는 일반 입력 단축키가 동작해요.</p></div></details><div className="maker-history-controls"><button type="button" title="되돌리기 (Ctrl/⌘+Z)" aria-label="되돌리기" onClick={undo} disabled={historyIndex.current === 0 && objects === history.current[0].objects && width === history.current[0].width && height === history.current[0].height && background === history.current[0].background && backgroundOpacity === history.current[0].backgroundOpacity && backgroundImage === history.current[0].backgroundImage}><Undo2 size={17}/></button><button type="button" title="다시 실행 (Ctrl/⌘+Shift+Z)" aria-label="다시 실행" onClick={redo} disabled={historyIndex.current >= history.current.length - 1}><Redo2 size={17}/></button><button type="button" title="편집 내역" aria-label="편집 내역" aria-expanded={historyOpen} onClick={() => { recordHistory(); setHistoryOpen(value => !value); }}><History size={17}/></button>{historyOpen && <div className="maker-history-menu"><strong>편집 내역</strong><p>최근 40개 상태 · 새로고침하면 사라져요</p>{history.current.map((entry, index) => <button type="button" key={index} className={index === historyIndex.current ? "active" : ""} onClick={() => { goToHistory(index); setHistoryOpen(false); }}><span>{entry.label}</span>{index === historyIndex.current && <small>현재</small>}</button>)}</div>}</div><EditorGuide guideId={pageArt ? "course-review" : "design-edit"} steps={pageArt ? COURSE_EDIT_GUIDE : DESIGN_EDIT_GUIDE} active={visible && stage === "edit"}/><div className="maker-export"><input ref={projectInput} type="file" accept=".json" hidden onChange={event => { void openProject(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }}/><button type="button" className={pageArt ? "btn" : "btn btn-primary"} aria-expanded={exportOpen} aria-controls="maker-export-menu" onClick={() => setExportOpen(value => !value)} disabled={busy || isLoadingImage}><Download size={16}/>{busy ? "저장 중" : pageArt ? "현재 페이지 저장" : "저장"}</button>{exportOpen && <div id="maker-export-menu" className="maker-export-menu"><strong>파일 형식 선택</strong><button type="button" onClick={() => exportDesign("png")}><span>PNG</span><small>선명한 이미지</small></button><button type="button" onClick={() => exportDesign("jpg")}><span>JPG</span><small>용량이 작은 이미지</small></button><button type="button" onClick={() => exportDesign("pdf")}><span>PDF</span><small>문서로 공유</small></button><hr/><button type="button" onClick={saveProject}><span>작업 파일 저장</span><small>편집용</small></button><button type="button" onClick={() => projectInput.current?.click()}><span>작업 파일 열기</span></button></div>}</div></div></div>
        {selected && <div className="maker-quickbar" role="region" tabIndex={0} aria-label="선택한 개체 빠른 설정"><strong title={objectName(selected)}>{objectName(selected)}</strong>{selected.locked ? <span>잠긴 개체</span> : <>{selected.kind === "text" && <><label>글꼴<select aria-label="글꼴" value={selected.fontFamily || "Pretendard"} onChange={event => { const fontFamily = event.target.value as DesignObject["fontFamily"]; change({fontFamily, fontWeight: nearestFontWeight(fontFamily, selected.fontWeight || 700)}); }}>{selected.fontFamily === "serif" && <option value="serif">기존 명조</option>}{selected.fontFamily === "sans-serif" && <option value="sans-serif">기존 고딕</option>}{FONT_OPTIONS.map(font => <option value={font.value} key={font.value}>{font.label}</option>)}</select></label><label>굵기<select aria-label="글자 굵기" value={nearestFontWeight(selected.fontFamily, selected.fontWeight || 700)} onChange={event => change({fontWeight:Number(event.target.value)})}>{fontWeights(selected.fontFamily).map(weight => <option value={weight} key={weight}>{WEIGHT_LABELS[weight].split(" · ")[0]}</option>)}</select></label><label>크기<input type="number" aria-label="글자 크기" min="8" max="1000" value={Math.round(selected.fontSize || 32)} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) change({fontSize:clampNumber(event.target.valueAsNumber,8,1000)}); }}/></label><label>정렬<select aria-label="텍스트 정렬" value={selected.textAlign || "none"} onChange={event => change({textAlign:event.target.value as DesignObject["textAlign"]})}><option value="none">정렬 없음</option><option value="left">왼쪽</option><option value="center">가운데</option><option value="right">오른쪽</option></select></label></>}{selected.kind !== "image" && <ColorPicker key={`quick-color-${selected.id}`} label="색상" value={selected.color} onChange={color => change({color})} onRemember={rememberUsedColor} recentColors={recentColors}/>}{selected.kind === "text" && <><SpacingInput key={`spacing-${selected.id}`} label="자간" unit="px" value={selected.letterSpacing ?? 0} min={-100} max={100} step={1} onChange={value => change({letterSpacing:value})}/><SpacingInput key={`line-${selected.id}`} label="행간" unit="%" value={Math.round((selected.lineHeight ?? 1.2) * 100)} min={50} max={300} step={5} onChange={value => change({lineHeight:value / 100})}/></>}{selected.kind === "image" && <button type="button" onClick={() => { setCropId(selected.id); setCropBox({x:0,y:0,w:1,h:1}); setCropError(""); }}>자르기</button>}</>}{selected.kind === "image" && <button type="button" onClick={() => setShowRelated(value => !value)} aria-expanded={showRelated}>요소 찾기</button>}</div>}
        <div className="maker-canvas-wrap"><div className="maker-artboard"><svg ref={svgRef} className="maker-svg" role="img" aria-label="디자인 편집 캔버스. 요소를 선택하거나 끌어서 이동할 수 있습니다." width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ background: "repeating-conic-gradient(#eeeeee 0% 25%, #ffffff 0% 50%) 50% / 16px 16px" }} onPointerDown={event => { if (event.target === event.currentTarget) setSelectedId(null); setObjectMenu(null); }} onPointerMove={event => { const p = point(event); if (rotateDrag.current) { const active = rotateDrag.current; const degrees = Math.atan2(p.y - active.cy, p.x - active.cx) * 180 / Math.PI; setObjects(current => current.map(object => object.id === active.id ? { ...object, rotation: Math.round((active.rotation + degrees - active.angle + 540) % 360 - 180) } : object)); return; } if (resizeDrag.current) { const active = resizeDrag.current; const factor = Math.hypot(p.x - active.cx, p.y - active.cy) / active.startDistance; setObjects(current => current.map(object => object.id === active.id ? scaleObjectFromCenter(active.initial, factor) : object)); return; } if (!drag.current) return; const active = drag.current; const currentObject = objects.find(object => object.id === active.id); if (!currentObject) return; const x = clampNumber(p.x - active.dx, 0, width), y = clampNumber(p.y - active.dy, 0, height); const bounds = event.currentTarget.getBoundingClientRect(); const snap = snapEnabled ? snapPosition(currentObject, x, y, objects.filter(object => object.id !== active.id), width, height, 7 * width / bounds.width) : { x, y, guideX: null, guideY: null }; setGuides({x:snap.guideX,y:snap.guideY}); setObjects(current => current.map(object => object.id === active.id ? { ...object, x: snap.x, y: snap.y } : object)); }} onPointerUp={() => { drag.current = null; resizeDrag.current = null; rotateDrag.current = null; setGuides({x:null,y:null}); }} onPointerCancel={() => { drag.current = null; resizeDrag.current = null; rotateDrag.current = null; setGuides({x:null,y:null}); }}>
          <g opacity={backgroundOpacity} pointerEvents="none"><rect width="100%" height="100%" fill={background}/>{backgroundImage && <image href={backgroundImage} width={width} height={height} preserveAspectRatio="xMidYMid slice"/>}</g>
          {objects.map((object, index) => <g key={object.id} opacity={object.opacity ?? 1} transform={`translate(${object.x} ${object.y}) rotate(${object.rotation}) scale(${object.flipped ? -1 : 1} 1)`} role="button" tabIndex={0} aria-label={`${objectName(object)} 선택`} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (object.kind === "text") dismissTextGuide(object.id); setSelectedId(object.id); setToolPanel("properties"); } }} onPointerDown={event => { event.stopPropagation(); const svg = svgRef.current; if (!svg) return; const bounds = svg.getBoundingClientRect(); const x = (event.clientX - bounds.left) * width / bounds.width, y = (event.clientY - bounds.top) * height / bounds.height; if (!object.locked) drag.current = { id: object.id, dx: x - object.x, dy: y - object.y }; setObjectMenu(null); if (object.kind === "text") dismissTextGuide(object.id); setSelectedId(object.id); setToolPanel("properties"); svg.setPointerCapture(event.pointerId); }} style={{ cursor: "move" }}>
            {gradientDefinition(object, `canvas-gradient-${index}`) && <defs dangerouslySetInnerHTML={{__html:gradientDefinition(object, `canvas-gradient-${index}`)}}/>}
            {object.kind === "chart" && <svg x={-object.width/2} y={-object.height/2} width={object.width} height={object.height} viewBox="0 0 320 200" preserveAspectRatio="none" dangerouslySetInnerHTML={{__html:renderChartContent(object)}}/>}
            {object.kind === "rect" && <path d={rectanglePath(object)} fill={object.gradient?.enabled ? `url(#canvas-gradient-${index})` : object.color}/>}
            {object.kind === "circle" && <ellipse cx={0} cy={0} rx={object.width / 2} ry={object.height / 2} fill={object.gradient?.enabled ? `url(#canvas-gradient-${index})` : object.color}/>}
            {(object.kind === "flower" || object.kind === "star" || object.kind === "triangle" || object.kind === "hexagon" || object.kind === "heart") && <path d={shapePath(object.kind as ShapeKind, object.width, object.height)} fill={object.gradient?.enabled ? `url(#canvas-gradient-${index})` : object.color}/>}
            {object.kind === "image" && <g dangerouslySetInnerHTML={{__html:renderImageContent(object, `canvas-image-${index}`)}}/>}
            {object.kind === "text" && <><rect x={-object.width / 2} y={-object.height / 2} width={object.width} height={object.height} fill="transparent"/><text textAnchor={textAlignment(object).anchor} dominantBaseline="middle" fontFamily={fontStack(object.fontFamily)} fontSize={object.fontSize} fontWeight={object.fontWeight} letterSpacing={object.letterSpacing ?? 0} fill={object.color}>{(object.text || "").split("\n").map((line, index, lines) => <tspan key={index} x={textAlignment(object).x} y={textLineOffset(object, index, lines.length)}>{line}</tspan>)}</text></>}

          </g>)}
          {objects.filter(object => object.kind === "text" && object.id !== selectedId && textGuideColors.has(object.id) && !dismissedTextGuides.has(object.id)).map(object => <rect key={`text-guide-${object.id}`} x={-object.width / 2} y={-object.height / 2} width={object.width} height={object.height} transform={`translate(${object.x} ${object.y}) rotate(${object.rotation})`} fill="none" stroke={textGuideColors.get(object.id)} strokeWidth={Math.max(2, width / 600)} strokeDasharray="7 5" pointerEvents="none" aria-hidden="true"/>)}
          {selected && ((object: DesignObject) => <g transform={`translate(${object.x} ${object.y}) rotate(${object.rotation}) scale(${object.flipped ? -1 : 1} 1)`}>
            {selectedId === object.id && <rect x={-object.width / 2} y={-object.height / 2} width={object.width} height={object.height} fill="none" stroke="#246BFD" strokeWidth={Math.max(2, width / 500)} strokeDasharray="8 5" pointerEvents="none"/>}
            {selectedId === object.id && !object.locked && <g aria-label="회전 손잡이" style={{ cursor: "grab" }} onPointerDown={event => { event.stopPropagation(); event.preventDefault(); const svg = svgRef.current; if (!svg) return; const bounds = svg.getBoundingClientRect(); const px = (event.clientX - bounds.left) * width / bounds.width, py = (event.clientY - bounds.top) * height / bounds.height; rotateDrag.current = { id: object.id, cx: object.x, cy: object.y, angle: Math.atan2(py - object.y, px - object.x) * 180 / Math.PI, rotation: object.rotation }; svg.setPointerCapture(event.pointerId); }}><line x1={0} y1={-object.height / 2} x2={0} y2={-object.height / 2 - Math.max(22, width / 35)} stroke="#246BFD" strokeWidth={Math.max(2, width / 500)}/><circle cx={0} cy={rotationHandleSide(object, width, height, Math.max(22, width / 35), Math.max(8, width / 100)) * (object.height / 2 + Math.max(22, width / 35))} r={Math.max(8, width / 100)} fill="white" stroke="#246BFD" strokeWidth={Math.max(2, width / 500)}/><text x={0} y={rotationHandleSide(object, width, height, Math.max(22, width / 35), Math.max(8, width / 100)) * (object.height / 2 + Math.max(22, width / 35))} textAnchor="middle" dominantBaseline="central" fill="#246BFD" fontSize={Math.max(10, width / 85)} pointerEvents="none">↻</text></g>}
            {selectedId === object.id && !object.locked && [-1, 1].flatMap(x => [-1, 1].map(y => <circle key={`${x}-${y}`} aria-label="크기 조절 손잡이" cx={x * object.width / 2} cy={y * object.height / 2} r={Math.max(6, width / 150)} fill="white" stroke="#246BFD" strokeWidth={Math.max(2, width / 500)} style={{ cursor: "nwse-resize" }} onPointerDown={event => { event.stopPropagation(); event.preventDefault(); const svg = svgRef.current; if (!svg) return; const bounds = svg.getBoundingClientRect(); const px = (event.clientX - bounds.left) * width / bounds.width, py = (event.clientY - bounds.top) * height / bounds.height; resizeDrag.current = { id: object.id, cx: object.x, cy: object.y, startDistance: Math.max(1, Math.hypot(px - object.x, py - object.y)), initial: { ...object } }; svg.setPointerCapture(event.pointerId); }}/>))}
          </g>)(selected)}
          {guides.x !== null && <line x1={guides.x} x2={guides.x} y1={0} y2={height} stroke="#246BFD" strokeWidth={Math.max(1, width / 1000)} strokeDasharray="6 4" pointerEvents="none"/>}{guides.y !== null && <line y1={guides.y} y2={guides.y} x1={0} x2={width} stroke="#246BFD" strokeWidth={Math.max(1, width / 1000)} strokeDasharray="6 4" pointerEvents="none"/>}
        </svg>
        {selected && <div className="maker-floating" style={{ left: `clamp(min(144px, 50%), ${selected.x / width * 100}%, max(calc(100% - 144px), 50%))`, top: `max(4px, calc(${Math.max(0, (selected.y - selected.height / 2) / height * 100)}% - 48px))` }} onPointerDown={event => event.stopPropagation()}>
          {selected.kind === "text" && <button type="button" title="어울리는 글꼴" aria-label="어울리는 글꼴 추천" aria-expanded={objectMenu === "fonts"} onClick={() => setObjectMenu(objectMenu === "fonts" ? null : "fonts")}><Sparkles size={17}/></button>}
          <button type="button" title="좌우 반전" aria-label="개체 좌우 반전" aria-pressed={selected.flipped} disabled={selected.locked} onClick={() => { change({flipped:!selected.flipped}); setObjectMenu(null); }}><FlipHorizontal2 size={17}/></button>
          <button type="button" title="회전" aria-label="개체 회전" aria-expanded={objectMenu === "rotate"} disabled={selected.locked} onClick={() => setObjectMenu(objectMenu === "rotate" ? null : "rotate")}><RotateCw size={17}/></button>
          <button type="button" title="복제" aria-label="개체 복제" onClick={() => pasteObject(selected)}><Copy size={17}/></button>
          <button type="button" title="삭제" aria-label="개체 삭제" disabled={selected.locked} onClick={deleteObject}><Trash2 size={17}/></button>
          <button type="button" title={selected.locked ? "잠금 해제" : "개체 보호"} aria-label={selected.locked ? "개체 잠금 해제" : "개체 보호"} aria-pressed={!!selected.locked} onClick={toggleLock}>{selected.locked ? <Lock size={17}/> : <Unlock size={17}/>}</button>
          <button type="button" title="더보기" aria-label="개체 메뉴 더보기" aria-expanded={objectMenu === "more"} onClick={() => setObjectMenu(objectMenu === "more" ? null : "more")}><MoreHorizontal size={19}/></button>
          {objectMenu === "rotate" && <div className="maker-floating-menu maker-rotate-menu"><strong>개체 회전</strong><SpacingInput key={`rotation-${selected.id}`} label="각도" unit="°" value={Math.round(selected.rotation)} min={-360} max={360} step={15} onChange={value => change({rotation:value})}/><div className="maker-floating-group"><button type="button" onClick={() => change({rotation: Math.round((selected.rotation - 15 + 540) % 360 - 180)})}>−15°</button><button type="button" onClick={() => change({rotation: Math.round((selected.rotation + 15 + 540) % 360 - 180)})}>＋15°</button></div></div>}
          {objectMenu === "fonts" && <div className="maker-floating-menu"><strong>어울리는 글꼴</strong><p>원하는 글꼴을 선택해 보세요.</p>{FONT_OPTIONS.map(font => <button type="button" key={font.value} style={{fontFamily: fontStack(font.value)}} disabled={selected.locked} onClick={() => { change({ fontFamily: font.value, fontWeight: nearestFontWeight(font.value, selected.fontWeight || 700) }); setObjectMenu(null); }}>{font.label}</button>)}</div>}
          {objectMenu === "more" && <div className="maker-floating-menu"><strong>개체 메뉴</strong><button type="button" onClick={() => { setClipboard({...selected}); setObjectMenu(null); setMessage("개체를 복사했어요. 더보기에서 붙여넣을 수 있어요."); }}>복사</button><button type="button" onClick={() => { setStyleClipboard({...selected}); setObjectMenu(null); setMessage("스타일을 복사했어요. 같은 종류의 개체에 적용할 수 있어요."); }}>스타일 복사</button><button type="button" disabled={!clipboard} onClick={() => { if (clipboard) pasteObject(clipboard); }}>붙여넣기</button><button type="button" disabled={!styleClipboard || styleClipboard.kind !== selected.kind || selected.locked} onClick={applyCopiedStyle}>스타일 붙여넣기</button><label>레이어 선택<select value={selected.id} onChange={event => { setSelectedId(event.target.value); setObjectMenu(null); }}>{objects.slice().reverse().map(object => <option key={object.id} value={object.id}>{objectName(object)}{object.locked ? " · 잠김" : ""}</option>)}</select></label><div className="maker-floating-group"><span>순서</span><button type="button" disabled={selected.locked || objects[objects.length - 1]?.id === selected.id} onClick={() => shiftLayer(1)}>앞으로</button><button type="button" disabled={selected.locked || objects[0]?.id === selected.id} onClick={() => shiftLayer(-1)}>뒤로</button></div><div className="maker-floating-group"><span>정렬</span><button type="button" disabled={selected.locked} onClick={() => change({x:width / 2})}>가운데</button><button type="button" disabled={selected.locked} onClick={() => change({y:height / 2})}>중앙</button></div></div>}
        </div>}
        </div></div>
        {selected?.kind === "image" && showRelated && <aside className="maker-related" aria-label="어울리는 요소 찾기"><div className="maker-related-head"><strong>어울리는 요소 찾기</strong><button type="button" aria-label="요소 찾기 닫기" onClick={() => setShowRelated(false)}>×</button></div><input value={relatedSearch} onChange={event => setRelatedSearch(event.target.value)} placeholder="도형 이름 검색" aria-label="요소 검색"/><p>기본 도형에서 찾아 추가할 수 있어요. 이미지 분석 추천은 준비 중입니다.</p><div className="maker-related-grid">{SHAPES.filter(shape => shape.name.includes(relatedSearch.trim())).map(shape => <button type="button" key={shape.kind} onClick={() => add(shape.kind)}><span aria-hidden="true">{shape.symbol}</span>{shape.name}</button>)}</div>{!SHAPES.some(shape => shape.name.includes(relatedSearch.trim())) && <p>검색 결과가 없어요.</p>}</aside>}
        <p className="maker-work-hint">요소를 눌러 선택하고 드래그하세요. 회전 손잡이를 끌어 각도를 바꾸고, 모서리를 끌어 크기를 조절할 수 있어요.</p>
        <div className="maker-layer-list" aria-label="작업 요소">{objects.map(object => <button key={object.id} type="button" className={selectedId === object.id ? "active" : ""} onClick={() => { if (object.kind === "text") dismissTextGuide(object.id); setSelectedId(object.id); setToolPanel("properties"); }}>{objectName(object)}</button>)}</div>
        <p role="status" className="maker-feedback">{message}</p>
      </section>
      </div>
      <aside className="maker-panel maker-properties" hidden={toolPanel !== "properties"}>
        <div className="maker-panel-content">
        <h2>요소 편집</h2>
        {!selected ? <p className="maker-note">수정할 요소를 선택해 주세요.</p> : <>
          <div className="maker-selected">{objectName(selected)} <span>{selected.kind === "image" ? "이미지" : selected.kind === "text" ? "텍스트" : selected.kind === "chart" ? "차트" : "도형"}</span></div>
          {selected.locked && <p className="maker-note">개체가 보호 중입니다. 도구창의 자물쇠를 눌러 해제하세요.</p>}
          <fieldset disabled={selected.locked} className="maker-properties-fields">
          {selected.kind === "chart" && <div className="maker-chart-edit"><label className="maker-label">차트 종류<select className="maker-input" value={selected.chartType || "horizontal"} onChange={event => change({chartType:event.target.value as DesignObject["chartType"]})}><option value="horizontal">가로 막대</option><option value="vertical">세로 막대</option><option value="line">꺾은선</option></select></label><strong>데이터 편집</strong><p className="maker-note">항목별 색상과 숫자를 바꾸면 차트에 바로 반영돼요. 전체 색상을 바꾸면 모든 항목에 적용돼요.</p>{(selected.chartData || []).map((row,index) => <div className="maker-chart-row" key={index}><input aria-label={`${index+1}번 항목명`} value={row.label} maxLength={12} onChange={event => change({chartData:(selected.chartData || []).map((item,i) => i === index ? {...item,label:event.target.value} : item)})}/><input aria-label={`${index+1}번 값`} type="number" min="0" max="1000000000" value={row.value} onChange={event => {if(Number.isFinite(event.target.valueAsNumber)) change({chartData:(selected.chartData || []).map((item,i) => i === index ? {...item,value:clampNumber(event.target.valueAsNumber,0,1000000000)} : item)});}}/><ColorPicker key={`chart-color-${selected.id}-${index}`} compact label={`${index+1}번 항목 색상`} value={row.color || selected.color} onChange={color => change({chartData:(selected.chartData || []).map((item,i) => i === index ? {...item,color} : item)})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/><button type="button" aria-label={`${index+1}번 항목 삭제`} disabled={(selected.chartData || []).length <= 1} onClick={() => change({chartData:(selected.chartData || []).filter((_,i) => i !== index)})}>×</button></div>)}<details className="maker-chart-opacity"><summary>항목별 투명도</summary>{(selected.chartData || []).map((row,index) => <TransparencyControl key={index} label={`${row.label || `항목 ${index + 1}`} 투명도`} opacity={row.opacity ?? 1} onChange={opacity => change({chartData:(selected.chartData || []).map((item,i) => i === index ? {...item,opacity} : item)})}/>)}</details><button type="button" className="maker-outline maker-full" disabled={(selected.chartData || []).length >= 8} onClick={() => change({chartData:[...(selected.chartData || []),{label:`항목 ${(selected.chartData || []).length+1}`,value:0}]})}>항목 추가</button><p className="maker-note">0 이상의 값, 최대 8개 항목을 지원해요.</p></div>}
          {selected.kind === "chart" && <div className="maker-effect-group"><ColorPicker label="차트 배경색" showHex value={selected.chartBackground || "#FFFFFF"} onChange={color => change({chartBackground: color})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/><TransparencyControl label="차트 배경 투명도" opacity={selected.chartBackgroundOpacity ?? 1} onChange={chartBackgroundOpacity => change({chartBackgroundOpacity})}/></div>}
          {selected.kind === "text" && <><label className="maker-label" htmlFor="maker-text">텍스트</label><textarea id="maker-text" className="maker-input" rows={4} value={selected.text || ""} onChange={event => change({ text: event.target.value })}/><div className="maker-prop-grid"><label className="maker-number maker-font-weight">글꼴<select aria-label="요소 편집 글꼴" value={selected.fontFamily || "Pretendard"} onChange={event => { const fontFamily = event.target.value as DesignObject["fontFamily"]; change({fontFamily, fontWeight: nearestFontWeight(fontFamily, selected.fontWeight || 700)}); }}>{selected.fontFamily === "serif" && <option value="serif">기존 명조</option>}{selected.fontFamily === "sans-serif" && <option value="sans-serif">기존 고딕</option>}{FONT_OPTIONS.map(font => <option value={font.value} key={font.value}>{font.label}</option>)}</select></label><label className="maker-number maker-font-weight">굵기<select aria-label="요소 편집 글자 굵기" value={nearestFontWeight(selected.fontFamily, selected.fontWeight || 700)} onChange={event => change({ fontWeight: Number(event.target.value) })}>{fontWeights(selected.fontFamily).map(weight => <option value={weight} key={weight}>{WEIGHT_LABELS[weight]}</option>)}</select></label>{numeric("글자 크기", selected.fontSize || 32, "fontSize", 8, 1000)}<SpacingInput key={`spacing-${selected.id}`} label="자간" unit="px" value={selected.letterSpacing ?? 0} min={-100} max={100} step={1} onChange={value => change({letterSpacing:value})} sidebar/><SpacingInput key={`line-${selected.id}`} label="행간" unit="%" value={Math.round((selected.lineHeight ?? 1.2) * 100)} min={50} max={300} step={5} onChange={value => change({lineHeight:value / 100})} sidebar/></div></>}
          {selected.kind === "image" && <><label className="maker-outline maker-replace"><ImagePlus size={16}/> 이미지 교체<input type="file" accept="image/png,image/jpeg,image/webp" disabled={isLoadingImage} onChange={event => { imageUpload(event.target.files?.[0], selected.id); event.target.value = ""; }}/></label><div className="maker-actions"><button type="button" className="maker-outline" onClick={() => { setCropId(selected.id); setCropBox({ x: 0, y: 0, w: 1, h: 1 }); setCropError(""); }}>이미지 자르기</button>{selected.originalImageData && selected.originalImageData !== selected.imageData && <button type="button" className="maker-outline" onClick={() => change({ imageData: selected.originalImageData, height: selected.width / (selected.originalImageRatio || 1) })}>원본 복원</button>}<button type="button" className="maker-outline" onClick={() => setSplitId(selected.id)}>색상 영역 분리</button></div><p className="maker-note">색상 영역 분리는 단색에 적합해요. AI 자동 배경 제거는 준비 중입니다.</p></>}
          <div className="maker-appearance"><strong>{selected.kind === "image" ? "투명도" : "색상과 투명도"}</strong>
          {selected.kind !== "image" && !(selected.kind !== "text" && selected.kind !== "chart" && selected.gradient?.enabled) && <div className="maker-color"><ColorPicker key={`property-color-${selected.id}`} label={selected.kind === "chart" ? "전체 색상" : "색상"} showHex value={selected.color} onChange={color => change({color})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/></div>}
          <TransparencyControl label="개체 투명도" opacity={selected.opacity ?? 1} onChange={opacity => change({opacity})}/>
          {selected.kind !== "text" && selected.kind !== "image" && selected.kind !== "chart" && <div className="maker-effect-group"><strong>도형 채우기</strong><label className="maker-effect-check"><input type="checkbox" checked={!!selected.gradient?.enabled} onChange={event => change({gradient:{...selected.gradient, enabled:event.target.checked, endColor:selected.gradient?.endColor || "#FFFFFF", angle:selected.gradient?.angle ?? 0}})}/>그라데이션</label>{selected.gradient?.enabled && <><p className="maker-note">시작색과 끝색 사이에 최대 6개의 색상을 추가할 수 있어요.</p><div className="maker-gradient-stops"><ColorPicker label="시작 색상" value={selected.color} onChange={color => change({color})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/>{(selected.gradient.midStops || []).map((stop,index) => <div className="maker-gradient-stop" key={index}><div className="maker-gradient-stop-head"><ColorPicker label={`중간 색상 ${index+1}`} value={stop.color} onChange={color => change({gradient:{...selected.gradient!, midStops:(selected.gradient?.midStops || []).map((item,i) => i === index ? {...item,color} : item)}})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/><button type="button" className="maker-gradient-remove" aria-label={`중간 색상 ${index+1} 삭제`} onClick={() => change({gradient:{...selected.gradient!, midStops:(selected.gradient?.midStops || []).filter((_,i) => i !== index)}})}><Trash2 size={14}/></button></div><label className="maker-effect-range"><span>위치 <b>{stop.offset}%</b></span><input type="range" min="0" max="100" step="1" aria-label={`중간 색상 ${index+1} 위치`} value={stop.offset} onChange={event => change({gradient:{...selected.gradient!, midStops:(selected.gradient?.midStops || []).map((item,i) => i === index ? {...item,offset:Number(event.target.value)} : item)}})}/></label></div>)}<ColorPicker label="끝 색상" value={selected.gradient.endColor} onChange={endColor => change({gradient:{...selected.gradient!, endColor}})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/><button type="button" className="maker-outline maker-full" disabled={(selected.gradient.midStops || []).length >= GRADIENT_MAX_COLORS - 2} onClick={() => change({gradient:{...selected.gradient!, midStops:[...(selected.gradient?.midStops || []), nextGradientStop(selected)]}})}>+ 색상 추가 ({2 + (selected.gradient.midStops || []).length}/{GRADIENT_MAX_COLORS})</button></div><label className="maker-effect-range"><span>방향 <b>{selected.gradient.angle}°</b></span><input type="range" min="-180" max="180" step="1" aria-label="그라데이션 방향" value={selected.gradient.angle} onChange={event => change({gradient:{...selected.gradient!, angle:Number(event.target.value)}})}/></label></>}</div>}
          </div>
          {selected.kind === "image" && <div className="maker-effect-group"><strong>이미지 효과</strong><label className="maker-effect-range"><span>가장자리 부드럽게 <b>{selected.imageEffects?.softEdge ?? 0}px</b></span><input type="range" min="0" max="30" step="1" aria-label="가장자리 부드럽게" value={selected.imageEffects?.softEdge ?? 0} onChange={event => change({imageEffects:{...selected.imageEffects, softEdge:Number(event.target.value)}})}/></label>{([ ["shadow", "그림자"], ["reflection", "반사"], ["glow", "네온 효과"] ] as const).map(([key, label]) => <label className="maker-effect-check" key={key}><input type="checkbox" checked={!!selected.imageEffects?.[key]} onChange={event => change({imageEffects:{...selected.imageEffects, [key]:event.target.checked}})}/>{label}</label>)}{selected.imageEffects?.glow && <ColorPicker label="네온 색상" value={selected.imageEffects.glowColor || "#36A6FF"} onChange={glowColor => change({imageEffects:{...selected.imageEffects, glowColor}})} onRemember={rememberUsedColor} recentColors={recentColors} disabled={selected.locked}/>}</div>}
          <div className="maker-property-section"><strong>크기와 회전</strong><div className="maker-prop-grid">{selected.kind !== "text" && numeric("너비", selected.width, "width", 10, 8192)}{selected.kind !== "text" && numeric("높이", selected.height, "height", 10, 8192)}{numeric("회전", selected.rotation, "rotation", -360, 360)}</div></div>
          {selected.kind !== "text" && <details className="maker-size-match"><summary><span>다른 개체와 크기 맞추기</span><ChevronDown size={16} /></summary><label className="maker-size-reference">기준 개체<select value={sizeReference} onChange={event => setSizeReference(event.target.value)}><option value="">기준 개체 선택</option>{objects.filter(object => object.id !== selected.id && object.kind !== "text").map(object => <option key={object.id} value={object.id}>{objectName(object)} · {Math.round(object.width)} × {Math.round(object.height)}</option>)}</select></label><div className="maker-actions"><button type="button" className="maker-outline" disabled={!objects.some(object => object.id === sizeReference && object.id !== selected.id)} onClick={() => { const other = objects.find(object => object.id === sizeReference); if (other) change(selected.kind === "image" ? { width: other.width, height: other.width * selected.height / selected.width } : { width: other.width }); }}>너비 맞추기</button><button type="button" className="maker-outline" disabled={!objects.some(object => object.id === sizeReference && object.id !== selected.id)} onClick={() => { const other = objects.find(object => object.id === sizeReference); if (other) change(selected.kind === "image" ? { height: other.height, width: other.height * selected.width / selected.height } : { height: other.height }); }}>높이 맞추기</button></div></details>}
          {selected.kind === "rect" && <details className="maker-corners"><summary><strong>모서리 둥글기</strong><ChevronDown size={16}/></summary><div className="maker-corners-head"><span>모서리 연결</span><button type="button" aria-pressed={cornersLinked} onClick={() => setCornersLinked(value => !value)}>{cornersLinked ? "연결됨" : "개별 조절"}</button></div><p className="maker-note">{cornersLinked ? "한 값을 바꾸면 네 모서리에 함께 적용돼요." : "모서리마다 둥글기를 따로 조절해요."}</p><div className="maker-corners-grid">{([ ["왼쪽 위", 0], ["오른쪽 위", 1], ["왼쪽 아래", 3], ["오른쪽 아래", 2] ] as const).map(([label, index]) => <label key={label}>{label}<span><input type="number" min="0" max={Math.floor(Math.min(selected.width, selected.height) / 2)} value={Math.round(Math.min((selected.cornerRadii || Array(4).fill(selected.cornerRadius || 0))[index], Math.min(selected.width, selected.height) / 2))} onChange={event => { const n = event.target.valueAsNumber; if (!Number.isFinite(n)) return; const value = clampNumber(n, 0, Math.floor(Math.min(selected.width, selected.height) / 2)); const radii: [number, number, number, number] = [...(selected.cornerRadii || [selected.cornerRadius || 0, selected.cornerRadius || 0, selected.cornerRadius || 0, selected.cornerRadius || 0])]; if (cornersLinked) radii.fill(value); else radii[index] = value; change({cornerRadii: radii, cornerRadius: undefined}); }}/><small>px</small></span></label>)}</div></details>}
          <div className="maker-actions"><button type="button" className="maker-outline" onClick={() => change({ flipped: !selected.flipped })} aria-pressed={selected.flipped}><FlipHorizontal2 size={16}/> 좌우 반전</button><button type="button" className="maker-outline" onClick={() => shiftLayer(1)} disabled={objects[objects.length - 1]?.id === selected.id}><ChevronUp size={16}/> 앞으로</button><button type="button" className="maker-outline" onClick={() => shiftLayer(-1)} disabled={objects[0]?.id === selected.id}><ChevronDown size={16}/> 뒤로</button></div>
          <div className="maker-property-section"><strong>위치</strong><div className="maker-prop-grid">{numeric("가로 위치", selected.x, "x", 0, width)}{numeric("세로 위치", selected.y, "y", 0, height)}</div><p className="maker-note">위치는 요소 중심을 기준으로 합니다.</p></div>
          {selected.kind !== "text" && selected.kind !== "image" && selected.kind !== "chart" && <div className="maker-shape-switch"><span>도형 변경</span>{SHAPES.map(shape => <button type="button" key={shape.kind} className={selected.kind === shape.kind ? "active" : ""} aria-pressed={selected.kind === shape.kind} onClick={() => change({kind:shape.kind})}>{shape.name}</button>)}</div>}
          <div className="maker-delete-area"><button type="button" className="maker-outline maker-delete" onClick={deleteObject}><Trash2 size={16}/> 삭제</button></div>
          </fieldset>
        </>}
        
        </div>
      </aside>
    </div>
    {splitTarget?.imageData && <ImageLayerSplitter imageData={splitTarget.imageData} onCancel={() => setSplitId(null)} onApply={applySplit}/>}
    {cropTarget?.imageData && <div className="maker-crop-overlay"><div className="maker-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="maker-crop-title"><h2 id="maker-crop-title">이미지 자르기</h2><p>남길 영역을 이미지 위에서 드래그해 선택해 주세요.</p><div className="maker-crop-image" onPointerDown={event => { const bounds = event.currentTarget.getBoundingClientRect(); const x = clampNumber((event.clientX - bounds.left) / bounds.width, 0, 1), y = clampNumber((event.clientY - bounds.top) / bounds.height, 0, 1); cropStart.current = { x, y }; setCropBox({ x, y, w: 0, h: 0 }); event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={event => { if (!cropStart.current) return; const bounds = event.currentTarget.getBoundingClientRect(); const x = clampNumber((event.clientX - bounds.left) / bounds.width, 0, 1), y = clampNumber((event.clientY - bounds.top) / bounds.height, 0, 1); setCropBox({ x: Math.min(x, cropStart.current.x), y: Math.min(y, cropStart.current.y), w: Math.abs(x - cropStart.current.x), h: Math.abs(y - cropStart.current.y) }); }} onPointerUp={() => { cropStart.current = null; }} onPointerCancel={() => { cropStart.current = null; }}><img src={cropTarget.imageData} alt="자르기 영역을 선택할 이미지" draggable={false}/><div className="maker-crop-selection" style={{ left: `${cropBox.x * 100}%`, top: `${cropBox.y * 100}%`, width: `${cropBox.w * 100}%`, height: `${cropBox.h * 100}%` }}/></div><p className="maker-note">현재 이미지를 기준으로 자릅니다. 적용 후 원본을 복원할 수 있어요.</p>{cropError && <p role="alert">{cropError}</p>}<div className="maker-actions"><button type="button" className="maker-outline" onClick={() => setCropId(null)}>취소</button><button type="button" className="btn btn-primary" onClick={applyCrop}>자르기 적용</button></div></div></div>}
    <p className="maker-bottom-note">나중에 이어서 편집하려면 저장 메뉴에서 작업 파일을 내려받으세요.</p>
  </>;
  const notify = useRef(onArtChange);
  notify.current = onArtChange;
  React.useLayoutEffect(() => {
    if (pageArt) advanceObjectIds(pageArt.objects);
  }, []);
  React.useLayoutEffect(() => {
    notify.current?.({objects,width,height,background,backgroundOpacity,backgroundImage});
  }, [objects,width,height,background,backgroundOpacity,backgroundImage]);
  if (pageArt) return <div className="design-maker course-art-tools">{renderTools()}</div>;
  return <main className={`page-shell design-maker${workspace.expanded ? " workspace-expanded" : ""}`}>
    <div className="maker-title-row">
      <span className="workspace-expanded-label">2차 디자인 작업 화면</span>
    <PageTitle title={stage === "brief" ? "2차 디자인 만들기" : "디자인 상세 수정"} subtitle={stage === "brief" ? "작업 크기를 정한 뒤 제작 방식을 선택하세요." : "요소를 선택해 위치와 색상, 텍스트를 수정해 보세요."} onBack={stage === "brief" ? (sampleMode ? exitSample : onBack) : () => setStage("brief")}/>

      <WorkspaceExpandButton expanded={workspace.expanded} onChange={workspace.setExpanded} buttonRef={workspace.toggleRef}/>
    </div>
    <DesignHandoff kind="design" preparing={stage==="brief"}
      prepare={()=>{
        if (Number(draftWidth)===width && Number(draftHeight)===height) return true;
        return applySize() === true;
      }}
      styleDraft={reference && (/^#[0-9a-f]{6}$/i.test(reference.bgColor) || (/^#[0-9a-f]{6}$/i.test(reference.accentColor) && objects.some(o=>o.kind==="circle"))) ? applyReferenceColors : undefined} takeSnapshot={takeHandoffSnapshot} restoreSnapshot={restoreHandoffSnapshot}
      enterEditor={() => { setToolPanel("add"); setStage("edit"); }}
      initialNotes={[positive, negative && `제외할 점: ${negative}`].filter(Boolean).join("\n")}
      disabled={busy || isLoadingImage || backgroundImageBusy}>
    {nextButton => stage === "brief" ? <>
      <SampleNotice onClick={sampleMode ? exitSample : loadSample} active={sampleMode}/>
      <div className={`maker-brief-grid maker-brief-shell ${width / height >= 2 ? "is-wide" : ""} ${briefPanelOpen ? "" : "brief-collapsed"}`}>
        <aside id="maker-request-panel" className="maker-panel maker-brief-settings" hidden={!briefPanelOpen}>
          <div className="maker-request-heading"><h2>작업 설정</h2><button type="button" className="maker-request-toggle" aria-expanded="true" aria-controls="maker-request-panel" onClick={() => setBriefPanelOpen(false)}>접기</button></div><p className="maker-note">참고 디자인과 요청 사항은 선택 항목입니다.</p>
          <label className="maker-label">작업 크기 <span>픽셀</span></label>
          <div className="maker-size"><label>가로<input type="number" value={draftWidth} min="100" max="4096" onChange={event => setDraftWidth(event.target.value)} /></label><span>×</span><label>세로<input type="number" value={draftHeight} min="100" max="4096" onChange={event => setDraftHeight(event.target.value)} /></label></div>
          <p className="guide-caption">크기는 다음 단계에서 자동으로 적용됩니다.</p>
          <button type="button" className={`maker-outline maker-full ${!sampleMode && guideStep === 0 ? "guide-focus" : ""}`} onClick={applySize}>크기 적용</button>
          <div className="maker-divider"/>
          <label className="maker-label" htmlFor="maker-brief-search">아카이브 레퍼런스</label>
          <input id="maker-brief-search" className={`maker-input ${!sampleMode && guideStep === 1 ? "guide-focus" : ""}`} value={referenceSearch} onChange={event => setReferenceSearch(event.target.value)} placeholder="작업명 · 요청번호 · ID 검색"/>
          <select className={`maker-input ${!sampleMode && guideStep === 1 ? "guide-focus" : ""}`} aria-label="레퍼런스 선택" value={referenceId} onChange={event => { setReferenceId(event.target.value); if (event.target.value && !sampleMode) setGuideStep(2); }}><option value="">참고할 작업 선택</option>{filtered.map(asset => <option key={asset.id} value={asset.id}>{asset.title} · {asset.id}</option>)}{reference && !filtered.some(asset => asset.id === reference.id) && <option value={reference.id}>{reference.title} · {reference.id}</option>}</select>
          {reference && <div className="maker-reference"><div><DesignThumbnail asset={reference}/></div><span><strong>{reference.title}</strong><small>{reference.id} · {reference.type}</small></span></div>}
          <label className="maker-label" htmlFor="maker-positive">반영할 점 <span>선택</span></label>
          <textarea id="maker-positive" className={`maker-input ${!sampleMode && guideStep === 2 ? "guide-focus" : ""}`} rows={3} value={positive} onChange={event => setPositive(event.target.value)} onBlur={() => { if (positive.trim() && guideStep === 2 && !sampleMode) setGuideStep(3); }} placeholder="예: 레퍼런스의 색상과 여백을 참고해 주세요."/>
          <label className="maker-label" htmlFor="maker-negative">제외할 점 <span>선택</span></label>
          <textarea id="maker-negative" className={`maker-input ${!sampleMode && guideStep === 3 ? "guide-focus" : ""}`} rows={3} value={negative} onChange={event => setNegative(event.target.value)} placeholder="예: 사진과 복잡한 장식은 빼 주세요."/>
          <p className="maker-note">샘플은 미리 제작한 예시라 요청을 바꿔도 자동으로 다시 만들어지지 않아요.</p>
          <div className="maker-brief-request-action">{nextButton}</div>
        </aside>
        <section className="maker-brief-preview" aria-label="디자인 전후 비교">
          {!briefPanelOpen && nextButton}<div className="maker-work-head"><div>{!briefPanelOpen && <button type="button" className="maker-request-toggle" aria-expanded="false" aria-controls="maker-request-panel" onClick={() => setBriefPanelOpen(true)}>설정 펼치기</button>}<strong>미리보기</strong><span>{width} × {height} px</span></div><EditorGuide guideId="design-brief" steps={DESIGN_BRIEF_GUIDE} active={visible && stage === "brief"}/></div>
          {sampleMode ? <>
            <div className="maker-compare" aria-label="샘플 전후 선택"><button type="button" className={comparison === "before" ? "active" : ""} aria-pressed={comparison === "before"} onClick={() => setComparison("before")}>1단계 · 텍스트 초안</button><button type="button" className={comparison === "after" ? "active" : ""} aria-pressed={comparison === "after"} onClick={() => setComparison("after")}>2단계 · 디자인 적용 예시</button></div>
            <div className="maker-brief-frame" style={previewFrameStyle}><div className="maker-brief-art" role="img" aria-label={comparison === "before" ? "텍스트만 배치된 샘플 초안" : "레퍼런스 스타일을 반영해 미리 제작한 샘플 디자인"} dangerouslySetInnerHTML={{__html: renderDesignSvg(width, height, comparison === "before" ? "#ffffff" : background, comparison === "before" ? beforeObjects : objects, comparison === "before" ? 1 : backgroundOpacity, comparison === "before" ? undefined : backgroundImage)}}/></div>
            <div className="maker-brief-footer"><p>{comparison === "before" ? "1단계: 텍스트만 있는 초안을 확인하세요." : "2단계: 색채학 레퍼런스 스타일을 반영한 샘플입니다."}</p>{comparison === "before" ? <button type="button" className="btn" onClick={() => setComparison("after")}>디자인 예시 보기</button> : <button type="button" className="btn" onClick={() => setStage("edit")}>샘플 편집</button>}</div>
          </> : <><div className="maker-brief-frame maker-brief-empty" style={previewFrameStyle}>{!previewMessageOutside && <><strong>디자인 결과를 여기에서 확인해요</strong><p>샘플 버튼을 눌러 텍스트 초안과 디자인 적용 예시를 비교해 보세요.</p></>}</div>{previewMessageOutside && <p className="maker-note">디자인 결과를 여기에서 확인해요. 샘플 버튼을 눌러 예시를 비교해 보세요.</p>}</>}
          <p role="status" className="maker-feedback">{message}</p>
        </section>
      </div>
    </> : <>
    <div className="maker-back-row"><button type="button" className="maker-outline" onClick={() => setStage("brief")}>← 디자인 방향으로 돌아가기</button>{sampleMode && <button type="button" className="maker-outline" onClick={exitSample}>샘플 종료</button>}<span>이 화면을 오가도 현재 작업은 유지됩니다.</span></div>
    <div className="maker-banner">직접 편집하는 체험 화면입니다. 레퍼런스 자동 분석과 AI 디자인 생성은 아직 연결되지 않았어요.</div>
    {renderTools()}
    </>}
    </DesignHandoff>
  </main>;
}

