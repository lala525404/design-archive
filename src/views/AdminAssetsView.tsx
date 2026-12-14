import React, { useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { PageTitle } from "../components/Chrome";
import { DesignThumbnail } from "../components/DesignThumbnail";
import { assetSourceUrl } from "../lib/assetLinks";
import { serviceName } from "../lib/taxonomy";
import type { DesignAsset } from "../types";

type Props = { assets: DesignAsset[]; onBack: () => void; onSelectAsset: (id: string) => void };
const statuses: Record<DesignAsset["licenseStatus"], string> = {
  verified: "확인 완료", needs_review: "검토 필요", restricted: "사용 제한", expired: "만료",
};
const exampleSizes: Record<DesignAsset["type"], string> = {
  상세페이지: "12.8 MB", 풀페이지: "8.4 MB", 배너: "2.6 MB", 팝업: "1.9 MB",
  카드뉴스: "5.2 MB", 포스터: "14.6 MB", 편집: "21.4 MB", 썸네일: "0.9 MB", PPT: "16.2 MB",
};
const normalize = (value: string) => value.normalize("NFKC").toLocaleLowerCase();
const departmentName = (asset: DesignAsset) => serviceName(asset.service).trim() || "미분류";
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));

export function AdminAssetsView({ assets, onBack, onSelectAsset }: Props) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [type, setType] = useState("");
  const [tool, setTool] = useState("");
  const [license, setLicense] = useState("");
  const [order, setOrder] = useState("newest");
  const { records, departments, types, tools } = useMemo(() => ({
    departments: unique(assets.map(departmentName)),
    types: unique(assets.map(asset => asset.type)),
    tools: unique(assets.flatMap(asset => asset.tools)),
    records: assets.map(asset => {
      const department = departmentName(asset);
      const recordedSize = asset.fileSize?.trim();
      const size = recordedSize || exampleSizes[asset.type];
      const exampleSize = !recordedSize && !!size;
      const links = [...new Set((asset.sourceUrls ?? []).map(assetSourceUrl).filter((url): url is string => !!url))];
      const text = normalize([
        asset.id, asset.requestNo, department, asset.service, asset.project, asset.title, asset.fileName, asset.designer,
        asset.uploadDate, asset.type, ...asset.tools, statuses[asset.licenseStatus], asset.filePath,
        size, ...links,
      ].filter(Boolean).join(" "));
      return { asset, department, links, text, size, exampleSize };
    }),
  }), [assets]);
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const rows = records.filter(({ asset, department: assetDepartment, text }) => terms.every(term => text.includes(term)) &&
    (!department || department === assetDepartment) &&
    (!type || asset.type === type) && (!tool || asset.tools.includes(tool)) &&
    (!license || (license === "check" ? asset.licenseStatus !== "verified" : asset.licenseStatus === license)))
    .sort((a, b) => order === "project"
      ? a.asset.project.localeCompare(b.asset.project, "ko") || a.asset.fileName.localeCompare(b.asset.fileName, "ko")
      : (order === "newest" ? -1 : 1) * a.asset.uploadDate.localeCompare(b.asset.uploadDate) ||
        a.asset.id.localeCompare(b.asset.id, "ko", { numeric: true }));

  return <main className="page-shell archive-admin archive-admin-sheet-page">
    <PageTitle title="전체 자산" subtitle="등록된 자산을 한 줄씩 확인하고 필요한 항목만 찾아보세요." onBack={onBack}/>
    <div className="archive-sheet-filters" role="search" aria-label="전체 자산 검색 및 필터">
      <label className="archive-sheet-search"><span>자산 검색</span><div>
        <Search size={17} aria-hidden="true"/>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="본부, 프로젝트, 파일명, 고유번호, 저장위치, URL 검색"/>
      </div></label>
      <label>본부<select value={department} onChange={event => setDepartment(event.target.value)}>
        <option value="">모든 본부</option>{departments.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>유형<select value={type} onChange={event => setType(event.target.value)}>
        <option value="">모든 유형</option>{types.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>사용한 툴<select value={tool} onChange={event => setTool(event.target.value)}>
        <option value="">모든 툴</option>{tools.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>라이선스<select value={license} onChange={event => setLicense(event.target.value)}>
        <option value="">모든 상태</option><option value="check">확인 필요 전체</option>
        {Object.entries(statuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      <label>정렬<select value={order} onChange={event => setOrder(event.target.value)}>
        <option value="newest">최근 등록순</option><option value="oldest">오래된 등록순</option><option value="project">프로젝트명순</option>
      </select></label>
      <button type="button" className="btn" onClick={() => { setQuery(""); setDepartment(""); setType(""); setTool(""); setLicense(""); setOrder("newest"); }}>초기화</button>
    </div>
    <p className="archive-sheet-count" role="status">{assets.length}개 중 {rows.length}개 표시</p>
    <div className="archive-sheet-scroll" tabIndex={0} role="region" aria-label="전체 자산 표, 가로로 스크롤할 수 있습니다">
      <table className="archive-sheet" aria-label="전체 자산 목록">
        <thead><tr>
          {["썸네일", "고유번호", "본부 · 프로젝트 · 파일명", "등록일", "사용한 툴", "라이선스 확인", "용량", "저장위치", "사용 URL"].map(label => <th key={label} scope="col">{label}</th>)}
        </tr></thead>
        <tbody>{rows.length ? rows.map(({ asset, department: assetDepartment, links, size, exampleSize }) => (
          <tr key={asset.id}>
            <td><button type="button" className="archive-sheet-thumb" aria-label={asset.title + " 상세 보기"} onClick={() => onSelectAsset(asset.id)}>
              <DesignThumbnail asset={asset}/>
            </button></td>
            <td><code>{asset.id || "—"}</code>{asset.requestNo && <small>요청 {asset.requestNo}</small>}</td>
            <td><span className="archive-sheet-department">{assetDepartment}</span>
              <button type="button" className="archive-sheet-name" onClick={() => onSelectAsset(asset.id)}>{asset.project || asset.title || asset.fileName || "제목 없음"}</button>
              <small>{asset.fileName || asset.title || "—"}</small></td>
            <td className="archive-sheet-nowrap">{asset.uploadDate || "—"}</td>
            <td>{asset.tools.join(", ") || "—"}</td>
            <td><span className={asset.licenseStatus === "verified" ? "archive-sheet-ok" : "archive-sheet-check"}>{statuses[asset.licenseStatus] ?? "확인 필요"}</span></td>
            <td className="archive-sheet-nowrap">{size || "—"}{exampleSize && <small>예시</small>}</td>
            <td className="archive-sheet-path">{asset.filePath || "—"}</td>
            <td className="archive-sheet-path">{links.length ? links.map(url => (
              <a key={url} href={url} target="_blank" rel="noopener noreferrer">{url}<ArrowUpRight size={12} aria-hidden="true"/></a>
            )) : "—"}</td>
          </tr>
        )) : <tr><td className="archive-sheet-empty" colSpan={9}>{assets.length ? "검색 조건에 맞는 자산이 없어요." : "아직 등록된 자산이 없어요."}</td></tr>}</tbody>
      </table>
    </div>
  </main>;
}
