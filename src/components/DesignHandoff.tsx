import { phases, saveLocal, type Phase, type LocalWork } from "../lib/localWorks";
import { TeamWorkPanel, TeamWorkNavigation, useArchiveAccess } from "./TeamWorkPanel";
import {catalogOptions,useArchiveCatalog} from "../lib/archiveCatalog";
import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, ClipboardList, Send, X } from "lucide-react";


type Revision<T> = { label: string; snapshot: T };


export function DesignHandoff<T>({ children, kind, navigation, exportAction, takeSnapshot, restoreSnapshot, enterEditor, initialNotes, preparing, prepare, styleDraft, disabled = false }: {
  navigation?: React.ReactNode;
  exportAction?: React.ReactNode;
  preparing?: boolean;
  prepare?: () => boolean;
  styleDraft?: () => void;
  children: React.ReactNode | ((nextButton: React.ReactElement) => React.ReactNode);
  kind: "course" | "design";
  takeSnapshot: () => T;
  restoreSnapshot: (snapshot: T) => void;
  enterEditor: () => void;
  initialNotes: string;
  disabled?: boolean;
}) {
  const designers=catalogOptions(useArchiveCatalog(),"designers","active");
  const [phase, setPhase] = useState<Phase>("draft");
  const [panel, setPanel] = useState(false);
  const [designer, setDesigner] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState("");
  const [versions, setVersions] = useState<Revision<T>[]>([]);
  const nav=React.useContext(TeamWorkNavigation);
  const {demo}=useArchiveAccess();
  const [saved,setSaved]=useState<LocalWork>();
  const [title,setTitle]=useState("");
  const [notice,setNotice]=useState("");
  const lastPhase=useRef<Phase>("draft");
  const loaded=useRef<unknown>(null);
  const store=(name=title,copy=false)=>{
    try {
      const item=saveLocal(nav?.owner ?? "demo",{kind,title:name,phase,notes,feedback,assignee:designer || null,snapshot:takeSnapshot()},copy?undefined:saved);
      setSaved(item);setTitle(item.title);setNotice(item.number+" · v"+item.revision+" 저장 완료 · "+item.updated);
    } catch { setNotice("저장 실패 · 브라우저 용량 또는 최신 작업을 확인하세요."); }
  };
  useEffect(()=>{
    const item=nav?.incoming as LocalWork | null;
    if(!demo || !item || item.kind!==kind || item===loaded.current || disabled || item.owner!==nav?.owner) return;
    loaded.current=item;
    lastPhase.current=item.phase;
    setSaved(item);setTitle(item.title);setPhase(item.phase);setNotes(item.notes);setFeedback(item.feedback);
    setDesigner(item.assignee??"");setPanel(false);setNotice(item.number+" · 불러옴");
    setVersions([{label:"최근 저장본",snapshot:item.snapshot as T}]);
  },[nav?.incoming,disabled,demo,kind]);
  useEffect(()=>{
    if(lastPhase.current===phase) return;
    lastPhase.current=phase;
    if(demo && phase!=="draft") store();
  },[phase]);
  const panelId = useId();
  const panelHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (panel) panelHeading.current?.focus(); }, [panel]);
  const saveVersion = (label: string) => setVersions(current => [...current, { label, snapshot: takeSnapshot() }]);
  const toggle = () => {
    if (!panel && phase === "draft" && !notes) setNotes(initialNotes);
    setPanel(!panel);
  };
  const startEditing = () => {
    const latest = versions.at(-1);
    if (latest) restoreSnapshot(latest.snapshot);
    setPhase("working");
    enterEditor();
    setPanel(false);
  };
  const approve = () => {
    if (phase === "review") {
      const latest = versions.at(-1);
      if (latest) restoreSnapshot(latest.snapshot);
      setVersions(current => latest ? [...current, { label: "최종본", snapshot: latest.snapshot }] : current);
    } else saveVersion("최종본");
    setPhase("approved");
  };
  const chooser = useRef<HTMLDialogElement>(null);
  const choiceTitle = useId();
  const nextButton = <button type="button" className="btn btn-primary" style={{width:"100%",justifyContent:"center"}} disabled={disabled} onClick={() => {
    if (prepare && !prepare()) return;
    setPanel(false);
    chooser.current?.showModal();
  }}>다음 · 제작 방식 선택 →</button>;
  const requestButton = <button className="btn" type="button" disabled={disabled} onClick={toggle} aria-expanded={panel} aria-controls={panelId}>{phase === "draft" ? <Send size={15}/> : <ClipboardList size={15}/>} {phase === "draft" ? "디자이너 도움 요청" : "요청 내역"}</button>;
  return <>
    <dialog ref={chooser} aria-labelledby={choiceTitle} style={{border:0,borderRadius:18,padding:24,width:"min(460px, 92vw)",margin:"auto",boxShadow:"0 12px 64px #142b5240"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <h2 id={choiceTitle} style={{fontSize:20}}>제작 방식 선택</h2>
        <button type="button" className="btn" onClick={()=>chooser.current?.close()}>닫기</button>
      </div>
      <div style={{display:"grid",gap:10,marginTop:18}}>
        <button type="button" className="btn btn-primary" disabled={disabled} onClick={()=>{chooser.current?.close();enterEditor()}}>직접 편집하기</button>
        <div style={{padding:14,background:"#f4f7fb",borderRadius:12}}>
          <strong>AI 스타일 적용 후 편집 · 연결 준비 중</strong>
          <p style={{fontSize:13,margin:"8px 0"}}>{styleDraft ? "지금은 선택한 레퍼런스의 색상만 적용할 수 있어요." : "등록 색상이 있는 레퍼런스를 선택하면 색상을 적용해 편집할 수 있어요."}</p>
          {styleDraft && <button className="btn" type="button" disabled={disabled} onClick={()=>{chooser.current?.close();styleDraft();enterEditor()}}>참고 색상 적용 후 편집</button>}
        </div>
        <button type="button" className="btn" disabled={disabled} onClick={()=>{chooser.current?.close();toggle()}}>{phase==="draft" ? "디자이너 도움 요청서 작성" : "요청 내역 확인"}</button>
        <small>{phase==="draft" ? "담당자와 요청 내용을 확인한 뒤에만 요청이 접수됩니다." : "이미 진행 중이거나 확정된 작업입니다."}</small>
      </div>
    </dialog>
    <div className={navigation ? "handoff-toolbar course-actions" : "handoff-toolbar"}>
      <span className="handoff-context">{navigation}<span className="handoff-status" role="status">{phases[phase]}</span></span>
      <span className="handoff-tools">
        <TeamWorkPanel local={saved} saveHere={store} kind={kind} takeSnapshot={takeSnapshot} restoreSnapshot={restoreSnapshot} enterEditor={enterEditor} initialNotes={initialNotes} disabled={disabled}/>
        {exportAction}
        {navigation && (!preparing || phase !== "draft") && requestButton}
        {!preparing && phase === "draft" && <button className={navigation ? "btn btn-primary" : "btn"} type="button" disabled={disabled} onClick={() => {if(window.confirm("현재 편집본을 최종 확정할까요?")) approve()}}><Check size={15}/> {navigation ? "최종 확정" : "직접 확정"}</button>}
        {!navigation && (!preparing || phase !== "draft") && requestButton}
      </span>
    </div>
    {demo && notice && <small role="status">{notice}</small>}
    <div className={`handoff-layout${panel ? " handoff-layout-open" : ""}`}>
      <div className="handoff-editor">{typeof children === "function" ? children(nextButton) : children}</div>
      <aside id={panelId} className="handoff-panel" aria-label={phase === "draft" ? "디자인 요청" : "디자인 요청 내역"} hidden={!panel}>
        <div className="handoff-heading"><h2 ref={panelHeading} tabIndex={-1}>{phase === "draft" ? "디자인 요청" : "디자인 요청 내역"}</h2><button type="button" aria-label="요청 패널 닫기" onClick={() => setPanel(false)}><X size={18}/></button></div>
        <p className="handoff-note">이 브라우저에서 체험하는 흐름입니다. 다른 계정에는 전달되지 않아요.</p>
        {phase === "draft" ? <form onSubmit={event => {
          event.preventDefault();
          if (!designer || !notes.trim() || disabled) return;
          if (!window.confirm(designer + " 담당자로 샘플 요청을 등록할까요? 실제 알림은 발송되지 않습니다.\n\n" + notes.trim())) return;
          saveVersion("기획 초안");
          setPhase("requested");
        }}>
          <label>담당 디자이너<select required value={designer} onChange={event => setDesigner(event.target.value)}><option value="">선택해 주세요</option>{designers.map(d=><option key={d.id} value={d.label}>{d.label}</option>)}</select></label>
          <label>요청 내용<textarea required rows={5} maxLength={3000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="살리고 싶은 부분이나 바꿔야 할 점을 적어 주세요."/></label>
          <p className="handoff-summary">현재 편집 가능한 작업본이 기획 초안으로 남습니다.</p>
          <button className="btn btn-primary" type="submit" disabled={disabled || !designer || !notes.trim()}>샘플 요청 보내기</button>
        </form> : <div className="handoff-details">
          {demo && saved && <details><summary>진행 이력</summary>{saved.history.map((text,i)=><p key={i}>{text}</p>)}</details>}
          {phase==="requested" && <button className="btn" onClick={()=>{setPhase("draft");setDesigner("");setVersions([]);if(demo){try{setSaved(saveLocal(nav?.owner??"demo",{kind,title,phase:"draft",notes,feedback:"",assignee:null,snapshot:takeSnapshot()},saved));setNotice("요청 취소 · 초안으로 저장됨")}catch{setNotice("취소 상태 저장 실패")}}}}>요청 취소</button>}
          {designer && <div><strong>{designer}</strong><p>{notes}</p></div>}
          {feedback && phase !== "review" && <div><strong>최근 수정 요청</strong><p>{feedback}</p></div>}
          {(phase === "requested" || phase === "revision") && <button className="btn btn-primary" type="button" disabled={disabled} onClick={startEditing}>디자이너로 작업 시작 <ArrowRight size={15}/></button>}
          {phase === "working" && <button className="btn btn-primary" type="button" disabled={disabled} onClick={() => { saveVersion("디자인 수정본"); setFeedback(""); setPhase("review"); }}>기획 검토 요청</button>}
          {phase === "review" && <>
            <label>수정 의견<textarea rows={3} maxLength={3000} value={feedback} onChange={event => setFeedback(event.target.value)}/></label>
            <div className="handoff-tools"><button className="btn" type="button" disabled={!feedback.trim()} onClick={() => setPhase("revision")}>수정 요청</button><button className="btn btn-primary" type="button" onClick={approve}>최종 확정</button></div>
          </>}
          {phase === "approved" && <button className="btn" type="button" disabled={disabled} onClick={() => { const latest = versions.at(-1); if (latest) restoreSnapshot(latest.snapshot); enterEditor(); }}>확정본 열기</button>}
          <div className="handoff-versions"><strong>버전 기록</strong><ol>{versions.map((version, index) => <li key={index}>v{index + 1} · {version.label}</li>)}</ol></div>
          {phase === "approved" && <button className="btn" type="button" onClick={() => { setSaved(undefined);setNotice("");setTitle("");setPhase("draft"); setDesigner(""); setNotes(""); setFeedback(""); setVersions([]); }}>현재 작업으로 새 흐름 시작</button>}
        </div>}
        <details className="handoff-example"><summary>작업 화면 예시 보기</summary><a href="/samples/design-handoff.webp" target="_blank" rel="noreferrer"><img src="/samples/design-handoff.webp" loading="lazy" alt="교안 편집, 디자인 요청 패널, 디자이너 작업 화면 구성 예시"/>크게 보기</a></details>
      </aside>
    </div>
  </>;
}
