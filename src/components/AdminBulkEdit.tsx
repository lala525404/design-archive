import React, { useEffect, useId, useRef, useState } from "react";
import { catalogLabel, catalogOptions, useArchiveCatalog } from "../lib/archiveCatalog";
import type { DesignAsset } from "../types";

export function AdminBulkEdit({ assets, visibleCount, onApply, onClose }: {
  assets: DesignAsset[];
  visibleCount: number;
  onApply: (assets: DesignAsset[]) => void;
  onClose: () => void;
}) {
  const catalog = useArchiveCatalog();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [department, setDepartment] = useState("");
  const [designer, setDesigner] = useState("");
  const [tool, setTool] = useState("");
  const [preview, setPreview] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const changes = assets.flatMap(asset => {
    const next = { ...asset };
    const notes: string[] = [];
    if (department && department !== asset.service) {
      next.service = department;
      notes.push(`본부 ${catalogLabel(catalog, "departments", asset.service)} → ${catalogLabel(catalog, "departments", department)}`);
    }
    if (designer && designer !== asset.designer) {
      next.designer = designer;
      notes.push(`디자이너 ${catalogLabel(catalog, "designers", asset.designer)} → ${catalogLabel(catalog, "designers", designer)}`);
    }
    if (tool && !asset.tools.includes(tool)) {
      next.tools = [...asset.tools, tool];
      notes.push(`툴 추가 ${catalogLabel(catalog, "tools", tool)}`);
    }
    return notes.length ? [{ next, notes }] : [];
  });
  return <dialog ref={dialog} aria-labelledby={heading} className="team-work-dialog archive-asset-edit"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="handoff-heading"><h2 id={heading}>{preview ? "변경 미리보기" : "선택 자산 일괄 수정"}</h2><button className="btn" onClick={onClose}>닫기</button></div>
    <p>선택한 자산 {assets.length}개{visibleCount < assets.length && ` · 현재 필터에서 숨겨진 자산 ${assets.length - visibleCount}개 포함`}</p>
    {preview ? <>
      <p role="status">{changes.length}개 변경 · {assets.length - changes.length}개 유지</p>
      <ul className="archive-settings-list">{changes.map(({ next, notes }) => <li key={next.id}>
        <strong>{next.title} · {next.id}</strong><span>{notes.join(" · ")}</span>
      </li>)}</ul>
      <div className="archive-admin-links">
        <button className="btn" onClick={() => setPreview(false)}>이전</button>
        <button className="btn btn-primary" disabled={!changes.length} onClick={() => onApply(changes.map(({ next }) => next))}>변경 적용</button>
      </div>
    </> : <>
      <div className="archive-edit-grid">
        <label>본부<select value={department} onChange={event => setDepartment(event.target.value)}>
          <option value="">변경 없음</option>{catalogOptions(catalog, "departments", "active").map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select></label>
        <label>디자이너<select value={designer} onChange={event => setDesigner(event.target.value)}>
          <option value="">변경 없음</option>{catalogOptions(catalog, "designers", "active").map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select></label>
        <label>사용한 툴 추가<select value={tool} onChange={event => setTool(event.target.value)}>
          <option value="">변경 없음</option>{catalogOptions(catalog, "tools", "active").map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
        </select></label>
      </div>
      <button className="btn btn-primary" disabled={!changes.length} onClick={() => setPreview(true)}>변경 미리보기</button>
    </>}
  </dialog>;
}
