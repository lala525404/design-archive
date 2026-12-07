import { applyDemoAction, createDemoProjects, updateDemoTitle } from "../src/lib/collaborationDemo";
import { CollaborationDemoView } from "../src/views/CollaborationDemoView";
import { pickScreenColor, screenColorPicker } from "../src/lib/screenColor";
import { rememberColor, parseRecentColors, RECENT_COLOR_LIMIT } from "../src/lib/recentColors";
import { readDesignProject } from "../src/lib/designProject";
import { jpegToPdf } from "../src/lib/designExport";
import { selectConnectedColor } from "../src/lib/imageLayers";
import { AI_NEWS_POSTS } from "../src/data/journalPosts";
import React from "react";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import {
  INITIAL_ASSETS as assets,
  INITIAL_SAN_DOLL_FONTS as fonts,
} from "../src/data/sampleAssets";
import { LandingView } from "../src/views/LandingView";
import { SearchView } from "../src/views/SearchView";
import { DetailView } from "../src/views/DetailView";
import { UploadView } from "../src/views/UploadView";
import { PromptStudioView } from "../src/views/PromptStudioView";
import { DesignMakerView, makeDesignSample, makeDesignSampleOriginal } from "../src/views/DesignMakerView";
import { EditorGuide } from "../src/components/EditorGuide";
import { renderDesignSvg, resizeDesign, snapPosition, shapePath, rectanglePath, defaultShapeSize, renderChartContent, scaleObjectFromCenter, rotationHandleSide, gradientDefinition, renderImageContent, textAlignment, gradientStops, nextGradientStop, GRADIENT_MAX_COLORS } from "../src/lib/designEditor";
import { CourseSlidePreview, courseSlideClassName, makeSampleSlides, makeTemplateSlide, sampleProgressAt, showSampleJobIndicator, slideTemplates, toggleReference, tableCellBackground } from "../src/views/CourseStudioView";
import { LicenseManagementView } from "../src/views/LicenseManagementView";
import { NamingRuleView } from "../src/views/NamingRuleView";
import { SERVICES, guessType, normalizeTool } from "../src/lib/taxonomy";
import { buildFolderName, parseDeliverable, parseProjectFolder } from "../src/lib/naming";
import {
  findSameWork,
  nextVersion,
  parseNasPath,
  withVersion,
} from "../src/lib/versions";
// Screen sampling must start immediately in the click handler and honor cancellation.
let screenPickerOpened = false;
let seenSignal: AbortSignal | undefined;
class TestEyeDropper {
  open(options?: {signal?: AbortSignal}) { screenPickerOpened = true; seenSignal = options?.signal; return Promise.resolve({sRGBHex:"#a1b2c3"}); }
}
const colorAbort = new AbortController();
const sampledColor = pickScreenColor(TestEyeDropper, colorAbort.signal);
assert.equal(screenPickerOpened, true, "Native picker starts synchronously for browser user activation");
assert.equal(seenSignal, colorAbort.signal);
assert.equal(await sampledColor, "#A1B2C3");
class CancelEyeDropper { open() { return Promise.reject(new DOMException("Cancelled", "AbortError")); } }
await assert.rejects(pickScreenColor(CancelEyeDropper), {name:"AbortError"});
class InvalidEyeDropper { open() { return Promise.resolve({sRGBHex:"bad"}); } }
await assert.rejects(pickScreenColor(InvalidEyeDropper), /Invalid color/);
assert.equal(screenColorPicker(), null, "Unsupported or server environments fall back to manual color selection");
// The collaboration sample is local-only and enforces each role's workflow.
const [sampleCourse, sampleBanner] = createDemoProjects();
assert.equal(applyDemoAction(sampleCourse, "designer", "request"), sampleCourse);
assert.equal(applyDemoAction(sampleCourse, "designer", "start"), sampleCourse);
const titledDraft = updateDemoTitle(sampleCourse, "planner", "새 교안 제목");
assert.equal(titledDraft.versions[0].coverTitle, "새 교안 제목");
assert.equal(updateDemoTitle(titledDraft, "designer", "변경 불가"), titledDraft);
const demoRequested = applyDemoAction(titledDraft,"planner","request");
assert.equal(demoRequested.status,"requested");
assert.equal(updateDemoTitle(demoRequested,"planner","변경 불가"),demoRequested);
const demoWorking = applyDemoAction(demoRequested,"designer","start");
assert.equal(applyDemoAction(demoWorking,"designer","submit"),demoWorking);
const demoPrepared = applyDemoAction(demoWorking,"designer","apply");
const demoReview = applyDemoAction(demoPrepared,"designer","submit");
assert.equal(demoReview.status,"review");
assert.equal(demoReview.versions.length,2);
assert.equal(demoReview.versions[0].styled,false);
assert.equal(demoReview.versions[1].styled,true);
assert.equal(demoReview.versions[1].coverTitle,"새 교안 제목");
assert.equal(applyDemoAction(demoReview,"designer","approve"),demoReview);
const demoRevision = applyDemoAction(demoReview,"planner","revise");
const demoWorkingAgain = applyDemoAction(demoRevision,"designer","start");
const demoReviewAgain = applyDemoAction(applyDemoAction(demoWorkingAgain,"designer","apply"),"designer","submit");
assert.equal(demoReviewAgain.versions.length,3);
assert.equal(demoReviewAgain.versions[2].revised,true);
assert.equal(applyDemoAction(demoReviewAgain,"planner","approve").status,"approved");
assert.equal(sampleBanner.status,"draft", "Other sample work remains independent");
const collaborationMarkup = renderToStaticMarkup(<CollaborationDemoView onBack={() => {}}/>);
assert.ok(collaborationMarkup.includes("체험용 샘플") && collaborationMarkup.includes("실제 전달·공유·저장은 되지 않아요"));
assert.ok(collaborationMarkup.includes("기획자 시점") && collaborationMarkup.includes("디자이너 시점") && collaborationMarkup.includes("디자인 요청 보내기"));
assert.ok(collaborationMarkup.includes("작업 화면 크게 열기"), "The collaboration board exposes the focused workspace");
const recentPalette = Array.from({length: 14}, (_, index) => `#${index.toString(16).padStart(6, "0")}`).reduce(rememberColor, [] as string[]);
assert.equal(recentPalette.length, RECENT_COLOR_LIMIT);
assert.equal(recentPalette[0], "#00000D");
assert.equal(recentPalette.at(-1), "#000002");
const reusedPalette = rememberColor(recentPalette, "#00000a");
assert.equal(reusedPalette[0], "#00000A");
assert.equal(reusedPalette.length, RECENT_COLOR_LIMIT);
assert.equal(reusedPalette.filter(color => color === "#00000A").length, 1);
assert.deepEqual(rememberColor(reusedPalette, "not-a-color"), reusedPalette);
assert.deepEqual(parseRecentColors('["#abcDEF", "#ABCDEF", "bad", "#123456"]'), ["#ABCDEF", "#123456"]);
assert.deepEqual(parseRecentColors("not json"), []);
const colorPixels = new Uint8ClampedArray([255,255,255,255, 255,255,255,255, 0,0,0,255, 255,255,255,255, 0,0,0,255, 255,255,255,255]);
assert.deepEqual(Array.from(selectConnectedColor(colorPixels,3,2,0,0,0)),[1,1,0,1,0,0], "Only adjacent matching pixels are selected");
assert.deepEqual(Array.from(selectConnectedColor(colorPixels,3,2,2,1,0)),[0,0,0,0,0,1], "Disconnected matching pixels stay separate");
assert.equal(selectConnectedColor(new Uint8ClampedArray([255,255,255,0]),1,1,0,0,30)[0],0,"Transparent seed selects nothing");
// Spacing must survive project round-trips and match the SVG used for image/PDF export.
const spacingText = { id:"spacing", kind:"text" as const, x:100, y:100, width:160, height:100, rotation:0, flipped:false, color:"#191919", text:"첫 줄\n둘째 줄", fontSize:40, letterSpacing:-2, lineHeight:1.5 };
// Object and chart transparency, shape gradients, alignment and effects stay in exported SVG.
const gradientShape = {id:"gradient", kind:"rect" as const, x:50, y:50, width:80, height:40, rotation:0, flipped:false, color:"#FF0000", opacity:0.4, gradient:{enabled:true, endColor:"#0000FF", angle:0}};
assert.match(gradientDefinition(gradientShape, "test-gradient"), /stop-color="#FF0000"/);
const gradientSvg = renderDesignSvg(100, 100, "#ffffff", [gradientShape], 0);
assert.match(gradientSvg, /<g opacity="0"><rect/);
assert.match(gradientSvg, /opacity="0.4"/);
assert.match(gradientSvg, /linearGradient id="export-gradient-0"/);
assert.match(gradientSvg, /stop-color="#0000FF"/);
assert.equal(GRADIENT_MAX_COLORS, 8);
assert.deepEqual(nextGradientStop(gradientShape), {color:"#800080",offset:50});
const multiGradient = {...gradientShape, gradient:{...gradientShape.gradient,midStops:[{color:"#00FF00",offset:70},{color:"#FFFF00",offset:25}]}};
assert.deepEqual(gradientStops(multiGradient).map(stop => stop.offset), [0,25,70,100]);
const multiSvg = renderDesignSvg(100,100,"#ffffff",[multiGradient]);
assert.match(multiSvg, /<stop offset="25%" stop-color="#FFFF00"\/><stop offset="70%" stop-color="#00FF00"/);
assert.equal(nextGradientStop(multiGradient).offset,48);

