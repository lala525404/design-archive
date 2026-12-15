import React, { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { AccountProfileProvider, ProfileAvatar, useAccountProfile } from "./AccountProfile";
import { FolderSearch, Save } from "lucide-react";

import {localWorks,phases,type LocalWork} from "../lib/localWorks";
type Kind = "course" | "design";
type Member = { id: string; name: string; role: "planner" | "designer" | "developer" | "pending" };
export type Work = { number: string; kind: Kind; owner: string; assignee: string | null; revision: number; notes: string; snapshot: unknown };
type Session = { user: (Member & { email?: string }) | null; designers: Member[] };
const teamRoleLabel: Record<Member["role"], string> = {
  planner: "기획자", designer: "디자이너", developer: "개발자", pending: "역할 지정 대기",
};
const TeamAccount = createContext<{
  session: Session | null;
  demo: boolean;
  setDemo: (value: boolean) => void;
  setSession: React.Dispatch<React.SetStateAction<Session | null>>;
} | null>(null);

export function TeamAccountProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    let active = true;
    void teamRequest<Session>().then(value => {
      if (active) setSession(current => current ?? value);
    }).catch(() => { /* The login panel reports connection failures. */ });
    return () => { active = false; };
  }, []);
  const demoActive = demo && !session?.user;
  const identity = session?.user ?? (demoActive ? { id: "demo", name: "샘플 이용자" } : null);
  return <TeamAccount.Provider value={{ session, setSession, demo, setDemo }}>
    <AccountProfileProvider identity={identity} demo={demoActive}>{children}</AccountProfileProvider>
  </TeamAccount.Provider>;
}

export function useArchiveAccess() {
  const account = useContext(TeamAccount);
  const user = account?.session?.user ?? null;
  return { user, demo: !!account?.demo && !user };
}

