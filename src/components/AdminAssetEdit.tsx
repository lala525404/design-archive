import React, { useEffect, useId, useRef, useState } from "react";
import { INITIAL_SAN_DOLL_FONTS } from "../data/sampleAssets";
import type { DesignAsset } from "../types";
import { catalogLabel, catalogOptions, recordedBytes, useArchiveCatalog } from "../lib/archiveCatalog";
import { assetSourceUrl } from "../lib/assetLinks";

export function AdminAssetEdit({ asset, onSave, onClose }: {
  asset: DesignAsset; onSave: (asset: DesignAsset) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const catalog = useArchiveCatalog();
  const [draft, setDraft] = useState(asset);
  const [urls, setUrls] = useState(asset.sourceUrls?.join("\n") ?? "");
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  const change = <K extends keyof DesignAsset,>(key: K, value: DesignAsset[K]) =>
    setDraft(current => ({ ...current, [key]: value }));
  const fields = [
    ["title", "자산 제목"], ["project", "프로젝트명"], ["fileName", "파일명"], ["filePath", "저장위치"],
  ] as const;
  const tools = [...new Set([...catalogOptions(catalog, "tools", "active").map(entry => entry.id), ...draft.tools])];
  return <dialog ref={dialog} aria-labelledby={id} className="team-work-dialog archive-asset-edit"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="handoff-heading"><h2 id={id}>자산 정보 수정</h2><button type="button" className="btn" onClick={onClose}>닫기</button></div>
    <p>고유번호 {asset.id} · 등록 정보를 수정하며, 원본 NAS 파일은 이동하지 않아요.</p>
    <form onSubmit={event => {
      event.preventDefault();
      const fileSize = draft.fileSize?.trim();
      if (fileSize && recordedBytes(fileSize) === null) { setError("용량을 32 MB, 500 KB처럼 입력해 주세요."); return; }
      const lines = urls.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
      const sourceUrls = lines.map(assetSourceUrl);
      if (lines.length > 20 || sourceUrls.some(url => !url)) { setError("사용 URL은 http:// 또는 https:// 주소로 줄마다 하나씩 최대 20개 입력해 주세요."); return; }
      onSave({
        ...draft, title: draft.title.trim(), project: draft.project.trim(), fileName: draft.fileName.trim(),
        filePath: draft.filePath.trim(), fileSize: fileSize || undefined,
        sourceUrls: [...new Set(sourceUrls.filter((url): url is string => !!url))],
      });
    }}>
      <div className="archive-edit-grid">
        {fields.map(([key, label]) => <label key={key}>{label}<input value={draft[key]} maxLength={key === "filePath" ? 500 : 180}
          required={key === "title" || key === "project"} onChange={event => change(key, event.target.value)}/></label>)}
        <label>본부<select value={draft.service} onChange={event => change("service", event.target.value)}>
          {catalogOptions(catalog, "departments", "active", draft.service).map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select></label>
        <label>디자이너<select value={draft.designer} onChange={event => change("designer", event.target.value)}>
          {catalogOptions(catalog, "designers", "active", draft.designer).map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select></label>
        <label>작업 유형<select value={draft.type} onChange={event => change("type", event.target.value as DesignAsset["type"])}>
          {catalogOptions(catalog, "types", "active", draft.type).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label>등록일<input type="date" value={draft.uploadDate} onChange={event => change("uploadDate", event.target.value)}/></label>
        <label>라이선스 상태<select value={draft.licenseStatus} onChange={event => change("licenseStatus", event.target.value as DesignAsset["licenseStatus"])}>
          <option value="verified">확인 완료</option><option value="needs_review">검토 필요</option>
          <option value="restricted">사용 제한</option><option value="expired">만료</option>
        </select></label>
        <label>라이선스 사용 기한<input type="date" value={draft.licenseExpiresOn ?? ""}
          onChange={event => change("licenseExpiresOn", event.target.value || undefined)}/></label>
        <label>라이선스 담당자<input value={draft.licenseOwner ?? ""} maxLength={120}
          onChange={event => change("licenseOwner", event.target.value || undefined)}/></label>
        <label>라이선스 증빙·출처<input value={draft.licenseEvidence ?? ""} maxLength={500} placeholder="증빙 파일 위치 또는 출처"
          onChange={event => change("licenseEvidence", event.target.value || undefined)}/></label>
        <label>기록 용량<input value={draft.fileSize ?? ""} placeholder="예: 32 MB" maxLength={30} onChange={event => change("fileSize", event.target.value)}/></label>
      </div>
      <fieldset className="archive-edit-tools"><legend>사용한 툴</legend>{tools.map(tool => <label key={tool}>
        <input type="checkbox" checked={draft.tools.includes(tool)} onChange={event =>
          change("tools", event.target.checked ? [...draft.tools, tool] : draft.tools.filter(value => value !== tool))}/>
        {catalogLabel(catalog, "tools", tool)}
      </label>)}</fieldset>
      <fieldset className="archive-edit-tools"><legend>사용한 서체</legend>{INITIAL_SAN_DOLL_FONTS.map(font=><label key={font.id}>
        <input type="checkbox" checked={draft.fontIds?.includes(font.id) ?? false} onChange={event=>{
          const ids=draft.fontIds ?? [];
          change("fontIds",event.target.checked?[...ids,font.id]:ids.filter(id=>id!==font.id));
          if(event.target.checked) change("hasSandoll",true);
        }}/>{font.fontName}</label>)}</fieldset>
      <label>사용 URL<textarea value={urls} maxLength={6000} rows={2} onChange={event => setUrls(event.target.value)}/></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary">수정 저장</button>
    </form>
  </dialog>;
}