assert.deepEqual(textAlignment({...spacingText, textAlign:"left"}), {anchor:"start", x:-80});
assert.deepEqual(textAlignment({...spacingText, textAlign:"right"}), {anchor:"end", x:80});
assert.deepEqual(textAlignment({...spacingText, textAlign:"none"}), {anchor:"middle", x:0});
const alignedSvg = renderDesignSvg(1200,675,"#ffffff", [{...spacingText, textAlign:"right"}]);
assert.match(alignedSvg, /text-anchor="end"/);
assert.match(alignedSvg, /<tspan x="80"/);
const tinyPng = "data:image/png;base64,iVBORw0KGgo=";
const fxImage = {id:"img",kind:"image" as const,x:50,y:50,width:40,height:40,rotation:0,flipped:false,color:"#000000",imageData:tinyPng,imageEffects:{softEdge:8,shadow:true,reflection:true,glow:true,glowColor:"#FF00FF"}};
const imageFx = renderImageContent(fxImage, "test-image");
assert.match(imageFx, /feGaussianBlur/);
assert.match(imageFx, /result="shadow"/);
assert.match(imageFx, /flood-color="#FF00FF"/);
assert.match(imageFx, /mask="url\(#test-image-mask\)"/);
const withBackground = renderDesignSvg(100,100,"#ffffff",[],0.5,tinyPng);
assert.match(withBackground, /<g opacity="0.5">/);
assert.match(withBackground, /preserveAspectRatio="xMidYMid slice"/);
assert.doesNotMatch(renderDesignSvg(100,100,"#ffffff",[],1,"https://bad.example/a.png"), /bad\.example/);
const chartWithAlpha = {id:"chart-opacity", kind:"chart" as const, chartType:"horizontal" as const,x:0,y:0,width:100,height:100,rotation:0,flipped:false,color:"#FF0000",chartBackground:"#ABCDEF",chartBackgroundOpacity:0.25,chartData:[{label:"A",value:4,color:"#00FF00",opacity:0.3}]};
const chartAlphaSvg = renderChartContent(chartWithAlpha);
assert.match(chartAlphaSvg, /fill="#ABCDEF" fill-opacity="0.25"/);
assert.match(chartAlphaSvg, /fill="#00FF00" fill-opacity="0.3"/);
const tableSlide = {...makeTemplateSlide("table",1), tableHeaderColor:"#FF0000", tableHeaderOpacity:0.5, tableBodyOpacity:0};
assert.equal(tableCellBackground(tableSlide,true), "rgba(255, 0, 0, 0.5)");
assert.equal(tableCellBackground(tableSlide,false), "rgba(255, 255, 255, 0)");
const spacingProject = {format:"design-archive", version:1, width:1200, height:675, background:"#ffffff", objects:[spacingText]};
assert.deepEqual(readDesignProject(JSON.stringify(spacingProject)).objects[0], spacingText);
const enhancedProject = {...spacingProject, backgroundOpacity:0, backgroundImage:tinyPng, objects:[multiGradient, fxImage, chartWithAlpha]};
assert.deepEqual(readDesignProject(JSON.stringify(enhancedProject)).objects, enhancedProject.objects);
assert.equal(readDesignProject(JSON.stringify(enhancedProject)).backgroundImage,tinyPng);
assert.throws(() => readDesignProject(JSON.stringify({...enhancedProject, backgroundOpacity:2})));
assert.throws(() => readDesignProject(JSON.stringify({...enhancedProject, objects:[{...multiGradient,gradient:{...multiGradient.gradient,midStops:[{color:"#FFFFFF",offset:101}]}}]})));

