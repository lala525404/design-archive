import type { Work } from "../components/TeamWorkPanel";
export const phases = {draft:"초안",requested:"디자인 요청",working:"디자인 작업 중",review:"기획 검토",revision:"수정 요청",approved:"최종 확정"};
export type Phase = keyof typeof phases;
export type LocalWork = Work & { title:string; phase:Phase; feedback:string; updated:string; history:string[] };
const storageKey = (owner:string) => "archive.work.v1."+encodeURIComponent(owner);
export function localWorks(owner:string):LocalWork[] {
  const data = JSON.parse(sessionStorage.getItem(storageKey(owner)) ?? "[]");
  if (!Array.isArray(data) || data.some(w=>!w || w.owner!==owner || !Object.hasOwn(phases,w.phase) || !w.snapshot || !Array.isArray(w.history))) throw Error("저장 목록을 읽지 못했습니다.");
  return data;
}
export function saveLocal(owner:string, item:Pick<LocalWork,"title"|"kind"|"phase"|"notes"|"feedback"|"snapshot"|"assignee">,previous?:LocalWork){
  const list=localWorks(owner);
  const prior=list.find(w=>w.number===previous?.number);
  if(previous && (!prior || prior.revision!==previous.revision || prior.kind!==item.kind)) throw Error("목록에서 최신 작업을 다시 열어 주세요.");
  const label=item.kind==="course"?"교안":"디자인";
  const number=prior?.number ?? label+"-"+crypto.randomUUID().slice(0,8).toUpperCase();
  const updated=new Date().toLocaleString("ko-KR");
  const record:LocalWork={...item,owner,number,updated,revision:(prior?.revision??0)+1,
    title:item.title.trim() || number,
    history:[...(prior?.history??[]),updated+" · "+phases[item.phase]+(item.phase==="revision"?" · "+item.feedback:"")]};
  sessionStorage.setItem(storageKey(owner),JSON.stringify([record,...list.filter(w=>w.number!==number)]));
  return record;
}