export function TeamAccountActions({ onOpen, onProfile }: { onOpen?: () => void; onProfile?: () => void }) {
  const account = useContext(TeamAccount);
  const { user, demo } = useArchiveAccess();
  const { identity, profile } = useAccountProfile();
  const name = profile.name || identity?.name;
  const accountTitle = user ? `${name} · ${teamRoleLabel[user.role]}` : `${name} · 샘플 계정`;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const logout = async () => {
    if (!account) return;
    if (demo) { if(window.confirm("샘플 자산과 설정은 초기화됩니다. 내 작업에 저장한 편집본은 이 탭을 닫기 전까지 유지됩니다. 로그아웃할까요?")) account.setDemo(false); return; }
    setBusy(true);
    setFailed(false);
    try { account.setSession(await teamRequest<Session>({ action: "logout" })); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <div className="team-top-account">
    {identity ? (
      onProfile ? <button type="button" className="team-profile-entry" onClick={onProfile}>
        <ProfileAvatar photo={profile.photo}/>
        <span><strong title={accountTitle}>{name}</strong><span>개인정보 설정</span></span>
      </button> : <span className="team-account-identity">
        <ProfileAvatar photo={profile.photo}/>
        <span title={accountTitle}>{name}</span>
      </span>
    ) : onOpen && <button type="button" className="landing2-login" onClick={onOpen}>로그인</button>}
    {(user || demo) && <button type="button" className="team-top-logout" disabled={busy} onClick={() => void logout()}>
      {busy ? "처리 중…" : "로그아웃"}
    </button>}
    {failed && <span className="team-top-error" role="alert">로그아웃에 실패했어요. 다시 시도해 주세요.</span>}
  </div>;
}

export const TeamWorkNavigation = createContext<{ incoming: Work | null; owner?:string; open: (work: Work) => void } | null>(null);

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
  if (!response.ok) {
    const message = typeof body?.error === "string" ? body.error.trim() : "";
    throw new Error(message || (response.status >= 500
      ? "팀 작업 서버에 연결할 수 없어요. 잠시 후 다시 확인해 주세요."
      : "요청을 처리하지 못했어요."));
  }
  return body as T;
}

type AccountMode = "login" | "register" | "reset";
type SampleStep = "ready" | "sent" | "password";

function SampleVerification({ mode, step, onStep, onComplete }: {
  mode: AccountMode; step: SampleStep; onStep: (step: SampleStep) => void; onComplete: () => void;
}) {
  const sampleCode = "482731";
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    if (step === "sent") {
      if (code.trim() !== sampleCode) {
        setError("샘플 메일에 표시된 6자리 코드를 입력해 주세요.");
        return;
      }
      setError("");
      if (mode === "login") onComplete();
      else onStep("password");
    } else if (step === "password") {
      if (password.length < 12 || password !== confirmation) {
        setError("시연용 비밀번호는 12자 이상으로 두 칸에 똑같이 입력해 주세요.");
        return;
      }
      setPassword(""); setConfirmation(""); onComplete();
    }
  };
  return <form className="sample-verification" onSubmit={event => { event.preventDefault(); submit(); }}>
    <strong>{mode === "register" ? "샘플 회원가입" : mode === "reset" ? "샘플 비밀번호 재설정" : "샘플 인증 체험"}</strong>
    <p>이 브라우저에서만 체험합니다. 실제 메일과 계정은 생성되지 않아요.</p>
    {step === "ready" && <>
      <input type="email" aria-label="샘플 이메일" value="demo@kggroup.co.kr" readOnly/>
      <button type="button" className="btn btn-primary" onClick={() => { setCode(""); setError(""); onStep("sent"); }}>샘플 인증 메일 보내기</button>
    </>}
    {step === "sent" && <>
      <div className="sample-verification-mail">
        <strong>샘플 받은편지함</strong>
        <p>아카이브 인증 코드 <code>{sampleCode}</code></p>
      </div>
      <label>샘플 인증 코드<input value={code} onChange={event => { setCode(event.target.value); setError(""); }}
        inputMode="numeric" autoComplete="off" maxLength={6} required/></label>
      <button type="submit" className="btn btn-primary">{mode === "login" ? "인증하고 서비스 체험하기" : "인증하고 비밀번호 설정"}</button>
    </>}
    {step === "password" && <>
      <strong>비밀번호 설정</strong>
      <p>시연용 비밀번호를 입력해 주세요. 입력한 값은 저장되지 않아요.</p>
      <label>비밀번호<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required
        value={password} onChange={event => { setPassword(event.target.value); setError(""); }}/></label>
      <label>비밀번호 확인<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required
        value={confirmation} onChange={event => { setConfirmation(event.target.value); setError(""); }}/></label>
      <button type="submit" className="btn btn-primary">비밀번호 설정하고 서비스 체험하기</button>
    </>}
    {error && <p role="status">{error}</p>}
  </form>;
}