assert.throws(() => readDesignProject(JSON.stringify({...enhancedProject, backgroundImage:"https://bad.example/a.png"})));

const spacingSvg = renderDesignSvg(1200, 675, "#ffffff", [spacingText]);
assert.match(spacingSvg, /letter-spacing="-2"/);
assert.match(spacingSvg, /<tspan x="0" y="-30">첫 줄<\/tspan><tspan x="0" y="30">둘째 줄<\/tspan>/);
const legacySpacingSvg = renderDesignSvg(1200, 675, "#ffffff", [{...spacingText, letterSpacing:undefined, lineHeight:undefined}]);
assert.match(legacySpacingSvg, /letter-spacing="0"/);
assert.match(legacySpacingSvg, /y="-24"/);
const draggedText = scaleObjectFromCenter(spacingText, 2);
assert.equal(draggedText.width, 320);
assert.equal(draggedText.height, 200);
assert.equal(draggedText.fontSize, 80);
assert.equal(draggedText.letterSpacing, -4);
assert.equal(draggedText.lineHeight, 1.5);
assert.equal(scaleObjectFromCenter(spacingText, 1000).fontSize, 1000, "Text size respects its maximum while scaling");
assert.equal(rotationHandleSide({...spacingText, y:100}, 500, 500, 25, 8), 1);
assert.equal(rotationHandleSide({...spacingText, y:475}, 500, 500, 25, 8), -1);
const scaledSpacingText = resizeDesign([spacingText], 1200, 675, 2400, 1350)[0];
assert.equal(scaledSpacingText.letterSpacing, -4);
assert.equal(scaledSpacingText.lineHeight, 1.5);
assert.throws(() => readDesignProject(JSON.stringify({...spacingProject, objects:[{...spacingText, lineHeight:0}]})));
const testPdf = jpegToPdf(new Uint8Array([255,216,255,217]), 1200, 675);
const pdfText = new TextDecoder("latin1").decode(testPdf);
assert.ok(pdfText.startsWith("%PDF-1.4") && pdfText.includes("/MediaBox [0 0 900 506.25]") && pdfText.includes("/DCTDecode"), "PDF embeds image at matching aspect ratio");
const xrefOffset = Number(pdfText.match(/startxref\n(\d+)/)?.[1]);
assert.equal(pdfText.slice(xrefOffset, xrefOffset + 4), "xref", "PDF cross-reference offset uses byte positions");
const savedProject = { format: "design-archive", version: 1, width: 1200, height: 675, background: "#ffffff", objects: [
  { id: "added-9", kind: "chart", x: 50, y: 50, width: 200, height: 100, rotation: 0, flipped: false, color: "#246bfd", chartType: "line", chartData: [{ label: "교육", value: 12, color: "#ff0000" }] },
] };
assert.deepEqual(readDesignProject(JSON.stringify(savedProject)).objects, savedProject.objects);
assert.throws(() => readDesignProject(JSON.stringify({ ...savedProject, version: 2 })));
assert.throws(() => readDesignProject(JSON.stringify({ ...savedProject, objects: [{ ...savedProject.objects[0], kind: "image", imageData: "https://example.org/test.png" }] })));
const noop = () => {};
const guideHtml = renderToStaticMarkup(<EditorGuide guideId="test" steps={[{title:"안내", description:"도움말"}]}/>);
assert.ok(guideHtml.includes("사용 방법") && guideHtml.includes('aria-expanded="false"'), "Guide can be reopened with an accessible button");
const sampleSlides = makeSampleSlides();
assert.deepEqual(sampleSlides.map(slide => slide.variant), ["cover", "contents", "section", "body", "table"], "Sample contains all five page types in order");
assert.ok(sampleSlides[1].title && sampleSlides[1].body.includes("03"), "Contents slide retains its title and three items");
assert.ok(courseSlideClassName(sampleSlides[1]).split(" ").includes("course-variant-contents"), "Contents slide uses a namespaced style");
assert.ok(!courseSlideClassName(sampleSlides[1]).split(" ").includes("contents"), "Contents slide avoids the display:contents utility");
for (const [index, slide] of sampleSlides.entries()) {
  for (const editable of [false, true]) {
    const html = renderToStaticMarkup(<CourseSlidePreview slide={slide} pageNumber={index + 1} editable={editable} />);
    assert.ok(html.includes(courseSlideClassName(slide)) && html.includes(slide.title), "Each sample slide renders its own bounded preview and title");
    if (slide.variant === "table") assert.ok(html.includes("<table") && html.includes("실천 방법") && html.includes("확인"), "Table slide renders its cells");
    else assert.ok(html.includes(slide.body.split("\n")[0]), "Each sample slide renders its body");
  }
}
assert.deepEqual(slideTemplates.map(template => makeTemplateSlide(template.variant, 99).variant), ["cover", "contents", "section", "body", "table"], "Each picker option creates its own page type");
assert.equal(makeTemplateSlide("table", 99).table?.[1][1], "설명을 입력하세요", "New table page has editable cells");
assert.deepEqual([sampleProgressAt(0), sampleProgressAt(4000), sampleProgressAt(8000), sampleProgressAt(10000)], [0, 2, 5, 5], "Sample progress is bounded and completes");
assert.equal(showSampleJobIndicator(true, "complete"), false, "Do not show a redundant sample button inside the course tool");
assert.equal(showSampleJobIndicator(false, "complete"), true, "Completed sample remains accessible from other menus");
assert.equal(showSampleJobIndicator(false, "idle"), false, "Do not show an indicator without a sample");
assert.equal(defaultShapeSize(1200, 675), 202.5, "New shapes use a common width and height on landscape canvases");
assert.equal(defaultShapeSize(400, 1600), 88, "New shapes fit portrait canvases without distortion");
const chartFixture = { id:"chart", kind:"chart" as const, chartType:"horizontal" as const, chartData:[{label:"A&B",value:25},{label:"교육",value:50}], x:100, y:100, width:320, height:200, rotation:0, flipped:false, color:"#246BFD" };
assert.ok(renderChartContent(chartFixture).includes("A&amp;B") && renderChartContent(chartFixture).includes('width="100"'), "Chart uses the entered label and proportional value");
assert.ok(renderDesignSvg(400,300,"#fff",[chartFixture]).includes("교육"), "Export includes chart data");
assert.ok(renderChartContent({...chartFixture,chartType:"line"}).includes("polyline"), "Line chart draws a line");
const multiColorChart = {...chartFixture,chartData:[{label:"A",value:25,color:"#FF0000"},{label:"B",value:50,color:"#00AA00"}]};
assert.ok(renderChartContent(multiColorChart).includes('fill="#FF0000"') && renderChartContent(multiColorChart).includes('fill="#00AA00"'), "Bar items use independent colors");
assert.ok(renderChartContent({...multiColorChart,chartType:"line"}).includes('fill="#00AA00"'), "Line points use independent colors");
assert.ok(renderDesignSvg(400,300,"#fff",[multiColorChart]).includes('fill="#FF0000"'), "Export preserves item colors");
const cornerRect = { width: 100, height: 60, cornerRadii: [2, 4, 6, 8] as [number, number, number, number] };
const cornerPath = rectanglePath(cornerRect);
assert.ok(cornerPath.includes("M -48 -30") && cornerPath.includes("H 46") && cornerPath.includes("H -42"), "Each rectangle corner has an independent radius");
assert.ok(rectanglePath({width:100,height:60,cornerRadius:10}).includes("M -40 -30"), "Legacy equal corner radius still renders");
const snapShape = { id: "shape-a", kind: "rect" as const, x: 40, y: 40, width: 20, height: 20, rotation: 0, flipped: false, color: "#000000" };
const snapTarget = { ...snapShape, id: "shape-b", x: 100, y: 100 };
const aligned = snapPosition(snapShape, 81, 101, [snapTarget], 400, 400, 3);
assert.equal(aligned.x, 80, "Shape edge snaps to another shape edge");
assert.equal(aligned.y, 100, "Shape center snaps to another shape center");
assert.equal(snapPosition(snapShape, 70, 70, [snapTarget], 400, 400, 3).guideX, null, "Distant objects do not snap");
for (const kind of ["flower", "star", "triangle", "hexagon", "heart"] as const) {
  assert.ok(shapePath(kind, 100, 100).endsWith("Z"), `${kind} has a closed path`);
  assert.ok(renderDesignSvg(200, 200, "#fff", [{ ...snapShape, kind }]).includes("<path"), `${kind} appears in the exported design`);
}
const editorObject = { id: "t", kind: "text" as const, x: 50, y: 25, width: 80, height: 20, rotation: 30, flipped: true, color: "#191919", text: "<제목> & 본문", fontSize: 20 };
const scaledObject = resizeDesign([editorObject], 100, 50, 200, 100)[0];
assert.equal(scaledObject.x, 100, "Resizing the canvas scales element position");
assert.equal(scaledObject.fontSize, 40, "Resizing the canvas scales text");
const exportedSvg = renderDesignSvg(200, 100, "#ffffff", [scaledObject]);
assert.ok(exportedSvg.includes("&lt;제목&gt; &amp; 본문") && exportedSvg.includes("scale(-1 1)") && exportedSvg.includes("rotate(30)"), "SVG export escapes text and preserves flip and rotation");
const makerBriefMarkup = renderToStaticMarkup(<DesignMakerView allAssets={assets} onBack={noop} />);
assert.ok(makerBriefMarkup.includes("직접 제작 화면 열기"), "Brief screen links directly to the manual editor");
assert.ok(makerBriefMarkup.includes("샘플로 사용해 보기") && makerBriefMarkup.includes("반영할 점") && makerBriefMarkup.includes("제외할 점"), "Brief includes sample and positive and negative inputs");
const makerBefore = makeDesignSampleOriginal(1200, 675), makerAfter = makeDesignSample(1200, 675);
assert.deepEqual(makerBefore.map(object => object.text), makerAfter.filter(object => object.kind === "text").map(object => object.text), "Before and after show the same text");
assert.ok(makerBefore.every(object => object.kind === "text") && makerAfter.some(object => object.kind === "circle"), "Sample contrasts text-only source with a designed result");
const editorMarkup = renderToStaticMarkup(<DesignMakerView allAssets={assets} onBack={noop} initialStage="edit" />);
assert.ok(editorMarkup.includes('aria-label="텍스트 정렬"') && editorMarkup.includes('정렬 없음'), "Text alignment options are visible");
assert.ok(editorMarkup.includes('배경 이미지 추가') && editorMarkup.includes('작업 배경 투명도'), "Background image and transparency controls are present");

