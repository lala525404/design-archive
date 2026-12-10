import React, { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { FolderSearch, Save } from "lucide-react";

type Kind = "course" | "design";
type Member = { id: string; name: string; role: "planner" | "designer" };
type Work = { number: string; kind: Kind; owner: string; assignee: string | null; revision: number; notes: string; snapshot: unknown };
type Session = { user: Member | null; designers: Member[] };
export const TeamWorkNavigation = createContext<{ incoming: Work | null; launchRequest?: number; open: (work: Work) => void } | null>(null);

async function teamRequest<T>(data?: object, query = "") {
  const response = await fetch("/api/team-work" + query, {
    method: data ? "POST" : "GET",
    headers: { Accept: "application/json", ...(data ? { "Content-Type": "application/json" } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    credentials: "same-origin",
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("팀 작업 서버에 연결되지 않았어요. 사이트 잠금 상태를 확인해 주세요.");
  }
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "요청을 처리하지 못했어요.");
  return body as T;
}

export function TeamWorkPanel<T>({ kind, takeSnapshot, restoreSnapshot, enterEditor, initialNotes, disabled }: {
  kind: Kind; takeSnapshot: () => T; restoreSnapshot: (snapshot: T) => void;
  enterEditor: () => void; initialNotes: string; disabled: boolean;
}) {
  const navigation = useContext(TeamWorkNavigation);
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [found, setFound] = useState<Work | null>(null);
  const [query, setQuery] = useState("");
  const [key, setKey] = useState("");
  const [assignee, setAssignee] = useState("");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogTitle = useId();
  const lastOpened = useRef<Work | null>(null);
  const openWork = (item: Work) => {
    restoreSnapshot(item.snapshot as T);
    enterEditor();
    setWork(item);
    setFound(null);
    setAssignee("");
    setNotes(item.notes);
    setMessage("");
    dialog.current?.close();
  };
  const incoming = navigation?.incoming;
  useEffect(() => {
    if (!incoming || incoming.kind !== kind || lastOpened.current === incoming || disabled) return;
    lastOpened.current = incoming;
    openWork(incoming);
  }, [incoming, kind, disabled]);

  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try { await operation(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "다시 시도해 주세요."); }
    finally { setBusy(false); }
  };
  const launchDialog = () => {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    panel.showModal();
    if (!notes) setNotes(initialNotes);
    void run(async () => { setSession(await teamRequest<Session>()); });
  };
  const lastLaunch = useRef(0);
  const launchRequest = navigation?.launchRequest;
  useEffect(() => {
    if (kind !== "course" || !launchRequest || lastLaunch.current === launchRequest) return;
    lastLaunch.current = launchRequest;
    launchDialog();
  }, [kind, launchRequest]);
  const save = (action: "save" | "assign") => run(async () => {
    if (disabled) return;
    const saved = await teamRequest<{ work: Work }>({
      action, kind, number: work?.number, revision: work?.revision,
      assignee, notes, snapshot: takeSnapshot(),
    });
    setWork(saved.work);
    setMessage(action === "assign" ? `${saved.work.number} 담당 지정을 저장했어요.` : `${saved.work.number} 편집본을 저장했어요.`);
  });
  const canSave = !!session?.user && (!work || (work.assignee ?? work.owner) === session.user.id);
  const canAssign = !!work && work.owner === session?.user?.id && !work.assignee;

  return <>
    <button type="button" className="btn" onClick={launchDialog}><FolderSearch size={16}/> {work?.number ?? "팀 작업 저장·검색"}</button>
    <dialog ref={dialog} className="team-work-dialog" aria-labelledby={dialogTitle} onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className="handoff-heading"><h2 id={dialogTitle}>{session?.user ? "팀 작업 저장·검색" : "팀 로그인 · 작업 검색"}</h2><button type="button" className="btn" disabled={busy} onClick={() => dialog.current?.close()}>닫기</button></div>
      {session && !session.user && <form onSubmit={event => {
        event.preventDefault();
        void run(async () => { setSession(await teamRequest<Session>({ action: "login", key })); setKey(""); });
      }}>
        <label>팀 로그인 키<input type="password" autoComplete="off" required value={key} onChange={event => setKey(event.target.value)}/></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>팀 로그인</button>
      </form>}
      {session?.user && <>
        <div className="handoff-heading"><strong>{session.user.name}</strong><button className="btn" type="button" disabled={busy} onClick={() => void run(async () => {
          setSession(await teamRequest<Session>({ action: "logout" }));
          setFound(null); setQuery(""); setAssignee(""); setKey("");
        })}>로그아웃</button></div>
        <form onSubmit={event => {
          event.preventDefault();
          setFound(null);
          void run(async () => { setFound((await teamRequest<{work: Work}>(undefined, "?number=" + encodeURIComponent(query.trim()))).work); });
        }}>
          <label>작업번호<input required value={query} onChange={event => { setQuery(event.target.value); setFound(null); }} placeholder="교안-2026-0001" maxLength={24}/></label>
          <button className="btn" type="submit" disabled={busy || !query.trim()}>작업번호 검색</button>
        </form>
        {found && <button type="button" className="btn btn-primary" disabled={busy || disabled} onClick={() => {
          if (!window.confirm("저장하지 않은 편집 내용이 있다면 먼저 저장해 주세요. 검색한 작업을 열까요?")) return;
          if (navigation) { dialog.current?.close(); navigation.open(found); }
          else if (found.kind === kind) openWork(found);
        }}>{found.number} 편집본 열기</button>}
        {work && <div><strong>{work.number} · 개정 {work.revision}</strong>{work.notes && <p className="team-work-notes">{work.notes}</p>}</div>}
        {canSave && <button className="btn btn-primary" type="button" disabled={busy || disabled} onClick={() => void save("save")}><Save size={16}/> {work ? "편집본 저장" : "첫 저장 · 작업번호 발급"}</button>}
        {canAssign && <form onSubmit={event => { event.preventDefault(); void save("assign"); }}>
          <label>담당 디자이너<select required value={assignee} onChange={event => setAssignee(event.target.value)}><option value="">선택해 주세요</option>{session.designers.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
          <label>요청 내용<textarea required rows={3} maxLength={3000} value={notes} onChange={event => setNotes(event.target.value)}/></label>
          <button className="btn" type="submit" disabled={busy || disabled || !assignee || !notes.trim()}>담당 지정 · 요청 저장</button>
        </form>}
      </>}
      <p role="status">{busy ? "처리 중…" : message}</p>
    </dialog>
  </>;
}