function AccountForm({ mode, setMode, busy, available, run, onLogin, onMessage, onSample, onRetry }: {
  mode: AccountMode; setMode: (mode: AccountMode) => void;
  busy: boolean; available: boolean; run: (operation: () => Promise<void>) => Promise<void>;
  onLogin: (session: Session) => void; onMessage: (message: string) => void; onSample: () => void; onRetry: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const changeMode = (next: typeof mode) => {
    setMode(next); setPassword(""); setCode(""); setCodeSent(false); if (available) onMessage("");
  };
  const emailOnly = mode !== "login" && !codeSent;
  const submit = () => run(async () => {
    if (mode === "login") {
      onLogin(await teamRequest<Session>({ action: "login", email, password }));
      return;
    }
    const result = await teamRequest<{ message: string }>({
      action: emailOnly ? `${mode}-code` : mode, email, password, code, name,
    });
    if (emailOnly) setCodeSent(true);
    else changeMode("login");
    onMessage(result.message);
  });
  return <form onSubmit={event => { event.preventDefault(); if (available && !busy) void submit(); }}>
    <fieldset className="team-account-fields" disabled={busy}>
    {mode !== "login" && <strong>{mode === "register" ? "회원가입" : "비밀번호 찾기"}</strong>}
    <input aria-label="사내 이메일" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
      required maxLength={80} placeholder="name@kggroup.co.kr"
      value={email} onChange={event => { setEmail(event.target.value); setCodeSent(false); setCode(""); }}/>
    {mode !== "login" && <p>@kggroup.co.kr 주소로 받은 인증 코드가 필요해요.</p>}
    {codeSent && <label>이메일 인증 코드<input required autoComplete="one-time-code" maxLength={43}
      value={code} onChange={event => setCode(event.target.value.trim())}/></label>}
    {mode === "register" && codeSent && <label>이름<input required autoComplete="name" maxLength={60}
      value={name} onChange={event => setName(event.target.value)}/></label>}
    {!emailOnly && <label>{mode === "reset" ? "새 비밀번호" : "비밀번호"}
      <input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"}
        minLength={mode === "login" ? undefined : 12} maxLength={128} required
        value={password} onChange={event => setPassword(event.target.value)}/></label>}
    {!available && <button type="button" className="btn btn-primary" disabled={busy} onClick={onSample}>샘플 인증 체험하기</button>}
    <button type="submit" className={available ? "btn btn-primary" : "btn"} disabled={!available || busy}>{emailOnly ? "인증 메일 보내기" :
      mode === "login" ? "로그인" : mode === "register" ? "가입 완료" : "비밀번호 변경"}</button>
    </fieldset>
    <div className="handoff-tools team-account-actions">
      {mode === "login" ? <>
        <button type="button" className="btn" disabled={busy} onClick={() => changeMode("register")}>회원가입</button>
        <button type="button" className="btn" disabled={busy} onClick={() => changeMode("reset")}>비밀번호 찾기</button>
      </> : <>
        {codeSent && <button type="button" className="btn" disabled={busy} onClick={() => setCodeSent(false)}>코드 다시 받기</button>}
      </>}
      {!available && <button type="button" className="btn team-account-retry" disabled={busy} onClick={onRetry}>서버 연결 다시 확인</button>}
    </div>
  </form>;
}

type EditorWorkPanel<T> = {
  local?:LocalWork; saveHere?:(title:string,copy:boolean)=>void;
  kind: Kind; takeSnapshot: () => T; restoreSnapshot: (snapshot: T) => void;
  enterEditor: () => void; initialNotes: string; disabled: boolean; launchRequest?: never;
};

export function TeamWorkPanel<T>(props: EditorWorkPanel<T> | { kind?: never; launchRequest: number }) {
  const editor = props.kind ? props : null;
  const navigation = useContext(TeamWorkNavigation);
  const dialog = useRef<HTMLDialogElement>(null);
  const account = useContext(TeamAccount);
  const [localSession, setLocalSession] = useState<Session | null>(null);
  const session = account ? account.session : localSession;
  const setSession = account?.setSession ?? setLocalSession;
  const [mode, setMode] = useState<AccountMode>("login");
  const [sampleStep, setSampleStep] = useState<SampleStep | null>(null);
  const { demo } = useArchiveAccess();
  const [work, setWork] = useState<Work | null>(null);
  const [localList,setLocalList]=useState<LocalWork[]>([]);
  const [localName,setLocalName]=useState("");
  const [phaseFilter,setPhaseFilter]=useState("");
  const matching=localList.filter(w=>(!phaseFilter || w.phase===phaseFilter) && [w.title,w.number,w.assignee,w.notes].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const [found, setFound] = useState<Work | null>(null);
  const [query, setQuery] = useState("");
  const [assignee, setAssignee] = useState("");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogTitle = useId();
  useEffect(()=>{
    setFound(null);setWork(null);setLocalList([]);setQuery("");setNotes("");setAssignee("");setMessage("");
  },[session?.user?.id,navigation?.owner,demo]);
  const lastOpened = useRef<Work | null>(null);
  const openWork = (item: Work) => {
    if (!editor) return;
    editor.restoreSnapshot(item.snapshot as T);
    editor.enterEditor();
    setWork(item);
    setFound(null);
    setAssignee("");
    setNotes(item.notes);
    setMessage("");
    dialog.current?.close();
  };
  const incoming = navigation?.incoming;
  useEffect(() => {
    if (!incoming || (demo && incoming.owner!==navigation?.owner) || !editor || incoming.kind !== editor.kind || lastOpened.current === incoming || editor.disabled) return;
    lastOpened.current = incoming;
    openWork(incoming);
  }, [incoming, editor?.kind, editor?.disabled]);

  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try { await operation(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "다시 시도해 주세요."); }
    finally { setBusy(false); }
  };
  const refreshSession = () => run(async () => {
    try { setSession(await teamRequest<Session>()); }
    catch (error) { setSession(null); throw error; }
  });
  const launchDialog = () => {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    setSampleStep(null);
    setMode("login");
    if(demo){
      setQuery("");setMessage("");setPhaseFilter("");setLocalName(editor?.local?.title??"");
      try{setLocalList(localWorks(navigation?.owner??"demo"));}catch{setLocalList([]);setMessage("작업 목록을 읽지 못했습니다.");}
    }
    panel.showModal();
    setFound(null);
    if (editor && !notes) setNotes(editor.initialNotes);
    if (!demo) void refreshSession();
  };
  const lastLaunch = useRef(0);
  const launchRequest = props.launchRequest;
  useEffect(() => {
    if (!launchRequest || lastLaunch.current === launchRequest) return;
    lastLaunch.current = launchRequest;
    launchDialog();
  }, [launchRequest]);
  const save = (action: "save" | "assign") => run(async () => {
    if (!editor || editor.disabled) return;
    const saved = await teamRequest<{ work: Work }>({
      action, kind: editor.kind, number: work?.number, revision: work?.revision,
      assignee, notes, snapshot: editor.takeSnapshot(),
    });
    setWork(saved.work);
    setMessage(action === "assign" ? `${saved.work.number} 담당 지정을 저장했어요.` : `${saved.work.number} 편집본을 저장했어요.`);
  });
  const canSave = !!editor && !!session?.user && session.user.role !== "pending" && (!work || (work.assignee ?? work.owner) === session.user.id);
  const canAssign = !!editor && !!work && work.owner === session?.user?.id && !work.assignee;

  return <>
    {editor && <button type="button" className="btn" onClick={launchDialog}><FolderSearch size={16}/> {demo?"내 작업 · 저장":work?.number ?? "팀 작업 저장·검색"}</button>}
    <dialog ref={dialog} className="team-work-dialog" aria-labelledby={dialogTitle} onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className="handoff-heading">
        <h2 id={dialogTitle}>{demo ? "내 작업" : session?.user ? "팀 작업 저장·검색" : "개인 로그인 · 작업 검색"}</h2>
        <div className="handoff-tools">
          {!demo && !session?.user && (mode !== "login" || sampleStep) && <button type="button" className="btn" disabled={busy} onClick={() => {
            if (sampleStep === "password") setSampleStep("sent");
            else if (sampleStep === "sent") setSampleStep("ready");
            else if (sampleStep === "ready") setSampleStep(null);
            else setMode("login");
          }}>뒤로가기</button>}
          <button type="button" className="btn" disabled={busy} onClick={() => dialog.current?.close()}>닫기</button>
        </div>
      </div>
      {demo ? <>
        <p>샘플 작업은 이 탭에만 저장됩니다. 탭을 닫으면 사라지며 실제 요청과 알림은 발송되지 않습니다.</p>
        {editor && <form onSubmit={e=>{e.preventDefault();editor.saveHere?.(localName,false);dialog.current?.close()}}>
          <label>작업명<input maxLength={80} value={localName} placeholder="비워 두면 작업번호로 저장" onChange={e=>setLocalName(e.target.value)}/></label>
          <div className="handoff-tools"><button className="btn btn-primary" disabled={editor.disabled}>현재 작업 저장</button>
          {editor.local && <button className="btn" type="button" disabled={editor.disabled} onClick={()=>{editor.saveHere?.(localName+" 복사본",true);dialog.current?.close()}}>복사본 저장</button>}</div></form>}
        <div className="work-filter"><input aria-label="내 작업 검색" placeholder="작업명, 번호, 담당자 검색" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="진행 상태" value={phaseFilter} onChange={e=>setPhaseFilter(e.target.value)}><option value="">전체 상태</option>{Object.entries(phases).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
        {message && <p role="alert">{message}</p>}
        {!matching.length && <p>{localList.length?"조건에 맞는 작업이 없습니다.":"교안이나 2차 디자인에서 ‘내 작업 · 저장’을 눌러 초안을 보관하세요."}</p>}
        {matching.map(item=><button key={item.number} className="asset-file-link" onClick={()=>{
          if(!window.confirm("저장하지 않은 편집 내용이 바뀔 수 있습니다. 이 작업을 여시겠어요?"))return;
          dialog.current?.close();navigation?.open(item);
        }}><strong>{item.title} · {phases[item.phase]}</strong><br/>{item.number} · v{item.revision} · {item.assignee??"직접 제작"}<br/>{item.updated}</button>)}
      </> : !session?.user && (sampleStep ?
        <SampleVerification mode={mode} step={sampleStep} onStep={setSampleStep} onComplete={() => {
          dialog.current?.close();
          setSampleStep(null);
          account?.setDemo(true);
        }}/> :
        <AccountForm key={mode} mode={mode} setMode={setMode} busy={busy} available={!!session} run={run}
          onLogin={value=>{setSession(value);if(value.user)dialog.current?.close()}} onMessage={setMessage} onSample={() => setSampleStep("ready")} onRetry={() => void refreshSession()}/>)}
      {!demo && session?.user && <>
        <div className="handoff-heading"><strong>{session.user.name} · {teamRoleLabel[session.user.role]}</strong><button className="btn" type="button" disabled={busy} onClick={() => void run(async () => {
          setSession(await teamRequest<Session>({ action: "logout" }));
          setFound(null); setQuery(""); setAssignee(""); setWork(null);
        })}>로그아웃</button></div>
        {session.user.role === "pending" ? <p>이메일 인증이 완료됐어요. 팀 관리자가 역할을 지정하면 작업을 저장하고 검색할 수 있어요.</p> : <form onSubmit={event => {
          event.preventDefault();
          setFound(null);
          void run(async () => { setFound((await teamRequest<{work: Work}>(undefined, "?number=" + encodeURIComponent(query.trim()))).work); });
        }}>
          <label>작업번호<input required value={query} onChange={event => { setQuery(event.target.value); setFound(null); }} placeholder="교안-2026-0001" maxLength={24}/></label>
          <button className="btn" type="submit" disabled={busy || !query.trim()}>작업번호 검색</button>
        </form>}
        {found && <button type="button" className="btn btn-primary" disabled={busy || editor?.disabled} onClick={() => {
          if (!window.confirm("저장하지 않은 편집 내용이 있다면 먼저 저장해 주세요. 검색한 작업을 열까요?")) return;
          if (navigation) { dialog.current?.close(); navigation.open(found); }
          else if (found.kind === editor?.kind) openWork(found);
        }}>{found.number} 편집본 열기</button>}
        {work && <div><strong>{work.number} · 개정 {work.revision}</strong>{work.notes && <p className="team-work-notes">{work.notes}</p>}</div>}
        {canSave && <button className="btn btn-primary" type="button" disabled={busy || editor?.disabled} onClick={() => void save("save")}><Save size={16}/> {work ? "편집본 저장" : "첫 저장 · 작업번호 발급"}</button>}
        {canAssign && <form onSubmit={event => { event.preventDefault(); void save("assign"); }}>
          <label>담당 디자이너<select required value={assignee} onChange={event => setAssignee(event.target.value)}><option value="">선택해 주세요</option>{session.designers.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
          <label>요청 내용<textarea required rows={3} maxLength={3000} value={notes} onChange={event => setNotes(event.target.value)}/></label>
          <button className="btn" type="submit" disabled={busy || editor?.disabled || !assignee || !notes.trim()}>담당 지정 · 요청 저장</button>
        </form>}
      </>}
      {!demo && !sampleStep && <p role="status">{busy ? "처리 중…" : message}</p>}
    </dialog>
  </>;
}
