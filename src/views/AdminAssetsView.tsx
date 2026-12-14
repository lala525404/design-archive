import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { PageTitle } from "../components/Chrome";
import { DesignThumbnail } from "../components/DesignThumbnail";
import { licenseReview } from "../lib/archiveManagement";
import { assetSourceUrl } from "../lib/assetLinks";
import { catalogLabel, catalogOptions, useArchiveCatalog } from "../lib/archiveCatalog";
import { AdminBulkEdit } from "../components/AdminBulkEdit";
import { AdminAssetEdit } from "../components/AdminAssetEdit";
import type { DesignAsset } from "../types";

type Props = {
  assets: DesignAsset[]; onBack: () => void; onSelectAsset: (id: string) => void;
  onBulkEdit?: (assets: DesignAsset[]) => void; onTrash?: (ids: string[]) => void;
  onEditAsset?: (asset: DesignAsset) => void; onSettings?: () => void;
};
const statuses: Record<DesignAsset["licenseStatus"], string> = {
  verified: "확인 완료", needs_review: "검토 필요", restricted: "사용 제한", expired: "만료",
};
const exampleSizes: Partial<Record<DesignAsset["type"], string>> = {
  상세페이지: "12.8 MB", 풀페이지: "8.4 MB", 배너: "2.6 MB", 팝업: "1.9 MB",
  카드뉴스: "5.2 MB", 포스터: "14.6 MB", 편집: "21.4 MB", 썸네일: "0.9 MB", PPT: "16.2 MB",
};
const sheetColumns = [
  { label: "썸네일", min: 64 }, { label: "고유번호", min: 78 },
  { label: "본부 · 프로젝트 · 파일명", min: 120 }, { label: "등록일", min: 88 },
  { label: "사용한 툴", min: 72 }, { label: "라이선스 확인", min: 84 },
  { label: "용량", min: 59 }, { label: "저장위치", min: 96 }, { label: "사용 URL", min: 94 },
];
const maxColumnWidth = 1200;

const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase();
const registrationYear = (asset: DesignAsset) => /^\d{4}(?=\D|$)/.exec(asset.uploadDate)?.[0] || (asset.year ? String(asset.year) : "미분류");
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));