assert.ok(editorMarkup.includes('aria-label="색상 선택"') && editorMarkup.includes('aria-label="배경색 선택"'), "Object and background colors expose palette controls");
assert.equal((editorMarkup.match(/aria-label="크기 조절 손잡이"/g) || []).length, 4, "Selected text has four resize handles");
assert.ok(editorMarkup.includes('aria-label="개체 좌우 반전"') && editorMarkup.includes('aria-label="개체 회전"'), "Object controls offer flip and rotation");
const quickbarMarkup = editorMarkup.split('aria-label="선택한 개체 빠른 설정"')[1].split('class="maker-canvas-wrap"')[0];
assert.ok(!quickbarMarkup.includes('>좌우 반전<') && !quickbarMarkup.includes('aria-label="회전 각도"'), "Rotation and flip are not repeated in the top toolbar");
assert.ok(editorMarkup.includes("저장") && editorMarkup.includes("아카이브 레퍼런스") && editorMarkup.includes("좌우 반전"), "Design editor exposes reference, export and transform controls");
assert.deepEqual(toggleReference(["a", "b", "c"], "d"), ["a", "b", "c"], "At most three references");
assert.deepEqual(toggleReference(["a", "b", "c"], "b"), ["a", "c"], "Selected reference can be removed");
assert.deepEqual(toggleReference(["a", "c"], "d"), ["a", "c", "d"], "A different reference can be selected after removal");
const search = (query: string, records = assets) =>
  renderToStaticMarkup(
    <SearchView
      assets={records}
      searchQuery={query}
      onSearchChange={noop}
      onSelectAsset={noop}
      onOpenPromptStudio={noop}
      onOpenMenu={noop}
      onNavigateHome={noop}
      initialUnit="file"
    />,
  );
