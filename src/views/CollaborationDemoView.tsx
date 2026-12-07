import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ClipboardList, History, Info, MessageCircle, RotateCcw, Send, Users, Maximize2 } from "lucide-react";
import { applyDemoAction, createDemoProjects, demoPageLabels, demoRoleLabels, demoStatusLabels, DemoAction, DemoPage, DemoProject, DemoRole, updateDemoTitle } from "../lib/collaborationDemo";

type Props = { onBack: () => void; visible?: boolean };
const pages: DemoPage[] = ["cover", "contents", "body"];
const steps = ["기획 중", "디자인 요청", "디자인 작업", "기획 확인", "최종 확정"];
const stepIndex = (status: DemoProject["status"]) => ({draft:0,requested:1,working:2,revision:2,review:3,approved:4})[status];

function DemoArtwork({ project, page, styled, revised, coverTitle }: {project: DemoProject; page: DemoPage; styled: boolean; revised: boolean; coverTitle: string}) {
  const banner = project.id === "banner";
  return <div className={`collab-artwork ${styled ? "is-styled" : "is-original"} ${banner ? "is-banner" : ""} ${revised ? "is-revised" : ""}`} aria-label={`${demoPageLabels[page]} ${styled ? "디자인 적용 예시" : "기획 초안"}`}>
    <div className="collab-art-kicker">{banner ? "NEW LEARNING" : `학습 교안 · ${String(pages.indexOf(page)+1).padStart(2,"0")}`}</div>
    <div className="collab-art-main">
      <strong>{banner ? (page === "cover" ? (coverTitle || "제목을 입력해 주세요") : page === "contents" ? "배움의 순간을 더 가깝게" : "일상에 필요한 실무를 한 걸음씩") : (page === "cover" ? (coverTitle || "제목을 입력해 주세요") : page === "contents" ? "오늘의 학습 순서" : "경청에서 시작하는 상담")}</strong>
      <p>{banner ? "나를 위한 새로운 학습을 만나보세요" : page === "cover" ? "고객의 마음을 이해하는 첫걸음\n고객 서비스 교육 교안" : page === "contents" ? "01  고객 응대의 기본\n02  경청과 공감의 방법\n03  문의 확인과 해결 안내" : "고객의 말을 끝까지 듣고\n문의 내용을 정확히 확인합니다."}</p>
    </div>
    {styled && <><span className="collab-art-circle"/><div className="collab-art-chips"><i/><i/><i/></div></>}
  </div>;
}

