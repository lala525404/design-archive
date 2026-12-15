import React, { useState } from "react";
import { Plus } from "lucide-react";
import { AdminAssetEdit } from "./AdminAssetEdit";
import { catalogLabel, catalogOptions, capacityLabel, recordedBytes, useArchiveCatalog } from "../lib/archiveCatalog";
import { accountAccess, canRestoreEntry, describeChange, isDesignerDemoAccount, licenseReview, managedDemoAccounts, permissions, registrationFields, registrationPolicy, type AccessPolicy, type AuditEntry, type DemoAccount, type ManagementSettings } from "../lib/archiveManagement";
import type { AssetType, DesignAsset, UserRole } from "../types";

export const managementPanels = {
  catalog: "등록·필터 목록",
  registration: "등록 기준",
  licenses: "라이선스·알림",
  access: "계정·권한",
  history: "변경 이력·휴지통",
  storage: "저장소",
} as const;
export type ManagementPanel = keyof typeof managementPanels;

export type ManagementProps = {
  assets: DesignAsset[];
  settings: ManagementSettings;
  audit: AuditEntry[];
  onSettings: (settings: ManagementSettings, label: string) => void;
  onRestore: (entry: AuditEntry) => void;
  onEditAsset: (asset: DesignAsset) => void;
  onOpenAssets: () => void;
  onAddType?: (name: string) => AssetType | null;
  onPreviewAccount?: (id: string) => void;
};

const reviewLabels = { review: "확인 필요", soon: "만료 예정", expired: "만료" };
const roles: Record<UserRole, string> = { user: "기획자·일반 사용자", designer: "디자이너", admin: "관리자" };