// 결과 수는 툴바의 숫자로 센다 (화면에는 한 페이지 분량만 그린다)
const resultCount = (html: string) =>
  Number(html.match(/<strong>(\d+)<\/strong>개의 파일/)?.[1] ?? 0);
const renderedCount = (html: string) =>
  (html.match(/class="asset-item"/g) || []).length;
assert.equal(
  resultCount(search("")),
  assets.length,
  "All original samples remain searchable",
);
assert.equal(assets.length, 40, "40 sample files");
assert.equal(renderedCount(search("")), 9, "Results are paged 9 per page by default");
assert.ok(search("").includes('class="pager"'), "Pager shows when results exceed one page");
assert.equal(
  resultCount(search("색채학 상세페이지")),
  2,
  "Multi-word search matches project and type (PC + MO)",
);
assert.equal(
  resultCount(search("상세페이지 MO")),
  assets.filter((a) => ["상세페이지"].includes(a.type) && a.device === "MO").length,
  "PC/MO is searchable",
);
assert.equal(
  resultCount(search("아이티뱅크")),
  assets.filter((a) => a.service === "02_아이티뱅크").length,
  "Service folder name is searchable",
);
assert.equal(
  resultCount(search("피그마")),
  assets.filter((a) => a.tools.includes("피그마")).length,
  "Tool search",
);
assert.equal(
  resultCount(search("산돌 사용")),
  assets.filter((a) => a.hasSandoll).length,
  "Sandoll quick search",
);
assert.equal(resultCount(search("존재하지않는작업")), 0, "Empty state");
const punctuationAsset = { ...assets[0], title: "색채학 (기초)" };
assert.equal(
  resultCount(search("(", [punctuationAsset])),
  1,
  "Literal punctuation must not cause regex errors",
);
const pages = [
  <LandingView
    assets={assets}
    onSearch={noop}
    onOpenMenu={noop}
    onSelectAsset={noop}
    onNavigateToLicense={noop}
  />,
  <DetailView
    asset={assets[0]}
    onBack={noop}
    onSimilarSearch={noop}
    onOpenPromptStudio={noop}
    onUpdateAsset={noop}
    onOpenMenu={noop}
    userRole="designer"
    allAssets={assets}
    onSelectAsset={noop}
  />,
  <UploadView onBack={noop} onSubmit={noop} />,
  <PromptStudioView
    initialAsset={assets[0]}
    allAssets={assets}
    onBack={noop}
    onOpenMenu={noop}
  />,
  <LicenseManagementView
    fonts={fonts}
    assets={assets}
    onBack={noop}
    onOpenMenu={noop}
    onSelectAsset={noop}
  />,
  <NamingRuleView onBack={noop} onOpenMenu={noop} />,
];
const courseStudio = renderToStaticMarkup(pages[3]);
assert.ok(courseStudio.includes("샘플로 사용해 보기"), "Sample walkthrough is available");
assert.ok(courseStudio.includes("AI 디자인 생성은 아직 연결되지 않았어요"), "Unconnected AI is clearly disclosed");
const sampleNotice = (html: string) => html.match(/<div class="shared-sample-notice">[\s\S]*?<\/div>/)?.[0];
assert.ok(sampleNotice(courseStudio) && sampleNotice(courseStudio) === sampleNotice(makerBriefMarkup), "Both tools render the same sample notice");
const landing = renderToStaticMarkup(pages[0]);