export function CollaborationDemoView({ onBack, visible = true }: Props) {
  const [projects, setProjects] = useState(createDemoProjects);
  const [activeId, setActiveId] = useState("course");
  const [role, setRole] = useState<DemoRole>("planner");
  const [page, setPage] = useState<DemoPage>("cover");
  const [viewingVersion, setViewingVersion] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [focused, setFocused] = useState(false);
  const closeWorkspaceRef = useRef<HTMLButtonElement>(null);
  const openWorkspaceRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!visible) setFocused(false); }, [visible]);
  useEffect(() => {
    if (!focused || !visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeWorkspaceRef.current?.focus();
    return () => { document.body.style.overflow = previousOverflow; };
  }, [focused, visible]);
  const leaveWorkspace = () => {
    setFocused(false);
    requestAnimationFrame(() => openWorkspaceRef.current?.focus());
  };
  const project = projects.find(item => item.id === activeId)!;
  const latest = project.versions[project.versions.length - 1];
  const viewed = project.versions.find(version => version.id === viewingVersion);
  const styled = viewed ? viewed.styled : (project.status === "working" && project.prepared) || latest.styled;
  const revised = viewed ? !!viewed.revised : (project.status === "working" && project.prepared && project.versions.length > 1) || !!latest.revised;
  const coverTitle = viewed?.coverTitle ?? project.coverTitle;
  const pageLabel = (item: DemoPage) => project.id === "banner" ? "디자인" : demoPageLabels[item];
  const visiblePages = project.id === "banner" ? pages.slice(0,1) : pages;
  const viewLabel = viewed?.label || (project.status === "working" && project.prepared ? "작업 중인 디자인 예시" : latest.label);
  const historical = !!viewed && (viewed.id !== latest.id || (project.status === "working" && project.prepared));
  const doAction = (action: DemoAction) => {
    setProjects(items => items.map(item => item.id === activeId ? applyDemoAction(item,role,action) : item));
    setViewingVersion(null);
    const notices: Record<DemoAction,string> = {request:"샘플 디자인 요청을 보냈어요. 디자이너 시점에서 다음 단계를 확인해 보세요.",start:"디자이너 작업이 시작됐어요.",apply:"미리 준비한 디자인 예시를 적용했어요.",submit:"샘플 수정본을 전달했어요. 기획자 시점에서 확인해 보세요.",revise:"샘플 수정 요청을 남겼어요. 디자이너 시점에서 이어서 확인해 보세요.",approve:"샘플 작업이 최종 확정됐어요."};
    setMessage(notices[action]);
  };
  const addComment = () => {
    const text = comment.trim(); if (!text) return;
    setProjects(items => items.map(item => item.id === activeId ? {...item,comments:[...item.comments,{id:Math.max(0,...item.comments.map(entry => entry.id))+1,author:role,page,version:viewLabel,text}],activities:[`${demoRoleLabels[role]}가 ${pageLabel(page)}에 의견을 남겼어요.`,...item.activities]} : item));
    setComment(""); setMessage("샘플 의견을 추가했어요.");
  };
  const changeProject = (id: string) => { setActiveId(id); setPage("cover"); setViewingVersion(null); setComment(""); setMessage(""); };
  const reset = () => { setProjects(createDemoProjects()); setActiveId("course"); setRole("planner"); setPage("cover"); setViewingVersion(null); setComment(""); setMessage("샘플을 처음 상태로 되돌렸어요."); };
  const owner = project.status === "draft" || project.status === "review" ? "기획자" : project.status === "approved" ? "확정 완료" : "디자이너";
  return <main className={`collab-page${focused ? " is-workspace" : ""}`} aria-label={focused ? "확대된 공동 작업 체험 화면" : undefined}>
    {focused ? <header className="collab-workspace-bar"><button ref={closeWorkspaceRef} type="button" className="collab-workspace-back" onClick={leaveWorkspace}><ChevronLeft size={17}/>작업 보드로 돌아가기</button><div className="collab-workspace-name"><strong>{project.title}</strong><span>체험용 샘플 · 실제 저장·공유 안 됨</span></div><div className="collab-workspace-role" role="group" aria-label="샘플 역할 선택">{(["planner","designer"] as const).map(item => <button key={item} type="button" aria-pressed={role === item} onClick={() => {setRole(item);setMessage("");}}>{demoRoleLabels[item]} 시점</button>)}</div></header> : <>
    <button type="button" className="collab-back" onClick={onBack}><ChevronLeft size={16}/>제작 도구로 돌아가기</button>
    <div className="collab-title"><div><span className="collab-eyebrow"><Users size={16}/> 공동 작업 예시</span><h1>기획자와 디자이너가 함께 만드는 작업</h1><p>초안을 전달하고, 디자인을 확인한 뒤 최종 확정하는 과정을 살펴보세요.</p></div><button type="button" className="collab-reset" onClick={reset}><RotateCcw size={15}/> 샘플 다시 시작</button></div>
    <div className="collab-notice"><Info size={18}/><span><strong>체험용 샘플이에요.</strong> 내용과 요청은 이 화면에서만 바뀌며 실제 전달·공유·저장은 되지 않아요. 새로고침하면 초기화됩니다.</span></div>
    <div className="collab-rolebar"><div><strong>누구의 화면을 볼까요?</strong><span>샘플 시점을 바꿔가며 전달 과정을 체험해 보세요.</span></div><div role="group" aria-label="샘플 역할 선택">{(["planner","designer"] as const).map(item => <button key={item} type="button" aria-pressed={role === item} onClick={() => {setRole(item);setMessage("");}}>{demoRoleLabels[item]} 시점</button>)}</div></div>
    </>}
    <div className="collab-layout">
      <aside className="collab-projects" aria-label="공동 작업 목록"><div className="collab-panel-title"><div><span>WORKSPACE</span><h2>공동 작업</h2></div><span className="collab-count">샘플 2</span></div><p>진행 상황을 한곳에서 확인해요.</p><div className="collab-project-list">{projects.map(item => <button type="button" key={item.id} className={item.id === activeId ? "active" : ""} aria-pressed={item.id === activeId} onClick={() => changeProject(item.id)}><span className={`collab-mini ${item.id}`} aria-hidden="true"><i/><i/><i/></span><span className="collab-project-text"><small>{item.type}</small><strong>{item.title}</strong><em>{demoStatusLabels[item.status]}</em></span></button>)}</div><div className="collab-project-note"><ClipboardList size={17}/><span>작업과 상태는 모두<br/>미리 준비한 예시예요.</span></div></aside>
      <section className="collab-work" aria-label="샘플 작업 미리보기"><div className="collab-work-title"><div><span>{project.type} · {project.size}</span><h2>{project.title}</h2><p>{project.summary}</p></div><div className="collab-work-actions"><span className={`collab-status status-${project.status}`}>{demoStatusLabels[project.status]}</span>{!focused && <button ref={openWorkspaceRef} type="button" className="collab-open-workspace" onClick={() => setFocused(true)}><Maximize2 size={15}/> 작업 화면 크게 열기</button>}</div></div>
        <ol className="collab-stepper" aria-label="작업 진행 단계">{steps.map((step,index) => <li key={step} className={index === stepIndex(project.status) ? "current" : index < stepIndex(project.status) ? "done" : ""} aria-current={index === stepIndex(project.status) ? "step" : undefined}><span>{index < stepIndex(project.status) ? <Check size={13}/> : index+1}</span><small>{step}</small></li>)}</ol>
        <div className="collab-preview-head"><div><strong>작업 미리보기</strong><span>{viewLabel}</span></div><span className="collab-preview-tag">{styled ? "디자인 적용 예시" : "텍스트 초안"}</span></div>
        <div className="collab-preview-area"><DemoArtwork project={project} page={page} styled={styled} revised={revised} coverTitle={coverTitle}/></div>
        <div className="collab-pages" role="group" aria-label="미리보기 페이지 선택">{visiblePages.map((item,index) => <button type="button" key={item} aria-pressed={page === item} onClick={() => setPage(item)}><span>{String(index+1).padStart(2,"0")}</span>{pageLabel(item)}</button>)}</div>
        {historical && <p className="collab-historical"><History size={15}/> 이전 버전을 보고 있어요. <button type="button" onClick={() => setViewingVersion(null)}>최신 작업 보기</button></p>}
      </section>
      <aside className="collab-side" aria-label="작업 진행과 의견"><section className="collab-side-card"><div className="collab-side-heading"><h2>지금 할 일</h2><span>{owner}</span></div><fieldset className="collab-action-fields" disabled={historical}>
        {project.status === "draft" && (role === "planner" ? <><p>표지 제목을 수정한 뒤 디자이너에게 작업을 요청해 보세요.</p><label className="collab-draft-field">{project.id === "banner" ? "디자인 제목" : "표지 제목"}<input type="text" aria-label="샘플 초안 제목" maxLength={60} value={project.coverTitle} onChange={event => {const title = event.target.value; setProjects(items => items.map(item => item.id === activeId ? updateDemoTitle(item,role,title) : item));}}/></label><button className="collab-primary" type="button" onClick={() => doAction("request")}>디자인 요청 보내기</button></> : <p>기획자가 초안을 정리하고 있어요. 기획자 시점에서 요청을 보내보세요.</p>)}
        {(project.status === "requested" || project.status === "revision") && (role === "designer" ? <><p>{project.status === "revision" ? "기획자의 수정 요청을 확인하고 작업을 이어가세요." : "기획자의 초안과 의견을 확인하고 작업을 시작하세요."}</p><button className="collab-primary" type="button" onClick={() => doAction("start")}>디자인 작업 시작</button></> : <p>디자이너에게 {project.status === "revision" ? "수정을 요청한" : "작업을 요청한"} 상태예요. 디자이너 시점에서 이어서 볼 수 있어요.</p>)}
        {project.status === "working" && (role === "designer" ? <><p>{project.prepared ? "디자인 예시를 확인한 뒤 기획자에게 전달해 보세요." : "준비된 예시를 적용해 기획 전후를 비교해 보세요."}</p>{!project.prepared ? <button className="collab-primary" type="button" onClick={() => doAction("apply")}>샘플 디자인 적용</button> : <button className="collab-primary" type="button" onClick={() => doAction("submit")}>기획 확인 요청</button>}</> : <p>디자이너가 작업 중이에요. 디자인이 전달되면 여기서 확인할 수 있어요.</p>)}
        {project.status === "review" && (role === "planner" ? <><p>전달된 디자인을 확인하고 의견을 남기거나 확정해 보세요.</p><div className="collab-decision"><button type="button" onClick={() => doAction("revise")}>수정 요청</button><button type="button" className="collab-primary" onClick={() => doAction("approve")}>최종 확정</button></div></> : <p>기획자에게 확인을 요청했어요. 기획자 시점에서 검토해 보세요.</p>)}
        {project.status === "approved" && <><p>기획자가 확인한 샘플 작업이에요. 버전 기록에서 이전 초안도 살펴볼 수 있어요.</p><div className="collab-approved"><Check size={16}/> 최종 확정 완료</div></>}
      </fieldset>{historical && <p className="collab-note">요청이나 확정은 최신 작업에서 할 수 있어요.</p>}</section>
      <section className="collab-side-card collab-comments"><div className="collab-side-heading"><h2>의견</h2><span>{project.comments.length}</span></div><p>현재 선택한 페이지와 버전에 의견을 남겨요.</p><div className="collab-comment-list">{project.comments.map(item => <article key={item.id}><div><strong>{demoRoleLabels[item.author]}</strong><small>{pageLabel(item.page)} · {item.version}</small></div><p>{item.text}</p></article>)}</div><label htmlFor="collab-comment">{pageLabel(page)} · {viewLabel}</label><textarea id="collab-comment" rows={2} maxLength={300} value={comment} onChange={event => setComment(event.target.value)} placeholder="예: 제목을 조금 더 굵게 해주세요."/><button type="button" className="collab-comment-submit" onClick={addComment} disabled={!comment.trim()}><Send size={15}/> 샘플 의견 남기기</button></section>
      <section className="collab-side-card"><div className="collab-side-heading"><h2>버전 기록</h2><History size={16}/></div><p>버전을 눌러 기획 초안과 수정본을 비교해 보세요.</p><div className="collab-version-list">{project.versions.slice().reverse().map((version,index) => <button type="button" key={version.id} aria-pressed={(viewed?.id || latest.id) === version.id && !(project.status === "working" && project.prepared && !viewed)} onClick={() => setViewingVersion(version.id)}><span><strong>{version.label}</strong><small>{version.description}</small></span>{index === 0 && <em>{project.status === "approved" ? "확정" : "최신"}</em>}</button>)}</div>{project.status === "working" && project.prepared && <button type="button" className="collab-draft-link" onClick={() => setViewingVersion(null)}>작업 중인 디자인 보기</button>}</section>
      <details className="collab-activity"><summary><MessageCircle size={15}/> 활동 내역</summary><ul>{project.activities.map((activity,index) => <li key={index}>{activity}</li>)}</ul></details></aside>
    </div><p className="collab-feedback" role="status">{message}</p>
  </main>;
}
