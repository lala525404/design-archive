import { TeamWorkPanel } from "./TeamWorkPanel";
import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, ClipboardList, Send, X } from "lucide-react";

type Phase = "draft" | "requested" | "working" | "review" | "revision" | "approved";
type Revision<T> = { label: string; snapshot: T };
const phases: Record<Phase, string> = {
  draft: "초안", requested: "디자인 요청", working: "디자인 작업 중",
  review: "기획 검토", revision: "수정 요청", approved: "최종 확정",
};

export function DesignHandoff<T>({ children, kind, takeSnapshot, restoreSnapshot, enterEditor, initialNotes, disabled = false }: {
  children: React.ReactNode | ((requestButton: React.ReactElement) => React.ReactNode);
  kind: "course" | "design";
  takeSnapshot: () => T;
  restoreSnapshot: (snapshot: T) => void;
  enterEditor: () => void;
  initialNotes: string;
  disabled?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("draft");
  const [panel, setPanel] = useState(false);
  const [designer, setDesigner] = useState("");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState("");
  const [versions, setVersions] = useState<Revision<T>[]>([]);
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
  const requestButton = <button className="btn btn-primary" type="button" disabled={disabled} onClick={toggle} aria-expanded={panel} aria-controls={panelId}>{phase === "draft" ? <Send size={15}/> : <ClipboardList size={15}/>} {phase === "draft" ? "디자인 요청" : "요청 내역"}</button>;
  return <>
    <div className="handoff-toolbar">
      <span className="handoff-status" role="status">{phases[phase]}</span>
      <span className="handoff-tools">
        <TeamWorkPanel kind={kind} takeSnapshot={takeSnapshot} restoreSnapshot={restoreSnapshot} enterEditor={enterEditor} initialNotes={initialNotes} disabled={disabled}/>
        {phase === "draft" && <button className="btn" type="button" disabled={disabled} onClick={approve}><Check size={15}/> 직접 확정</button>}
        {requestButton}
      </span>
    </div>
    <div className={`handoff-layout${panel ? " handoff-layout-open" : ""}`}>
      <div className="handoff-editor">{typeof children === "function" ? children(requestButton) : children}</div>
      <aside id={panelId} className="handoff-panel" aria-label={phase === "draft" ? "디자인 요청" : "디자인 요청 내역"} hidden={!panel}>
        <div className="handoff-heading"><h2 ref={panelHeading} tabIndex={-1}>{phase === "draft" ? "디자인 요청" : "디자인 요청 내역"}</h2><button type="button" aria-label="요청 패널 닫기" onClick={() => setPanel(false)}><X size={18}/></button></div>
        <p className="handoff-note">이 브라우저에서 체험하는 흐름입니다. 다른 계정에는 전달되지 않아요.</p>
        {phase === "draft" ? <form onSubmit={event => {
          event.preventDefault();
          if (!designer || !notes.trim() || disabled) return;
          saveVersion("기획 초안");
          setPhase("requested");
        }}>
          <label>담당 디자이너<select required value={designer} onChange={event => setDesigner(event.target.value)}><option value="">선택해 주세요</option><option>디자인팀 김지현 (예시)</option><option>디자인팀 이서준 (예시)</option></select></label>
          <label>요청 내용<textarea required rows={5} maxLength={3000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="살리고 싶은 부분이나 바꿔야 할 점을 적어 주세요."/></label>
          <p className="handoff-summary">현재 편집 가능한 작업본이 기획 초안으로 남습니다.</p>
          <button className="btn btn-primary" type="submit" disabled={disabled || !designer || !notes.trim()}>샘플 요청 보내기</button>
        </form> : <div className="handoff-details">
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
          {phase === "approved" && <button className="btn" type="button" onClick={() => { setPhase("draft"); setDesigner(""); setNotes(""); setFeedback(""); setVersions([]); }}>현재 작업으로 새 흐름 시작</button>}
        </div>}
        <details className="handoff-example"><summary>작업 화면 예시 보기</summary><a href="/samples/design-handoff.webp" target="_blank" rel="noreferrer"><img src="/samples/design-handoff.webp" loading="lazy" alt="교안 편집, 디자인 요청 패널, 디자이너 작업 화면 구성 예시"/>크게 보기</a></details>
      </aside>
    </div>
  </>;
}
