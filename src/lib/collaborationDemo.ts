export type DemoRole = "planner" | "designer";
export type DemoStatus = "draft" | "requested" | "working" | "review" | "revision" | "approved";
export type DemoPage = "cover" | "contents" | "body";
export type DemoVersion = { id: string; label: string; styled: boolean; description: string; coverTitle: string; revised?: boolean };
export type DemoComment = { id: number; author: DemoRole; page: DemoPage; version: string; text: string };
export type DemoProject = {
  id: string; title: string; type: string; summary: string; size: string; status: DemoStatus;
  prepared: boolean; coverTitle: string; versions: DemoVersion[]; comments: DemoComment[]; activities: string[];
};
export type DemoAction = "request" | "start" | "apply" | "submit" | "revise" | "approve";
export const demoStatusLabels: Record<DemoStatus, string> = {
  draft: "기획 중", requested: "디자인 요청", working: "디자인 작업 중", review: "기획 확인", revision: "수정 요청", approved: "최종 확정",
};
export const demoPageLabels: Record<DemoPage, string> = { cover:"표지", contents:"목차", body:"본문" };
export const demoRoleLabels: Record<DemoRole, string> = { planner:"기획자", designer:"디자이너" };
export function createDemoProjects(): DemoProject[] {
  return [
    { id:"course", title:"고객 응대 교육 교안", type:"교안", summary:"고객 응대의 기본을 배우는 사내 교육", size:"16:9 · 3페이지", status:"draft", prepared:false, coverTitle:"고객 응대의 기본",
      versions:[{id:"v1",label:"기획 초안 v1",styled:false,description:"기획자가 문구와 순서를 정리했어요.",coverTitle:"고객 응대의 기본"}],
      comments:[{id:1,author:"planner",page:"cover",version:"기획 초안 v1",text:"고객이 편안함을 느낄 수 있는 분위기로 부탁드려요."}], activities:["기획 초안을 만들었어요."] },
    { id:"banner", title:"신규 과정 홍보 배너", type:"2차 디자인", summary:"새로운 교육 과정을 소개하는 배너", size:"1200 × 675 px", status:"draft", prepared:false, coverTitle:"새로운 배움의 시작",
      versions:[{id:"v1",label:"기획 초안 v1",styled:false,description:"기획자가 제목과 핵심 문구를 작성했어요.",coverTitle:"새로운 배움의 시작"}],
      comments:[{id:1,author:"planner",page:"cover",version:"기획 초안 v1",text:"제목이 가장 먼저 보이도록 정리해 주세요."}], activities:["기획 초안을 만들었어요."] },
  ];
}
export function updateDemoTitle(project: DemoProject, role: DemoRole, title: string): DemoProject {
  if (role !== "planner" || project.status !== "draft") return project;
  return {...project, coverTitle:title, versions:project.versions.map((version,index) => index === project.versions.length-1 ? {...version,coverTitle:title} : version)};
}
/** State machine is intentionally local to the demo; role and stage are checked together. */
export function applyDemoAction(project: DemoProject, role: DemoRole, action: DemoAction): DemoProject {
  if (role === "planner" && action === "request" && project.status === "draft") return {...project,status:"requested",activities:["기획자가 디자인을 요청했어요.",...project.activities]};
  if (role === "designer" && action === "start" && (project.status === "requested" || project.status === "revision")) return {...project,status:"working",prepared:false,activities:["디자이너가 작업을 시작했어요.",...project.activities]};
  if (role === "designer" && action === "apply" && project.status === "working") return {...project,prepared:true,activities:["디자인 예시를 적용했어요. 아직 전달 전이에요.",...project.activities]};
  if (role === "designer" && action === "submit" && project.status === "working" && project.prepared) {
    const number = project.versions.length + 1;
    return {...project,status:"review",prepared:false,versions:[...project.versions,{id:`v${number}`,label:`디자인 수정본 v${number}`,styled:true,description:"디자이너가 기획 확인을 요청했어요.",coverTitle:project.coverTitle,revised:number > 2}],activities:["디자이너가 기획 확인을 요청했어요.",...project.activities]};
  }
  if (role === "planner" && action === "revise" && project.status === "review") return {...project,status:"revision",activities:["기획자가 수정을 요청했어요.",...project.activities]};
  if (role === "planner" && action === "approve" && project.status === "review") return {...project,status:"approved",activities:["기획자가 최종 확정했어요.",...project.activities]};
  return project;
}
