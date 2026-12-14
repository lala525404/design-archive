import React, { useId, useState } from "react";
import { PageTitle } from "../components/Chrome";
import { type ArchiveCatalog, type CatalogGroup } from "../lib/archiveCatalog";
import { ArchiveManagementPanels, managementPanels, type ManagementPanel, type ManagementProps } from "../components/ArchiveManagementPanels";

const catalogLabels: Record<CatalogGroup, string> = {
  departments: "본부", designers: "업로더·디자이너", tools: "사용한 툴", types: "작업 유형",
};
const settingsTabs = Object.keys(managementPanels) as ManagementPanel[];

type Props = ManagementProps & {
  initialPanel?: ManagementPanel; catalog: ArchiveCatalog; onChange: (value: ArchiveCatalog) => void;
  onBack: () => void;
};

export function AdminSettingsView({ catalog, onChange, onBack, initialPanel, ...management }: Props) {
  const { assets } = management;
  const id = useId();
  const [panel, setPanel] = useState<ManagementPanel>(initialPanel ?? "catalog");
  const [group, setGroup] = useState<CatalogGroup>("departments");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const entries = catalog[group];
  const reserved = (id: string) => assets.some(asset => ({
    departments: asset.service === id,
    designers: asset.designer === id || !!asset.versions?.some(version => version.designer === id),
    tools: asset.tools.includes(id),
    types: asset.type === id,
  })[group]);
  const update = (next: typeof entries) => onChange({ ...catalog, [group]: next });
  const clear = () => { setEditing(null); setName(""); };
  const submit = () => {
    const label = name.trim();
    if (!label || entries.some(entry => entry.id !== editing && (entry.label === label || entry.id === label))) {
      setMessage("이름이 비어 있거나 이미 사용 중이에요."); return;
    }
    if (editing) update(entries.map(entry => entry.id === editing ? { ...entry, label } : entry));
    else {
      // The existing identifier remains stable on rename. Do not reuse one found in a saved asset.
      const id = group === "departments" ? `본부-${crypto.randomUUID()}` : label;
      if (reserved(id)) { setMessage("기존 자산에서 사용 중인 이름이에요. 목록에서 복원해 주세요."); return; }
      update([...entries, { id, label, active: true, filter: true }]);
    }
    setMessage(editing ? "이름을 수정했어요." : "항목을 추가했어요.");
    clear();
  };
  const catalogContent = (
    <div className="archive-catalog-panel">
      <label className="archive-catalog-select">
        관리할 목록
        <select value={group} onChange={event => {
          setGroup(event.target.value as CatalogGroup);
          clear();
          setMessage("");
        }}>
          {Object.entries(catalogLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <p className="archive-settings-note">등록에서 비활성화하거나 필터에서 숨길 수 있어요. 자산이 사용하는 항목은 기록을 보존하기 위해 목록에서 비활성화합니다.</p>
      {group !== "types" && <form className="archive-settings-form" onSubmit={event => { event.preventDefault(); submit(); }}>
        <label>{editing ? "이름 수정" : "새 항목 이름"}<input required maxLength={60} value={name} onChange={event => setName(event.target.value)}/></label>
        <button type="submit" className="btn btn-primary">{editing ? "저장" : "추가"}</button>
        {editing && <button type="button" className="btn" onClick={clear}>취소</button>}
      </form>}
      <ul className="archive-settings-list">
        {entries.map(entry => <li key={entry.id}>
          <strong>{entry.label}{!entry.active && <small> · 비활성</small>}</strong>
          <label><input type="checkbox" checked={entry.filter} disabled={!entry.active} onChange={event =>
            update(entries.map(item => item.id === entry.id ? { ...item, filter: event.target.checked } : item))}/> 필터 표시</label>
          {group !== "types" && <>
            <button type="button" className="btn" onClick={() => { setEditing(entry.id); setName(entry.label); }}>이름 수정</button>
            <button type="button" className="btn" onClick={() => {
              if (!entry.active || reserved(entry.id)) {
                update(entries.map(item => item.id === entry.id ? { ...item, active: !entry.active } : item));
                setMessage(entry.active ? "등록·필터 목록에서 비활성화했어요. 기존 자산 기록은 남아 있어요." : "등록 목록에 복원했어요.");
              } else if (window.confirm(`‘${entry.label}’ 항목을 삭제할까요?`)) {
                update(entries.filter(item => item.id !== entry.id));
                if (editing === entry.id) clear();
                setMessage("항목을 삭제했어요.");
              }
            }}>{!entry.active ? "복원" : reserved(entry.id) ? "비활성화" : "삭제"}</button>
          </>}
        </li>)}
      </ul>
      <p role="status">{message}</p>
    </div>
  );

  return <main className="page-shell archive-admin">
    <PageTitle title="관리 설정" subtitle="샘플 자산의 등록 기준과 운영 설정을 관리하세요. 변경 사항은 현재 샘플 세션에 적용돼요." onBack={onBack}/>
    <div className="archive-settings">
      <div className="archive-settings-tabs" role="tablist" aria-label="관리 설정">
        {settingsTabs.map((key, index) => <button type="button" key={key} role="tab" id={`${id}-tab-${key}`}
          aria-selected={panel === key} aria-controls={`${id}-panel-${key}`} tabIndex={panel === key ? 0 : -1}
          onClick={() => setPanel(key)} onKeyDown={event => {
            let nextIndex: number;
            switch (event.key) {
              case "ArrowLeft": nextIndex = (index - 1 + settingsTabs.length) % settingsTabs.length; break;
              case "ArrowRight": nextIndex = (index + 1) % settingsTabs.length; break;
              case "Home": nextIndex = 0; break;
              case "End": nextIndex = settingsTabs.length - 1; break;
              default: return;
            }
            event.preventDefault();
            const next = settingsTabs[nextIndex];
            setPanel(next);
            event.currentTarget.ownerDocument.getElementById(`${id}-tab-${next}`)?.focus();
          }}>{managementPanels[key]}</button>)}
      </div>
      {settingsTabs.map(key => <section key={key} className="archive-settings-panel" role="tabpanel"
        id={`${id}-panel-${key}`} aria-labelledby={`${id}-tab-${key}`} hidden={panel !== key} tabIndex={0}>
        {panel === key && (key === "catalog" ? catalogContent : <ArchiveManagementPanels panel={key} {...management}/>)}
      </section>)}
    </div>
  </main>;
}
