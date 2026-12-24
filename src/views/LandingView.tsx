import { TeamAccountActions, TeamWorkNavigation } from "../components/TeamWorkPanel";
import React, { useMemo, useState } from "react";
import { Bookmark, ChevronRight, FolderOpen, Menu, Plus, WandSparkles } from "lucide-react";
import { DesignAsset } from "../types";
import { DesignThumbnail } from "../components/DesignThumbnail";
import { serviceName } from "../lib/taxonomy";
import { groupProjects, typeSummary } from "../lib/projects";

interface Props {
  assets: DesignAsset[];
  onSearch: (q: string) => void;
  onOpenMenu: () => void;
  onSelectAsset: (id: string) => void;
  onNavigateToLicense: () => void;
  onNavigate?: (view: "upload" | "prompt" | "license" | "browse" | "guide") => void;
  onSelectProject?: (key: string) => void;
  canUpload?: boolean;
  onOpenTeamWork?: () => void;
  onOpenSecondaryDesign?: () => void;
  serviceLocked?: boolean; deferToRouter?: boolean;
}

/**
 * 첫 화면: 폴더 하나.
 * 뒤에는 최근 작업 썸네일이 꽂혀 있고, 앞쪽 반투명 포켓에는 최근 등록 목록.
 */
export function LandingView({
  assets,
  onSearch,
  onOpenMenu,
  onSelectAsset,
  onNavigate,
  onSelectProject,
  canUpload = true,
  onOpenTeamWork,
  onOpenSecondaryDesign,
  serviceLocked = false, deferToRouter = false,
}: Props) {
  const owner = React.useContext(TeamWorkNavigation)?.owner ?? "guest";
  const [term,setTerm]=useState("");
  const [compact,setCompact]=useState(false);
  const [folderPick,pickFolder]=useState<DesignAsset|null>(null);
  const useService = (action: () => void) => {
    if (serviceLocked && !deferToRouter) onOpenTeamWork?.();
    else action();
  };

  const recent = useMemo(
    () => [...assets].sort((a, b) => b.uploadDate.localeCompare(a.uploadDate)),
    [assets],
  );
  const recentProjects = useMemo(
    () => groupProjects(assets).sort((a, b) => b.latestDate.localeCompare(a.latestDate)),
    [assets],
  );
  // 폴더에 꽂을 카드: 최근 작업 중 서로 다른 유형 위주로 5장
  const cards = useMemo(() => {
    const picked: DesignAsset[] = [];
    const seen = new Set<string>();
    // 세로 카드에 잘 맞는 작업(올린 이미지, 세로·정사각 유형)을 먼저
    const portrait = ["상세페이지", "풀페이지", "포스터", "카드뉴스", "팝업"];
    const fits = (a: DesignAsset) => Boolean(a.imageUrl) || portrait.includes(a.type);
    [...recent.filter(fits), ...recent.filter((a) => !fits(a))].forEach((a) => {
      if (picked.length < 5 && !seen.has(a.type)) {
        seen.add(a.type);
        picked.push(a);
      }
    });
    [...recent.filter(fits), ...recent].forEach((a) => {
      if (picked.length < 5 && !picked.includes(a)) picked.push(a);
    });
    // 가운데에 가장 최근 작업이 오도록 배치
    return [picked[3], picked[1], picked[0], picked[2], picked[4]].filter(Boolean);
  }, [recent]);

  return (
    <main><div className="landing2 archive-intro" style={compact?{display:"none"}:undefined}>
      <div className="landing2-top-actions">
        {onOpenTeamWork && <TeamAccountActions onOpen={onOpenTeamWork}/>}
        <button type="button" className="landing2-menu" onClick={() => useService(onOpenMenu)} aria-label="전체 메뉴 열기">
          <Menu size={22} />
        </button>
      </div>

      <style>{`
        .landing2.archive-intro{min-height:0;padding:54px 3vw 28px}
        .archive-heading{width:100%;max-width:1100px;display:grid;grid-template-columns:minmax(0, 41%) minmax(0,1fr);gap:clamp(36px,5vw,84px);align-items:center}
        .archive-heading .hero-title{margin:0;text-align:left;font-size:clamp(36px,4.2vw,60px);line-height:1.16}
        .archive-heading .hero-actions{justify-content:flex-start;gap:8px;margin-top:22px}
        .archive-heading .hero-pill{padding:0 15px;white-space:nowrap}
        .archive-heading .hero-first{margin-top:14px}
        @media(max-width:1080px){
          .archive-heading .hero-actions{display:grid;grid-template-columns:repeat(2,max-content)}
          .archive-heading .hero-pill{justify-content:center}
        }
        @media(max-width:760px){
          .landing2.archive-intro{padding:68px 16px 20px}
          .archive-heading{max-width:420px;grid-template-columns:100%;gap:20px}
          .archive-heading .hero-title{font-size:clamp(26px,8vw,36px)}
          .archive-heading .hero-actions{margin-top:14px;grid-template-columns:repeat(2,minmax(0,1fr))}
          .archive-heading .hero-pill{padding:0 4px;font-size:13px;height:39px}
        }
      `}</style>
      <section className="archive-heading" aria-label="디자인 자산 검색">
        <div className="hero">
        <div className="folder">
          <div className="folder-back" aria-hidden="true">
            <span className="folder-back-tab" />
          </div>

          <div className="folder-cards">
            {cards.map((a, i) => (
              <button
                key={a.id}
                type="button"
                className={`folder-card folder-card--${i}`}
                style={{ animationDelay: `${120 + Math.abs(i - 2) * 70}ms` }}
                onClick={() => pickFolder({...a})}
                aria-label={`${a.title} 보기`}
              >
                <DesignThumbnail asset={a} fit="cover" />
              </button>
            ))}
          </div>

          <div className="folder-front">
            <span className="folder-front-tab" aria-hidden="true" />
            <div className="folder-front-body">
              <ul className="folder-list" aria-label="최근 프로젝트">
                {recentProjects.slice(0, 3).map((p) => (
                  <li key={p.key}>
                    <button type="button" onClick={() => useService(() => onSelectProject?.(p.key))}>
                      <strong>{p.project}</strong>
                      <span>
                        {serviceName(p.service)} · {typeSummary(p.files).join(", ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              
            </div>
          </div>
        </div>

        </div>
        <div className="archive-intro-copy">
        <h1 className="hero-title">디자인 자산 아카이브</h1>

        <div className="hero-actions">
          {canUpload && (
            <button className="hero-pill hero-pill--primary" onClick={() => useService(() => onNavigate?.("upload"))}>
              <Plus size={16} strokeWidth={2.4} />
              등록하기
            </button>
          )}

          <button className="hero-pill" onClick={() => useService(() => onNavigate?.("browse"))}>
            <FolderOpen size={16} strokeWidth={2.2} />
            폴더로 보기
          </button>
          {onOpenSecondaryDesign && <button type="button" className="hero-pill" onClick={onOpenSecondaryDesign}>
            <WandSparkles size={16} strokeWidth={2.2} />
            2차 창작하기
          </button>}
        </div>

        <button className="hero-first" onClick={() => useService(() => onNavigate?.("guide"))}>
          <span className="hero-first-dot" aria-hidden="true">?</span>
          처음이신가요? <b>역할별 사용 가이드</b>
          <ChevronRight size={14} strokeWidth={2.4} />
        </button>
        </div>
      </section>
      </div>
      <section aria-label="디자인 둘러보기">
        <Discovery compact={compact} setCompact={setCompact} menu={onOpenMenu} key={serviceLocked?"public":owner} folderPick={folderPick} items={recent} owner={serviceLocked?"public":owner} locked={serviceLocked} term={term} setTerm={setTerm} open={onSelectAsset} advanced={onSearch}/>
      </section>
    </main>
  );
}



const swatches = [
  "1346d9 ffffff 74ecff 5 135",
  "ffd5e4 962238 ff6382 3 121",
  "131524 ffffff 8063ff 0 148",
  "ff622d 301729 ffd66a 2 105",
  "d9ceff 36258a 9378ff 1 139",
  "b8ff59 103a30 17975a 4 119",
  "c9efff 0a3b99 559fff 1 143",
  "ffb6d7 47173e fb3663 4 126",
  "fff0ae 245242 ff996e 3 144",
  "111e61 ffffff 3484ff 0 117",
  "056956 fff9d4 9ede53 2 131",
  "76caff 11295c ffffff 5 115",
  "fff3db 162d78 eb6024 0 136",
  "ae1938 ffffff f88a84 5 124",
  "e5eeff 143492 399fff 1 132",
  "c1efdb 105436 ffffff 3 127",
  "191919 ffffff d4ff2c 4 108",
  "ffe66e 103c97 2d87ff 2 117",
  "f7dfff 381c54 c784ff 3 129",
  "203974 ffffff 83f2ed 2 137",
  "ffe2cd 602117 ff6123 1 123",
  "4d2ea7 ffffff d8afff 4 122",
  "ffeeb9 9a2112 ff5432 0 115",
  "ffbec2 461c32 fff3dc 3 140"
];
function palette(a:DesignAsset){
  if(a.imageUrl||a.createdBy||!/^asset-([1-9]|[123]\d|40)$/.test(a.id))return null;
  return swatches[(Number(a.id.slice(6))*7+1)%swatches.length].split(" ");
}
function poster(a:DesignAsset){
  const colors=palette(a);
  if(!colors)return <DesignThumbnail asset={a}/>;
  const [paper,ink,accent,k,h]=colors;
  const title=a.title.replace(/ (상세페이지|배너|팝업|포스터|카드뉴스|썸네일|풀페이지)$/,"")||a.title;
  return <span className={"ref-poster t"+k} style={{background:"#"+paper,color:"#"+ink,"--ink":"#"+ink,"--a":"#"+accent,aspectRatio:"100/"+h} as React.CSSProperties}>
    <b aria-hidden="true"/><small>{serviceName(a.service)}　/　{a.year}</small>
    <strong style={{fontSize:title.length>13?"9cqw":"12cqw"}}>{title}</strong>
    <em style={{color:"#"+paper,background:"#"+ink}}>{a.type}　↗</em>
  </span>
}

function matches(a:DesignAsset, words:string[]) {
  const index=[a.title,a.project,a.type,a.service,a.course,a.designer,a.year,a.fileName,a.requestNo,...a.hashtags].join(" ").toLowerCase();
  return words.reduce((n,w)=>n+Number(index.includes(w)),0);
}

function affinity(a:DesignAsset,b:DesignAsset){
  const x=palette(a), y=palette(b);
  const style=x&&y ? Number(x[3]===y[3])*3+Number(x[0]===y[0])*2 : 0;
  return style + Number(a.type===b.type)*2 + Number(!!a.project && a.project===b.project && a.service===b.service)*3
    + a.hashtags.filter(t=>b.hashtags.includes(t)).length*3 + Number(!x && !y && !!a.accentColor && a.accentColor===b.accentColor);
}

function Discovery({compact,setCompact,menu,folderPick,items,owner,locked,term,setTerm,open,advanced}:{
  compact:boolean;setCompact:(v:boolean)=>void;menu:()=>void;
  folderPick:DesignAsset|null;items:DesignAsset[];owner:string;locked:boolean;term:string;setTerm:(v:string)=>void;open:Props["onSelectAsset"];advanced:Props["onSearch"]
}){
  const key="archive:pins:"+owner;
  const [pins,save]=useState<string[]>(()=>{
    try{const v=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(v)?v:[]}catch{return []}
  });
  const [only,filter]=useState(false);
  const [stack,visit]=useState<string[]>([]);
  const [notice,say]=useState("");
  const bar=React.useRef<HTMLDivElement>(null);
  const zoom=React.useRef<HTMLDialogElement>(null);
  const offset=React.useRef(0);
  React.useLayoutEffect(()=>{
    const saved=history.state?.archiveFeed;
    if(saved?.key===key&&!locked){
      setCompact(true);setTerm(saved.term);filter(saved.only);visit(saved.stack);offset.current=saved.offset;
      const state={...history.state};delete state.archiveFeed;history.replaceState(state,"");
    }
  },[key,locked,setTerm]);
  function openFile(id:string){
    if(locked)return open(id);
    history.replaceState({...history.state,archiveFeed:{key,term,only,stack,offset:offset.current}},"");
    open(id);
  }
  const current=items.find(a=>a.id===stack[stack.length-1]);
  const words=term.toLowerCase().split(/[\s,#]+/).filter(Boolean);
  const visible=items.filter(a=>!only||pins.includes(a.id));
  const results=current ? items.filter(a=>a!==current).map(a=>({a,n:affinity(current,a)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,9).map(x=>x.a):
    words.length ? visible.map(a=>({a,n:matches(a,words)})).filter(x=>x.n).sort((a,b)=>b.n-a.n).map(x=>x.a):visible;
  function focusFeed(){
    const el=bar.current?.parentElement;
    requestAnimationFrame(()=>el?.scrollIntoView({block:"start"}));
  }
  function home(){
    visit([]);filter(false);setTerm("");say("");setCompact(false);
    requestAnimationFrame(()=>window.scrollTo(0,0));
  }
  const topics=useMemo(()=>Array.from(new Set([
    "겨울","연말","프로모션","배너","포스터","카드뉴스","상세페이지","IT",
    ...items.flatMap(a=>a.hashtags.map(t=>t.replace(/^#/,"")))
  ])).filter(t=>t&&!/^\d+$/.test(t)&&items.some(a=>matches(a,[t.toLowerCase()]))).slice(0,11),[items]);
  function browse(q:string,saved=false){
    visit([]);filter(saved);setTerm(q);say("");focusFeed()
  }
  function select(a:DesignAsset){

    if(!current)offset.current=Math.max(0,-(bar.current?.parentElement?.getBoundingClientRect().top??0));
    setCompact(true);
    visit([...stack,a.id]);say("");focusFeed()
  }
  React.useEffect(()=>{
    if(folderPick && items.some(a=>a.id===folderPick.id)){
      offset.current=0;setCompact(true);visit([folderPick.id]);say("");focusFeed()
    }
  },[folderPick]);
  function leave(all=false){
    visit(all?[]:stack.slice(0,-1));say("");
    if(all||stack.length===1)requestAnimationFrame(()=>window.scrollTo(0,offset.current));
    else focusFeed()
  }
  function pin(id:string){
    if(locked)return open(id);
    const next=pins.includes(id)?pins.filter(i=>i!==id):[...pins,id];
    save(next);say("");
    try{localStorage.setItem(key,JSON.stringify(next))}catch{say("현재 화면에서만 저장됩니다.")}
  }
  const visual=(a:DesignAsset)=>a.imageUrl?<img loading="lazy" src={a.imageUrl} alt={a.title}/>:poster(a);
  function tiles(list:DesignAsset[]){return (
      <div className="tiles">{list.map(a=><div className="tile" key={a.id}>
        <button className="artwork" aria-label={a.title+" 보기"} onClick={()=>select(a)}>{visual(a)}</button>
        <div className="caption"><button onClick={()=>select(a)}>{a.title}</button>
          <button aria-label={a.title+" 스크랩"} aria-pressed={pins.includes(a.id)} onClick={()=>pin(a.id)}><Bookmark size={19} strokeWidth={1.8} fill={pins.includes(a.id)?"currentColor":"none"}/></button></div>
      </div>)}</div>
  )}
  const more=current?items.filter(a=>a!==current&&!results.includes(a)):[];
  const split=Math.min(more.length,Math.max(1,Math.ceil((more.length+results.length-3)*0.55)));
  return <div className="discover">
    <style>{`

    .discover .ref-poster{position:relative;display:block;overflow:hidden;isolation:isolate;container-type:inline-size;text-align:left;width:100%;border-radius:14px}
    .ref-poster small,.ref-poster strong,.ref-poster em{position:absolute;left:7%;line-height:1.15}
    .ref-poster small{top:5%;font-size:3.6cqw;font-weight:700;letter-spacing:.05em}
    .ref-poster strong{top:13%;width:87%;font-weight:900;letter-spacing:-.065em;line-height:1.12;word-break:keep-all;overflow-wrap:anywhere}
    .ref-poster em{bottom:5%;padding:2cqw 4cqw;font-size:3.8cqw;font-weight:700;font-style:normal;border-radius:24px}
    .ref-poster b{position:absolute;display:block;z-index:-1;bottom:-5%;right:-12%;width:89%;aspect-ratio:1;background:repeating-radial-gradient(circle,#0000 0 4%,var(--a) 4% 7%);border-radius:50%}
.ref-poster.t1 b{background:radial-gradient(circle at 35% 22%,white, var(--a) 30%,#0000 72%),linear-gradient(140deg,#fff,var(--ink));width:65%;bottom:7%;right:7%;box-shadow:-24cqw 5cqw 25cqw #0002}.ref-poster.t2 b{background:repeating-conic-gradient(var(--a) 0 10deg,transparent 10deg 20deg);width:130%;bottom:-55cqw}.ref-poster.t3 b{background:var(--a);width:41%;right:14%;bottom:12%;box-shadow:-30cqw 0 var(--a),-15cqw -16cqw var(--a),-15cqw 16cqw var(--a)}.ref-poster.t3 b:after{content:'';position:absolute;inset:23%;left:-13%;right:59%;background:#ffd943;border-radius:50%}.ref-poster.t4 b{border-radius:0;background:repeating-linear-gradient(90deg,var(--a) 0 6%,transparent 6% 10%);transform:skewY(-32deg);width:120%;bottom:-51cqw}
.ref-poster.t5 b{background:radial-gradient(circle at 50% 50%,var(--a),transparent 67%);width:140%;right:-20%;bottom:-45%}.ref-poster.t5 b:after{content:'✳';font:70cqw Arial;color:var(--ink);position:absolute;left:32%;top:12%}
    .discover{padding:0 3vw 60px;max-width:1900px;margin:auto;overflow-wrap:anywhere}
    .discover button{cursor:pointer}
    .discover .tools{position:sticky;top:0;z-index:12;background:white;padding:14px 0;box-shadow:0 -1px #eee;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .discover .tools.compact-tools{position:sticky;gap:12px;padding:12px 0;border-bottom:1px solid #eee;margin-bottom:16px}
    .discover .feed-home,.discover .feed-menu{display:flex;align-items:center;gap:10px;font-weight:750;font-size:18px;letter-spacing:-.05em;white-space:nowrap}
    .discover .feed-menu{padding:8px;border-radius:50%}
    .discover .feed-menu:hover{background:#f3f5f8}
    .discover .feed-tags{flex:0 0 100%;display:flex;gap:8px;overflow-x:auto;white-space:nowrap;scrollbar-width:thin}
    .discover .feed-tags button{flex-shrink:0}
    .discover .compact-tools .feed-tags button[aria-pressed=true]{background:#17191f}
    @media(max-width:720px){
      .discover .tools.compact-tools{gap:8px}
      .discover .compact-tools .feed-home{margin-right:auto;font-size:15px;gap:5px}
      .discover .compact-tools input{order:1;flex-basis:100%}
      .discover .feed-tags{order:2}
      .discover .compact-tools .pill{font-size:13px;padding:8px 11px}
      .discover .feed-menu{padding:4px}
    }
    .discover .tools input{background:#f3f5f8;border-radius:24px;padding:12px 20px;min-width:160px;flex:1}
    .discover .pill{border-radius:22px;background:#f3f5f8;padding:10px 15px;font-size:14px;font-weight:600}
    .discover .pill:hover,.discover .pill[aria-pressed=true]{color:white;background:#076bdb}
    .discover .tiles{columns:235px;column-gap:16px}
    .discover .tile{break-inside:avoid;padding-bottom:18px}
    .discover .artwork,.discover img,.discover .design-thumbnail,.discover .design-thumbnail svg{width:100%;height:auto;display:block;padding:0;border-radius:14px}
    .discover .artwork{overflow:hidden;background:#f3f5f8;max-height:520px}
    .discover .artwork:hover{filter:brightness(.92)}
    .discover .caption{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:14px;font-weight:600;padding:6px 2px}
    .discover .caption button:first-child{text-align:left}
    .discover .caption button:last-child{color:#191919;padding:6px}.discover .caption button[aria-pressed=true]{color:#076bdb}
    .discover .pair{display:grid;grid-template-columns:53% 1fr;gap:24px;align-items:start}
    .discover .panel{min-width:0} @media(max-width:950px){.discover .pair{display:flex!important;flex-direction:column}.discover .panel{display:contents}.discover .pair>div{width:100%}.discover .panel>.more{order:3;width:100%}}.discover .more{margin-top:22px}.discover .pair .tiles{columns:2}@media(min-width:1450px){.discover .pair .tiles{columns:3}}
    .discover .info{width:100%;display:grid;grid-template-columns:55% 1fr;border:1px solid #ddd;border-radius:16px;max-height:calc(100dvh - 202px);overflow:auto}
    .discover .info .artwork{align-self:start;max-height:none}
    .discover .meta{padding:20px;line-height:1.7;min-width:0;display:flex;flex-direction:column}
    .discover .meta-body{flex:1}
    .discover h2{font-size:21px;font-weight:700;margin-bottom:12px}
    .discover .meta button{margin:5px 5px 6px 0}
    .discover .meta .file-action{position:sticky;bottom:0;background:white;padding-top:16px}
    .discover .meta .filelink{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;margin:0;padding:10px 14px;border-radius:24px;background:#0667d6;color:white;font-size:15px;font-weight:700;cursor:pointer}
    .discover .meta .filelink:hover{background:#0454b4}
    .discover .meta .filelink:active{background:#003f91}
    .discover .meta .filelink:focus-visible{outline:3px solid #81baff;outline-offset:3px}
    @media(max-width:950px){.discover .meta .file-action{position:static}}
    .discover dialog{margin:auto;border:0;border-radius:16px;width:min(860px,95vw);max-height:92dvh}
    .discover dialog::backdrop{background:#000a}
    @media(max-width:950px){.discover .pair{display:block}.discover .panel{position:static;margin-bottom:20px}.discover .info{max-height:none}.discover .tools{position:static}.discover .tiles{columns:2}}
    @media(max-width:600px){.discover .info{display:block}.discover .tools input{flex-basis:100%}.discover .tiles{column-gap:10px}}
    `}</style>
    <div className={compact?"tools compact-tools":"tools"} ref={bar}>
      {compact&&<button type="button" className="feed-home" title="메인으로" onClick={home}>
        <svg width="27" height="27" viewBox="0 0 30 30" aria-hidden="true" fill="#0868ee">
          <g transform="rotate(-10 15 15)">{[2,16].map(x=>[2,16].map(y=><rect key={x+"-"+y} x={x} y={y} width="12" height="12" rx="3.5"/>))}</g>
        </svg>디자인 자산 아카이브
      </button>}
      <input type="search" aria-label="피드 검색" placeholder="프로젝트, 유형, 디자이너, 태그 검색" value={term} onChange={e=>browse(e.target.value,only)}/>
      {!compact&&<button className="pill" onClick={()=>browse("")}>전체</button>}
      <button className="pill" aria-pressed={only} onClick={()=>locked?advanced(""):browse("",!only)}>내 스크랩</button>
      {!compact&&<button className="pill" onClick={()=>advanced(term)}>상세 검색 ↗</button>}
      {compact&&<>
        <button type="button" className="feed-menu" aria-label="전체 메뉴 열기" onClick={menu}><Menu size={23}/></button>
        <div className="feed-tags">
          {current&&<><button className="pill" onClick={()=>leave()}>← 이전</button>
          <button className="pill" onClick={()=>leave(true)}>목록으로</button></>}
          {["",...topics].map(t=><button key={t} className="pill" aria-pressed={!only&&term===t} onClick={()=>browse(t)}>{t||"전체"}</button>)}
          <button className="pill" onClick={()=>advanced(term)}>상세 검색 ↗</button>
        </div>
      </>}
    </div>
    <div role="status">{notice}</div>
    <div className={current?"pair":""}>
    {current&&<div className="panel">
      <div className="info">
        <button className="artwork" aria-label="이미지 확대" onClick={()=>zoom.current?.showModal()}>{visual(current)}</button>
        <div className="meta"><div className="meta-body"><h2>{current.title}</h2>
          <p>{serviceName(current.service)} · {current.year} · {current.type}</p>
          <p>{current.designer} · {current.version}</p>
          {current.hashtags.map(t=><button key={t} className="pill" onClick={()=>browse(t)}>#{t.replace(/^#/,"")}</button>)}
          <hr style={{margin:"16px 0"}}/>
          <button className="pill" aria-pressed={pins.includes(current.id)} onClick={()=>pin(current.id)}>{pins.includes(current.id)?"저장됨":"스크랩"}</button>
          {current.filePath&&<><button className="pill" onClick={async()=>{try{await navigator.clipboard.writeText(current.filePath);say("경로를 복사했습니다.")}catch{window.prompt("경로 복사",current.filePath)}}}>경로 복사</button><p>{current.filePath}</p></>}
          </div>
          <div className="file-action">
            <button type="button" className="filelink" title="수정 이력 · 원본 경로 · 저작권 및 사용 범위" onClick={()=>openFile(current.id)}>
              파일 자세히 보기 <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {more.length>0&&<div className="more"><h2>다른 디자인 둘러보기</h2>{tiles(more.slice(0,split))}</div>}
      <dialog ref={zoom}><button className="pill" onClick={()=>zoom.current?.close()}>닫기</button>{visual(current)}</dialog>
    </div>}
    <div><h2>{current?"비슷한 디자인":only?"내 스크랩":words.length?"검색 결과":"최근 디자인"}</h2>
      {!results.length&&<p>{current?"관련 디자인이 없습니다.":only?"조건에 맞는 스크랩이 없습니다.":"검색어를 바꿔 보세요."}</p>}
      {tiles(results)}
      {more.length>split&&<div className="more"><h2>더 많은 디자인</h2>{tiles(more.slice(split))}</div>}
    </div></div>
  </div>
}