assert.ok(
  search("").includes("design-thumbnail"),
  "Search keeps the original asset previews",
);
for (const page of pages) {
  const html = renderToStaticMarkup(page);
  assert.ok(html.includes("<main"));
  assert.ok(!/[\u3040-\u30ff]/.test(html), "No Japanese UI copy");
}
for (const asset of assets) {
  const html = renderToStaticMarkup(
    <DetailView
      asset={asset}
      onBack={noop}
      onSimilarSearch={noop}
      onOpenPromptStudio={noop}
      onUpdateAsset={noop}
      onOpenMenu={noop}
      userRole="designer"
      allAssets={assets}
      onSelectAsset={noop}
    />,
  );
  assert.ok(html.includes(asset.title));
  assert.ok(html.includes(asset.fileName));
  assert.ok(html.includes(asset.filePath));
}

// Landing: folder with recent thumbnails, search inside, title, register pill
assert.equal((landing.match(/class="folder-card /g) || []).length, 5, "Five recent cards in the folder");
assert.ok(landing.includes('role="search"'), "Search lives inside the folder");
assert.ok(landing.includes("디자인 자산 아카이브"), "Title");
assert.ok(landing.includes("등록하기"), "Register pill");
assert.ok(landing.includes("둘러보기"), "Browse pill for first-time visitors");
for (const q of ["색채학", "아이티뱅크", "상세페이지 MO", "산돌 사용"]) {
  assert.ok(resultCount(search(q)) > 0, `Suggestion ${q} returns results`);
}
// NAS path parsing and version detection (new naming rule)
const sampleFolder = "260120_15832_색채학 과정_산돌-AI_김다은";
assert.deepEqual(
  (({ service, year, project, requestNo, designer, resources }) => ({ service, year, project, requestNo, designer, resources }))(
    parseNasPath(`\\\\NAS\\디자인\\2026\\05_평생\\${sampleFolder}\\`),
  ),
  { service: "05_평생", year: "2026", project: "색채학 과정", requestNo: "15832", designer: "김다은", resources: ["산돌", "AI"] },
  "Windows NAS path with new project folder",
);
assert.equal(parseNasPath(`\\\\NAS\\디자인\\05_평생\\2026\\${sampleFolder}\\`).service, "05_평생", "Old service-then-year order still parses");
assert.equal(parseNasPath("/09_마케팅/261026_27702_가을 프로모션_산돌-AI_박정은/").year, "2026", "Year from folder date when no year folder");
assert.equal(
  findSameWork(assets, `/2026/05_평생/${sampleFolder}/`, "15832_상세_PC_v04.png")?.id,
  "asset-1",
  "Same folder + same type/device is a new version",
);
assert.equal(
  findSameWork(assets, `/2026/05_평생/${sampleFolder}/`, "15832_상세_MO_v03.png")?.id,
  "asset-2",
  "MO version is tracked separately from PC",
);
assert.equal(
  findSameWork(assets, `/2026/05_평생/${sampleFolder}/`, "15832_배너-서브_PC_v01.png"),
  undefined,
  "A different banner in the same project is a new work",
);
// Real folder names used before the rule (legacy) are still readable
const legacy = [
  ["260102_평생교육이용권 홍보페이지(11340)_산돌,게티,기타라이선스_방수림", "11340", "평생교육이용권 홍보페이지", "산돌-게티-기타", "방수림"],
  ["260108_메인모바일 강사 배너 4종(김기영,이순권,윤관식,김현웅)(12036)_산돌,게티_방수림", "12036", "메인모바일 강사 배너 4종", "산돌-게티", "방수림"],
  ["260805_[평생교육원] 미국변호사 상품 상세페이지_산돌,GPT_박정은", "", "미국변호사 상품 상세페이지", "산돌-AI", "박정은"],
  ["260810_[교육운영팀] 신협중앙회 9월 추천과정 팝업_산돌게티_양현보", "", "신협중앙회 9월 추천과정 팝업", "산돌-게티", "양현보"],
] as const;
for (const [name, req, proj, res, des] of legacy) {
  const f = parseProjectFolder(name);
  assert.equal(f.requestNo, req, name);
  assert.equal(f.project, proj, name);
  assert.equal(f.resources.join("-"), res, name);
  assert.equal(f.designer, des, name);
  assert.equal(f.followsRule, false);
}
assert.equal(
  buildFolderName(parseProjectFolder(legacy[0][0])),
  "260102_11340_평생교육이용권 홍보페이지_산돌-게티-기타_방수림",
  "Legacy name converts to the new rule",
);
assert.deepEqual(
  (({ id, type, label, device, version, followsRule }) => ({ id, type, label, device, version, followsRule }))(parseDeliverable("21076_배너-메인_PC_v01.png")),
  { id: "21076", type: "배너", label: "메인", device: "PC", version: "v01", followsRule: true },
);
assert.equal(parseDeliverable("27651_PPT_v02.pptx").type, "PPT");
assert.equal(parseDeliverable("21076_상세_v01.png").followsRule, false, "PC/MO required for pages");
assert.deepEqual(guessType("2026_색채학_상세페이지MO_피그마_김다은_v01.png"), { type: "상세페이지", device: "MO" });
assert.deepEqual(guessType("2026_HRD_제안서_AI_김다은_v02.pptx"), { type: "PPT", device: undefined });
assert.equal(normalizeTool("Photoshop"), "포토샵");
assert.equal(normalizeTool("GPT"), "AI");
assert.equal(nextVersion("v03"), "v04");
assert.equal(withVersion("a_b_c_d_v03.png", "v04"), "a_b_c_d_v04.png");
assert.equal(resultCount(search("장소 변경")), 4, "Version change reasons are searchable");
for (const service of SERVICES)
  assert.ok(assets.some((a) => a.service === service), `Sample covers ${service}`);
const uploadHtml = renderToStaticMarkup(
  <UploadView assets={assets} onBack={noop} onSubmit={noop} />,
);
assert.ok(uploadHtml.includes("NAS 프로젝트 폴더"), "Upload asks for the NAS path");

// 주간 AI 뉴스 데이터 검사 (매주 자동으로 추가되는 파일)
{
  const news = AI_NEWS_POSTS;
  assert.ok(news.length > 0, "AI news has at least one post");
  const ids = new Set(news.map((p) => p.id));
  assert.equal(ids.size, news.length, "AI news ids are unique");
  for (const p of news) {
    assert.equal(p.category, "AI 뉴스", `${p.id} category`);
    assert.ok(p.title && p.summary && p.body.includes("## "), `${p.id} has title, summary, sections`);
    assert.match(p.date, /^\d{4}-\d{2}-\d{2}$/, `${p.id} date format`);
    assert.ok((p.sources ?? []).length > 0 && p.sources!.every((s) => /^https?:\/\//.test(s.url)), `${p.id} has sources`);
    assert.ok(Array.isArray(p.likes) && Array.isArray(p.comments) && Array.isArray(p.tags), `${p.id} arrays`);
  }
  const dates = news.map((p) => p.date);
  assert.deepEqual([...dates].sort().reverse(), dates, "AI news is newest first");
}

console.log(
  "PASS: search, 7 views, 40 samples, naming rule + legacy names, folder landing, services, NAS path, PC/MO, versions, AI news, paging",
);