export function AdminAssetsView({ assets, onBack, onSelectAsset, onEditAsset, onSettings, onBulkEdit, onTrash }: Props) {
  const catalog = useArchiveCatalog();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const editing = editingId ? assets.find(asset => asset.id === editingId) : undefined;
  const isAvailable = (group: "departments" | "designers" | "types" | "tools", id: string) => {
    const entry = catalog[group].find(item => item.id === id);
    return !entry || (entry.active && entry.filter);
  };
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [year, setYear] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [onlySelected, setOnlySelected] = useState(false);
  const [type, setType] = useState("");
  const [tool, setTool] = useState("");
  const [designer, setDesigner] = useState("");
  const [license, setLicense] = useState("");
  const [order, setOrder] = useState("newest");
  const [widths, setWidths] = useState<number[] | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollId = useId();
  const [horizontal, setHorizontal] = useState({ left: false, right: false });
  const moveTable = (direction: number) => {
    const region = scrollRef.current;
    if (!region) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    region.scrollBy({ left: direction * region.clientWidth * 0.7, behavior: reduceMotion ? "instant" : "smooth" });
  };
  useEffect(() => {
    const table = tableRef.current;
    const header = table?.tHead;
    const region = scrollRef.current;
    if (!table || !header || !region) return;
    let frame: number | null = null;
    const positionHeader = () => {
      frame = null;
      const { top, height } = table.getBoundingClientRect();
      // Keep the header aligned with the table during horizontal scrolling.
      const offset = Math.max(0, Math.min(-top, height - header.offsetHeight));
      header.style.setProperty("--sheet-header-offset", `${offset}px`);
      const left = region.scrollLeft > 1;
      const right = region.clientWidth > 0 && region.scrollLeft + region.clientWidth < region.scrollWidth - 1;
      setHorizontal(previous => previous.left === left && previous.right === right ? previous : { left, right });
    };
    const schedule = () => {
      if (frame === null) frame = window.requestAnimationFrame(positionHeader);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(table);
    observer.observe(header);
    observer.observe(region);
    region.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    schedule();
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      observer.disconnect();
      region.removeEventListener("scroll", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  const resize = useRef<{ index: number; x: number; widths: number[] } | null>(null);
  const getWidths = () => {
    if (widths) return widths;
    const cells = tableRef.current?.tHead?.rows[0]?.cells;
    return cells?.length === sheetColumns.length + 1
      ? Array.from(cells, cell => Math.round(cell.getBoundingClientRect().width))
      : null;
  };
  const changeWidth = (initial: number[], index: number, delta: number) => {
    const next = [...initial];
    next[index] = Math.min(maxColumnWidth, Math.max(sheetColumns[index - 1].min, initial[index] + delta));
    setWidths(next);
  };
  const { records, departments, years, types, tools, designers } = useMemo(() => ({
    departments: unique([...catalogOptions(catalog, "departments", "filter").map(entry => entry.id), ...assets.map(asset => asset.service)]).filter(id => isAvailable("departments", id)),
    years: unique(assets.map(registrationYear)).sort((a, b) => (Number(b) || 0) - (Number(a) || 0)),
    types: unique(assets.map(asset => asset.type)).filter(id => isAvailable("types", id)),
    designers: unique([...catalogOptions(catalog, "designers", "filter").map(entry => entry.id), ...assets.map(asset => asset.designer)]).filter(id => isAvailable("designers", id)),
    tools: unique([...catalogOptions(catalog, "tools", "filter").map(entry => entry.id), ...assets.flatMap(asset => asset.tools)]).filter(id => isAvailable("tools", id)),
    records: assets.map(asset => {
      const department = catalogLabel(catalog, "departments", asset.service).trim() || "미분류";
      const displayedTools = asset.tools.map(tool => catalogLabel(catalog, "tools", tool));
      const year = registrationYear(asset);
      const recordedSize = asset.fileSize?.trim();
      const size = recordedSize || exampleSizes[asset.type];
      const exampleSize = !recordedSize && !!size;
      const links = [...new Set((asset.sourceUrls ?? []).map(assetSourceUrl).filter((url): url is string => !!url))];
      const status = licenseReview(asset, 0) === "expired" ? "expired" : asset.licenseStatus;
      const text = normalize([
        asset.id, asset.requestNo, department, asset.service, asset.project, asset.title, asset.fileName, asset.designer, catalogLabel(catalog, "designers", asset.designer),
        asset.uploadDate, year, asset.type, ...asset.tools, ...displayedTools, statuses[status], asset.licenseOwner, asset.licenseExpiresOn, asset.filePath,
        size, ...links,
      ].filter(Boolean).join(" "));
      return { asset, department, year, links, text, size, exampleSize, displayedTools, status };
    }),
  }), [assets, catalog]);
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const rows = records.filter(({ asset, year: assetYear, text, status }) =>
    terms.every(term => text.includes(term)) && (!onlySelected || selected.has(asset.id)) &&
    (!department || !departments.includes(department) || department === asset.service) && (!year || year === assetYear) &&
    (!designer || !designers.includes(designer) || designer === asset.designer) &&
    (!type || !types.includes(type) || asset.type === type) && (!tool || !tools.includes(tool) || asset.tools.includes(tool)) &&
    (!license || (license === "check" ? status !== "verified" : status === license)))
    .sort((a, b) => order === "project"
      ? a.asset.project.localeCompare(b.asset.project, "ko") || a.asset.fileName.localeCompare(b.asset.fileName, "ko")
      : (order === "newest" ? -1 : 1) * a.asset.uploadDate.localeCompare(b.asset.uploadDate) ||
        a.asset.id.localeCompare(b.asset.id, "ko", { numeric: true }));

  const selectedAssets = assets.filter(asset => selected.has(asset.id));
  const selectedCount = selectedAssets.length;
  const visibleSelectedCount = rows.filter(({ asset }) => selected.has(asset.id)).length;
  const allVisibleSelected = rows.length > 0 && visibleSelectedCount === rows.length;
  const changeSelection = (ids: string[], checked: boolean) => setSelected(current => {
    const next = new Set(current);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    return next;
  });

  return <main className="page-shell archive-admin archive-admin-sheet-page">
    <PageTitle title="전체 자산" subtitle="등록된 자산을 검색하고 필요한 항목만 찾아보세요." onBack={onBack}/>
    <div className="archive-sheet-filters" role="search" aria-label="전체 자산 검색 및 필터">
      <label className="archive-sheet-search"><span>자산 검색</span><div>
        <Search size={17} aria-hidden="true"/>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="본부, 프로젝트, 파일명, 고유번호, 저장위치, URL 검색"/>
      </div></label>
      <label>본부<select value={departments.includes(department) ? department : ""} onChange={event => setDepartment(event.target.value)}>
        <option value="">모든 본부</option>{departments.map(value => <option key={value} value={value}>{catalogLabel(catalog, "departments", value)}</option>)}
      </select></label>
      <label>등록연도<select value={year} onChange={event => setYear(event.target.value)}>
        <option value="">모든 연도</option>{years.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>유형<select value={types.includes(type) ? type : ""} onChange={event => setType(event.target.value)}>
        <option value="">모든 유형</option>{types.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>사용한 툴<select value={tools.includes(tool) ? tool : ""} onChange={event => setTool(event.target.value)}>
        <option value="">모든 툴</option>{tools.map(value => <option key={value} value={value}>{catalogLabel(catalog, "tools", value)}</option>)}
      </select></label>
      <label>디자이너<select value={designers.includes(designer) ? designer : ""} onChange={event => setDesigner(event.target.value)}>
        <option value="">모든 디자이너</option>{designers.map(value => <option key={value} value={value}>{catalogLabel(catalog, "designers", value)}</option>)}
      </select></label>
      <label>라이선스<select value={license} onChange={event => setLicense(event.target.value)}>
        <option value="">모든 상태</option><option value="check">확인 필요 전체</option>
        {Object.entries(statuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      <label>정렬<select value={order} onChange={event => setOrder(event.target.value)}>
        <option value="newest">최근 등록순</option><option value="oldest">오래된 등록순</option><option value="project">프로젝트명순</option>
      </select></label>
      <button type="button" className="btn" onClick={() => { setQuery(""); setDepartment(""); setYear(""); setType(""); setTool(""); setDesigner(""); setLicense(""); setOrder("newest"); }}>초기화</button>
    </div>
    <div className="archive-sheet-selection">
      <p className="archive-sheet-count" role="status">{assets.length}개 중 {rows.length}개 표시 · {selectedCount}개 선택</p>
      <label><input type="checkbox" checked={onlySelected} disabled={!onlySelected && selectedCount === 0}
        onChange={event => setOnlySelected(event.target.checked)}/> 선택한 자산만 보기</label>
      {selectedCount > 0 && <button className="btn" type="button" onClick={() => { setSelected(new Set()); setOnlySelected(false); }}>선택 해제</button>}
      {selectedCount > 0 && onBulkEdit && <button className="btn" type="button" onClick={() => setBulkOpen(true)}>일괄 수정</button>}
      {selectedCount > 0 && onTrash && <button className="btn" type="button" onClick={() => {
        const hidden = selectedCount - visibleSelectedCount;
        if (!window.confirm(`선택한 ${selectedCount}개${hidden ? `(필터에서 숨겨진 ${hidden}개 포함)` : ""}를 휴지통으로 이동할까요?`)) return;
        onTrash(selectedAssets.map(asset => asset.id));
        setSelected(new Set());
        setOnlySelected(false);
      }}>휴지통으로 이동</button>}
      {onSettings && <button className="btn" type="button" onClick={onSettings}>필터 목록 관리</button>}
      {widths && <button className="btn archive-sheet-desktop" type="button" onClick={() => setWidths(null)}>열 너비 초기화</button>}
    </div>
    {(horizontal.left || horizontal.right) && <div className="archive-sheet-pan archive-sheet-desktop" role="group" aria-label="표 좌우 이동">
      <button type="button" className="btn" aria-controls={scrollId} aria-label="표 왼쪽으로 이동" disabled={!horizontal.left}
        onClick={() => moveTable(-1)}><ChevronLeft size={16} aria-hidden="true"/></button>
      <button type="button" className="btn" aria-controls={scrollId} aria-label="표 오른쪽으로 이동" disabled={!horizontal.right}
        onClick={() => moveTable(1)}><ChevronRight size={16} aria-hidden="true"/></button>
    </div>}
    <div id={scrollId} ref={scrollRef} className={`archive-sheet-scroll archive-sheet-desktop${widths ? " is-resized" : ""}`}
      tabIndex={0} role="region" aria-label="전체 자산 표, 좌우 방향키로 이동"
      onKeyDown={event => {
        if (event.target !== event.currentTarget || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        moveTable(event.key === "ArrowLeft" ? -1 : 1);
      }}>
      <table ref={tableRef} className="archive-sheet" aria-label="전체 자산 목록"
        style={widths ? { tableLayout: "fixed", width: widths.reduce((sum, width) => sum + width, 0), minWidth: 0 } : undefined}>
        {widths && <colgroup>{widths.map((width, index) => <col key={index} style={{ width }}/>)}</colgroup>}
        <thead><tr>
          <th className="archive-sheet-checkbox" scope="col"><input type="checkbox" aria-label="현재 목록 자산 모두 선택"
            checked={allVisibleSelected} disabled={rows.length === 0}
            ref={input => { if (input) input.indeterminate = visibleSelectedCount > 0 && !allVisibleSelected; }}
            onChange={event => changeSelection(rows.map(({ asset }) => asset.id), event.target.checked)}/></th>
          {sheetColumns.map(({ label, min }, position) => {
            const index = position + 1;
            const resizable = position < sheetColumns.length - 1;
            return <th key={label} scope="col" className={resizable ? "archive-sheet-resizable" : undefined}>
              <span>{label}</span>
              {resizable && <div role="separator" tabIndex={0} aria-orientation="vertical"
                aria-label={`${label} 열 너비 조절`} aria-valuemin={min} aria-valuemax={maxColumnWidth} aria-valuenow={widths?.[index]}
                className="archive-sheet-resize-handle" title="경계를 드래그해 열 너비 조절"
                onPointerDown={event => {
                  if (event.button !== 0) return;
                  const initial = getWidths();
                  if (!initial) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  resize.current = { index, x: event.clientX, widths: initial };
                }}
                onPointerMove={event => {
                  const drag = resize.current;
                  if (drag?.index === index) changeWidth(drag.widths, index, event.clientX - drag.x);
                }}
                onLostPointerCapture={() => { resize.current = null; }}
                onKeyDown={event => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const initial = getWidths();
                  if (initial) changeWidth(initial, index, event.key === "ArrowRight" ? 10 : -10);
                }}/>}
            </th>;
          })}
        </tr></thead>
        <tbody>{rows.length ? rows.map(({ asset, department: assetDepartment, links, size, exampleSize, displayedTools, status }) => (
          <tr key={asset.id}>
            <td className="archive-sheet-checkbox"><input type="checkbox" aria-label={asset.title + " 선택"}
              checked={selected.has(asset.id)} onChange={event => changeSelection([asset.id], event.target.checked)}/></td>
            <td><button type="button" className="archive-sheet-thumb" aria-label={asset.title + " 상세 보기"} onClick={() => onSelectAsset(asset.id)}>
              <DesignThumbnail asset={asset}/>
            </button></td>
            <td><code>{asset.id || "—"}</code>{asset.requestNo && <small>요청 {asset.requestNo}</small>}</td>
            <td className="archive-sheet-project"><span className="archive-sheet-department">{assetDepartment}</span>
              <button type="button" className="archive-sheet-name" onClick={() => onSelectAsset(asset.id)}>{asset.project || asset.title || asset.fileName || "제목 없음"}</button>
              <small>{asset.fileName || asset.title || "—"}</small>
              {onEditAsset && <button className="archive-sheet-edit" type="button" aria-label={asset.title + " 정보 수정"} onClick={() => setEditingId(asset.id)}>정보 수정</button>}</td>
            <td className="archive-sheet-nowrap">{asset.uploadDate || "—"}</td>
            <td>{displayedTools.join(", ") || "—"}</td>
            <td><span className={status === "verified" ? "archive-sheet-ok" : "archive-sheet-check"}>{statuses[status] ?? "확인 필요"}</span>{asset.licenseExpiresOn && <small>{asset.licenseExpiresOn}까지</small>}</td>
            <td className="archive-sheet-nowrap">{size || "—"}{exampleSize && <small>예시</small>}</td>
            <td className="archive-sheet-path">{asset.filePath || "—"}</td>
            <td className="archive-sheet-path">{links.length ? links.map(url => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}<ArrowUpRight size={12} aria-hidden="true"/></a>
            )) : "—"}</td>
          </tr>
        )) : <tr><td className="archive-sheet-empty" colSpan={10}>{assets.length ? "검색 조건에 맞는 자산이 없어요." : "아직 등록된 자산이 없어요."}</td></tr>}</tbody>
      </table>
    </div>
    <section className="archive-sheet-mobile" aria-label="전체 자산 카드 목록">
      {rows.length > 0 && <label className="archive-card-select-all">
        <input type="checkbox" checked={allVisibleSelected}
          ref={input => { if (input) input.indeterminate = visibleSelectedCount > 0 && !allVisibleSelected; }}
          onChange={event => changeSelection(rows.map(({ asset }) => asset.id), event.target.checked)}/>
        현재 목록 자산 모두 선택
      </label>}
      {rows.length ? <ul className="archive-asset-cards">{rows.map(({ asset, department, links, size, exampleSize, displayedTools, status }) => (
        <li key={asset.id} className="archive-asset-card">
          <div className="archive-asset-card-heading">
            <input type="checkbox" aria-label={asset.title + " 선택"} checked={selected.has(asset.id)}
              onChange={event => changeSelection([asset.id], event.target.checked)}/>
            <button type="button" className="archive-sheet-thumb" aria-label={asset.title + " 상세 보기"}
              onClick={() => onSelectAsset(asset.id)}><DesignThumbnail asset={asset}/></button>
            <div className="archive-asset-card-title">
              <span>{department} · {asset.id}</span>
              <button type="button" className="archive-sheet-name" onClick={() => onSelectAsset(asset.id)}>
                {asset.project || asset.title || asset.fileName || "제목 없음"}
              </button>
              <small>{asset.fileName || asset.title || "—"}</small>
            </div>
          </div>
          <div className="archive-asset-card-meta">
            <span className={status === "verified" ? "archive-sheet-ok" : "archive-sheet-check"}>{statuses[status]}</span>
            {asset.uploadDate && <time>{asset.uploadDate}</time>}
            {onEditAsset && <button type="button" className="archive-sheet-edit" aria-label={asset.title + " 정보 수정"}
              onClick={() => setEditingId(asset.id)}>정보 수정</button>}
          </div>
          <details>
            <summary>자산 정보 더 보기</summary>
            <dl>
              {asset.requestNo && <div><dt>요청번호</dt><dd>{asset.requestNo}</dd></div>}
              <div><dt>사용한 툴</dt><dd>{displayedTools.join(", ") || "—"}</dd></div>
              {asset.licenseExpiresOn && <div><dt>라이선스 만료일</dt><dd>{asset.licenseExpiresOn}</dd></div>}
              <div><dt>용량</dt><dd>{size || "—"}{exampleSize && " (예시)"}</dd></div>
              <div><dt>저장위치</dt><dd>{asset.filePath || "—"}</dd></div>
              {links.length > 0 && <div className="archive-sheet-path"><dt>사용 URL</dt>
                <dd>{links.map(url => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}</dd></div>}
            </dl>
          </details>
        </li>
      ))}</ul> : <p className="archive-sheet-empty">{assets.length ? "검색 조건에 맞는 자산이 없어요." : "아직 등록된 자산이 없어요."}</p>}
    </section>
    {bulkOpen && onBulkEdit && <AdminBulkEdit assets={selectedAssets} visibleCount={visibleSelectedCount}
      onClose={() => setBulkOpen(false)} onApply={updates => { onBulkEdit(updates); setBulkOpen(false); }}/>}
    {editing && onEditAsset && <AdminAssetEdit key={editing.id} asset={editing} onClose={() => setEditingId("")}
      onSave={updated => { onEditAsset(updated); setEditingId(""); }}/>}
  </main>;
}