export function ArchiveManagementPanels({ panel, assets, settings, audit, onSettings, onEditAsset, onRestore, onOpenAssets, onAddType, onPreviewAccount }: ManagementProps & { panel: Exclude<ManagementPanel, "catalog"> }) {
  const catalog = useArchiveCatalog();
  const [type, setType] = useState<AssetType>("상세페이지");
  const [typeName, setTypeName] = useState("");
  const [accountId, setAccountId] = useState(() => managedDemoAccounts(settings, catalog.designers)[0]?.id ?? "");
  const [registrationDesigner, setRegistrationDesigner] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountError, setAccountError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [review, setReview] = useState<keyof typeof reviewLabels | "">("");
  const [editor, setEditor] = useState("");
  const [trashOnly, setTrashOnly] = useState(false);
  const [role, setRole] = useState<Exclude<UserRole, "admin">>("designer");
  const [draft, setDraft] = useState(settings);
  const change = <K extends keyof ManagementSettings,>(key: K, value: ManagementSettings[K]) =>
    setDraft(data => ({ ...data, [key]: value }));
  const edit = assets.find(asset => asset.id === editor);
  const save = (keys: (keyof ManagementSettings)[]) => {
    const patch = Object.fromEntries(keys.map(key => [key, draft[key]]));
    for (const key of ["filenamePattern", "reminderRecipient", "expectedPath"] as const) {
      if (key in patch) patch[key] = draft[key].trim();
    }
    if (keys.includes("designerRegistration")) {
      patch.designerRegistration = Object.fromEntries(Object.entries(draft.designerRegistration).map(([id, rule]) =>
        [id, { ...rule, filenamePattern: rule?.filenamePattern?.trim() }]));
    }
    onSettings({ ...settings, ...patch }, managementPanels[panel]);
  };
  const form = (keys: (keyof ManagementSettings)[], children: React.ReactNode) =>
    <form className="archive-management-form" onSubmit={event => { event.preventDefault(); save(keys); }}>
      {children}
      <button type="submit" className="btn btn-primary">설정 저장</button>
    </form>;

  if (panel === "registration") {
    const { fields, filenamePattern } = registrationPolicy(draft, type, registrationDesigner);
    const personal = Object.hasOwn(draft.designerRegistration, registrationDesigner) ? draft.designerRegistration[registrationDesigner] : undefined;
    const setPersonal = (value: NonNullable<typeof personal>) =>
      change("designerRegistration", { ...draft.designerRegistration, [registrationDesigner]: value });
    return <section className="archive-management-panel">
      <h2>등록 기준</h2>
      {onAddType && <form className="archive-settings-form" onSubmit={event => {
        event.preventDefault();
        const added = onAddType(typeName);
        if (!added) {
          setFeedback("이미 있거나 사용할 수 없는 이름이에요. 30자 이내의 문자, 숫자, 공백, 괄호, 하이픈을 사용해 주세요.");
          return;
        }
        setType(added);
        setTypeName("");
        setFeedback("작업 유형을 추가했어요. 자산 등록과 검색에서 선택할 수 있어요.");
      }}>
        <label>새 작업 유형<input value={typeName} onChange={event => setTypeName(event.target.value)} maxLength={30} required/></label>
        <button type="submit" className="btn">유형 추가</button>
      </form>}
      {feedback && <p role="status">{feedback}</p>}
      {form(["registration", "designerRegistration", "filenamePattern"], <>
        <label>등록 기준 적용 대상<select value={registrationDesigner} onChange={event => setRegistrationDesigner(event.target.value)}>
          <option value="">공통 기준</option>
          {catalogOptions(catalog, "designers", "active").map(designer => <option key={designer.id} value={designer.id}>{designer.label}</option>)}
        </select></label>
        <label>작업 유형<select value={type} onChange={event => setType(event.target.value as AssetType)}>
          {catalogOptions(catalog, "types", "active", type).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        <fieldset><legend>필수 등록 항목</legend>
          {(Object.keys(registrationFields) as (keyof typeof registrationFields)[]).map(field => <label key={field}>
            <input type="checkbox" checked={fields.includes(field)} onChange={event => {
              const next = event.target.checked ? [...fields, field] : fields.filter(value => value !== field);
              if (registrationDesigner) setPersonal({ ...personal, requirements: { ...personal?.requirements, [type]: next } });
              else change("registration", { ...draft.registration, [type]: next });
            }}/>
            {registrationFields[field]}
          </label>)}
        </fieldset>
        {personal?.requirements[type] && <button type="button" className="btn" onClick={() => {
          const { [type]: discarded, ...requirements } = personal.requirements;
          setPersonal({ ...personal, requirements });
        }}>이 유형의 필수 항목을 공통 기준으로 복원</button>}
        <label>파일명 필수 포함 문구<input maxLength={80} value={filenamePattern}
          onChange={event => {
            const value = event.target.value;
            if (registrationDesigner) setPersonal({ ...personal, requirements: personal?.requirements ?? {}, filenamePattern: value });
            else change("filenamePattern", value);
          }} placeholder="예: _v (모든 유형에 적용)"/></label>
        {personal?.filenamePattern !== undefined && <button type="button" className="btn"
          onClick={() => setPersonal({ ...personal, filenamePattern: undefined })}>파일명 기준을 공통 기준으로 복원</button>}
      </>)}
    </section>;
  }

  if (panel === "licenses") {
    const rows = assets.flatMap(asset => {
      const status = licenseReview(asset, settings.reminderDays);
      return status ? [{ asset, status }] : [];
    });
    return <section className="archive-management-panel">
      <h2>라이선스·알림</h2>
      {form(["reminderDays", "reminderRecipient", "restrictExpired"], <>
        <label>만료 알림 기준 (일 전)<input required type="number" min="0" max="365" value={draft.reminderDays}
          onChange={event => change("reminderDays", Number(event.target.value))}/></label>
        <label>기본 수신자 이메일<input type="email" value={draft.reminderRecipient}
          onChange={event => change("reminderRecipient", event.target.value)}/></label>
        <label><input type="checkbox" checked={draft.restrictExpired}
          onChange={event => change("restrictExpired", event.target.checked)}/> 만료 자산의 2차 창작 제한</label>
      </>)}
      <p>알림 대상은 이 화면에서 확인할 수 있어요. 이메일 발송은 메일 서비스 연동 후 가능해요.</p>
      <div className="archive-admin-recent-heading"><h3>라이선스 검토함</h3>
        <label>상태 <select value={review} onChange={event => setReview(event.target.value as typeof review)}>
          <option value="">전체</option>{Object.entries(reviewLabels).map(([key, label]) =>
            <option key={key} value={key}>{label} {rows.filter(row => row.status === key).length}개</option>)}
        </select></label>
      </div>
      <ul className="archive-settings-list">
        {rows.filter(row => !review || review === row.status).map(({ asset, status }) => <li key={asset.id}>
          <strong>{asset.title} <small>{asset.id}</small></strong>
          <span>{reviewLabels[status]} · {asset.licenseExpiresOn || "기한 미기록"} · {asset.licenseOwner || settings.reminderRecipient || "담당 미지정"}</span>
          <button type="button" className="btn" onClick={() => setEditor(asset.id)}>정보 수정</button>
        </li>)}
      </ul>
      {!rows.some(row => !review || row.status === review) && <p>검토 대상이 없어요.</p>}
      {edit && <AdminAssetEdit key={edit.id} asset={edit} onClose={() => setEditor("")}
        onSave={updated => { onEditAsset(updated); setEditor(""); }}/>}
    </section>;
  }

  if (panel === "access") {
    const accounts = managedDemoAccounts(draft, catalog.designers);
    const selected = accounts.find(account => account.id === accountId);
    const access = accountAccess(draft, role, selected);
    const updateAccount = (value: DemoAccount) =>
      change("demoAccounts", [...draft.demoAccounts.filter(account => account.id !== value.id), value]);
    const update = (value: AccessPolicy) => {
      if (selected) updateAccount({ ...selected, overrides: value });
      else change("access", { ...draft.access, [role]: value });
    };
    return <section className="archive-management-panel archive-access-panel">
      <div className="archive-access-heading">
        <h2>계정·권한</h2>
        <p>등록된 디자이너의 권한과 접근 본부를 설정해요.</p>
      </div>
      <form className="archive-account-add" aria-label="계정 추가" onSubmit={event => {
        event.preventDefault();
        const name = accountName.trim();
        if (!name || accounts.some(account => account.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
          setFeedback("");
          setAccountError(name ? "이미 사용 중인 계정 이름이에요." : "계정 이름을 입력해 주세요.");
          return;
        }
        const id = crypto.randomUUID();
        change("demoAccounts", [...draft.demoAccounts, { id, name, role }]);
        setAccountId(id);
        setAccountName("");
        setAccountError("");
        setFeedback("계정을 추가했어요. 권한을 확인하고 설정을 저장해 주세요.");
      }}>
        <input aria-label="계정 이름" placeholder="계정 이름" value={accountName} maxLength={40} required
          aria-invalid={!!accountError} onChange={event => {
            setAccountName(event.target.value);
            setAccountError("");
            setFeedback("");
          }}/>
        <button type="submit" className="btn"><Plus size={15} aria-hidden="true"/>계정 추가</button>
        {accountError && <p role="alert">{accountError}</p>}
        {feedback && <p role="status">{feedback}</p>}
      </form>
      <form className="archive-management-form archive-access-form"
        onSubmit={event => { event.preventDefault(); save(["access", "demoAccounts"]); }}>
        <div className="archive-access-fields">
          <label className="archive-access-select">설정 대상<select value={accountId} onChange={event => setAccountId(event.target.value)}>
            <option value="">역할 기본값</option>
            <optgroup label="등록된 업로더·디자이너">
              {accounts.filter(account => isDesignerDemoAccount(account.id)).map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
            </optgroup>
            <optgroup label="기타 계정">
              {accounts.filter(account => !isDesignerDemoAccount(account.id)).map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
            </optgroup>
          </select></label>
          <label className="archive-access-select">{selected ? "계정 기본 역할" : "기본값을 설정할 역할"}<select value={selected?.role ?? role} onChange={event => {
            const next = event.target.value as typeof role;
            if (selected) updateAccount({ ...selected, role: next });
            else setRole(next);
          }}>
            <option value="designer">{roles.designer}</option><option value="user">{roles.user}</option>
          </select></label>
          <label className="archive-access-toggle">
            <input type="checkbox" checked={access.enabled} onChange={event => update({ ...access, enabled: event.target.checked })}/>
            <span>{selected ? "계정 활성화" : "역할 활성화"}</span>
          </label>
          {selected && <div className="archive-access-actions">
            <span>{selected.overrides ? "개별 권한 적용 중" : "역할 기본값 적용 중"}</span>
            {selected.overrides && <button type="button" className="btn" onClick={() => updateAccount({ ...selected, overrides: undefined })}>기본값으로 복원</button>}
          </div>}
        </div>
        <div className="archive-access-options">
          <fieldset><legend>허용 기능</legend>
            {(Object.keys(permissions) as (keyof typeof permissions)[]).map(key => <label key={key}>
              <input type="checkbox" checked={access.rights[key]} onChange={event =>
                update({ ...access, rights: { ...access.rights, [key]: event.target.checked } })}/>{permissions[key]}
            </label>)}
          </fieldset>
          <fieldset><legend>접근 허용 본부 (미선택 시 전체)</legend>
            {catalogOptions(catalog, "departments", "active", "").map(entry => <label key={entry.id}>
              <input type="checkbox" checked={access.departments.includes(entry.id)} onChange={event =>
                update({ ...access, departments: event.target.checked ? [...access.departments, entry.id] : access.departments.filter(value => value !== entry.id) })}/>{entry.label}
            </label>)}
          </fieldset>
        </div>
        <div className="archive-access-actions">
          <button type="submit" className="btn btn-primary">설정 저장</button>
          {selected && onPreviewAccount && <button type="button" className="btn"
            disabled={draft.access !== settings.access || draft.demoAccounts !== settings.demoAccounts}
            onClick={() => onPreviewAccount(selected.id)}>저장한 계정으로 미리 보기</button>}
          <button type="button" className="btn" onClick={onOpenAssets}>담당자 일괄 변경</button>
        </div>
      </form>
    </section>;
  }

  if (panel === "history") {
    const active = new Map(assets.map(asset => [asset.id, asset]));
    const latest = new Map<string, string>();
    for (const entry of audit) for (const change of entry.changes) {
      const asset = change.after ?? change.before;
      if (asset && !latest.has(asset.id)) latest.set(asset.id, entry.id);
    }
    const items = audit.filter(entry => !trashOnly || entry.changes.some(({ before, after }) =>
      before && !after && !active.has(before.id) && latest.get(before.id) === entry.id));
    return <section className="archive-management-panel">
      <h2>변경 이력·휴지통</h2>
      {form(["retentionDays"], <label>휴지통 복구 기간 (일)<input required type="number" min="1" max="365" value={draft.retentionDays}
        onChange={event => change("retentionDays", Number(event.target.value))}/></label>)}
      <label><input type="checkbox" checked={trashOnly} onChange={event => setTrashOnly(event.target.checked)}/> 휴지통만 보기</label>
      <ul className="archive-settings-list">{items.map(entry => <li key={entry.id}>
        <details><summary>{entry.label} · {entry.actor} · {new Date(entry.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</summary>
          {entry.settings && <div className="archive-management-diff"><pre>{entry.settings.before}</pre><pre>{entry.settings.after}</pre></div>}
          {entry.changes.map(item => <p key={item.after?.id ?? item.before?.id}>{item.after?.title ?? item.before?.title} · {describeChange(item)}</p>)}
        </details>
        {canRestoreEntry(entry, assets, audit, settings.retentionDays) && <button className="btn" onClick={() => {
          if (window.confirm("이 기록의 자산을 이전 상태로 복원할까요?")) onRestore(entry);
        }}>복원</button>}
      </li>)}</ul>
      {!items.length && <p>표시할 기록이 없어요.</p>}
    </section>;
  }

  const byDepartment = new Map<string, { bytes: number; recorded: number; missing: number }>();
  for (const asset of assets) {
    const group = byDepartment.get(asset.service) ?? { bytes: 0, recorded: 0, missing: 0 };
    const bytes = recordedBytes(asset.fileSize);
    group.bytes += bytes ?? 0;
    if (bytes === null) group.missing++;
    else group.recorded++;
    byDepartment.set(asset.service, group);
  }
  const departments = [...byDepartment].map(([id, total]) => ({
    id, label: catalogLabel(catalog, "departments", id) || "미분류", ...total,
  })).sort((a, b) => b.bytes - a.bytes || a.label.localeCompare(b.label, "ko"));
  const bytes = departments.reduce((sum, value) => sum + value.bytes, 0);
  const missing = departments.reduce((sum, value) => sum + value.missing, 0);
  const largest = departments[0]?.bytes || 1;
  const usage = settings.storageLimitGB ? bytes / (settings.storageLimitGB * 1024 ** 3) * 100 : null;
  const pathIssues = assets.filter(asset => !asset.filePath.trim() || (settings.expectedPath && !asset.filePath.startsWith(settings.expectedPath)));
  return <section className="archive-management-panel">
    <h2>저장소</h2>
    <p>등록 정보에 기록된 용량을 집계해요. NAS 실제 용량과 파일 존재 여부는 연결 후 확인할 수 있어요.</p>
    <div className="archive-storage-overview">
      <div className="archive-storage-total">
        <div><span>기록 용량 합계</span><strong>{capacityLabel(bytes)}</strong></div>
        <span>용량 미기록 {missing}개</span>
      </div>
      {usage !== null ? <>
        <div className="archive-storage-meter-label"><span>설정 용량 {settings.storageLimitGB.toLocaleString("ko-KR")} GB</span>
          <strong>기준 대비 {usage.toFixed(1)}%</strong></div>
        <div className="archive-storage-track" aria-hidden="true">
          <div className={usage >= settings.storageWarningPercent ? "archive-storage-fill is-warning" : "archive-storage-fill"}
            style={{ width: `${Math.min(100, usage)}%` }}/>
          <span className="archive-storage-threshold" style={{ left: `${settings.storageWarningPercent}%` }}/>
        </div>
        <p>경고 기준 {settings.storageWarningPercent}%{usage >= settings.storageWarningPercent && " · 기준에 도달했어요."}</p>
      </> : <p>용량 기준을 설정하면 기준 대비 사용량이 표시돼요.</p>}
    </div>
    <figure className="archive-storage-chart">
      <figcaption>본부별 기록 용량</figcaption>
      {departments.length ? <ul aria-label="본부별 기록 용량 비교">
        {departments.map(({ id, label, recorded, bytes, missing }) => <li key={id}>
          <strong>{label}</strong>
          <div className="archive-storage-track" aria-hidden="true">
            <div className="archive-storage-fill" style={{ width: `${bytes / largest * 100}%` }}/>
          </div>
          <span>{recorded ? capacityLabel(bytes) : `미기록 ${missing}개`}{recorded > 0 && missing > 0 && <small> · 미기록 {missing}개</small>}</span>
        </li>)}
      </ul> : <p>등록된 자산이 없어요.</p>}
    </figure>
    {form(["storageLimitGB", "storageWarningPercent", "expectedPath"], <>
      <label>용량 기준 (GB, 0은 미설정)<input required type="number" min="0" max="10000000" value={draft.storageLimitGB}
        onChange={event => change("storageLimitGB", Number(event.target.value))}/></label>
      <label>사용량 경고 기준 (%)<input required type="number" min="1" max="100" value={draft.storageWarningPercent}
        onChange={event => change("storageWarningPercent", Number(event.target.value))}/></label>
      <label>저장 경로 시작값<input maxLength={500} value={draft.expectedPath} onChange={event => change("expectedPath", event.target.value)} placeholder="/2026/"/></label>
    </>)}
    <h3>저장 경로 확인 필요 {pathIssues.length}개</h3>
    <ul className="archive-settings-list">{pathIssues.map(asset => <li key={asset.id}><strong>{asset.title} · {asset.id}</strong>
      <span>{asset.filePath || "경로 미기록"}</span><button className="btn" onClick={() => setEditor(asset.id)}>정보 수정</button>
    </li>)}</ul>
    {edit && <AdminAssetEdit key={edit.id} asset={edit} onClose={() => setEditor("")}
      onSave={updated => { onEditAsset(updated); setEditor(""); }}/>}
  </section>;
}
