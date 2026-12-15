import React, { useMemo } from "react";
import { ArrowUpRight, FileCheck2, Files, FolderOpen, Settings2, Tags } from "lucide-react";
import { WeeklyAssetChart } from "../components/WeeklyAssetChart";
import { PageTitle } from "../components/Chrome";
import { licenseReview } from "../lib/archiveManagement";
import { groupProjects } from "../lib/projects";
import type { DesignAsset } from "../types";

type Props = {
  assets: DesignAsset[];
  reminderDays?: number;
  onReview?: () => void;
  onBack: () => void;
  onNavigate: (view: "admin-assets" | "admin-settings" | "license" | "naming" | "browse") => void;
  onSelectAsset: (id: string) => void;
};

const licenseLabel: Record<DesignAsset["licenseStatus"], string> = {
  verified: "확인 완료", needs_review: "검토 필요", restricted: "사용 제한", expired: "만료",
};

export function AdminView({ assets, onBack, onNavigate, onSelectAsset, reminderDays = 30, onReview }: Props) {
  const { projects, needsReview, recent } = useMemo(() => ({
    projects: groupProjects(assets).length,
    needsReview: assets.filter(asset => licenseReview(asset, reminderDays)).length,
    recent: [...assets].sort((a, b) => b.uploadDate.localeCompare(a.uploadDate)).slice(0, 10),
  }), [assets, reminderDays]);

  return <main className="page-shell archive-admin">
    <PageTitle title="관리자 페이지" subtitle="샘플 자산의 등록 현황을 확인하고 관리 화면으로 이동하세요." onBack={onBack}/>
    <dl className="archive-admin-summary" aria-label="아카이브 현황">
      <div><FolderOpen size={18} aria-hidden="true"/><dt><button className="metric-link" onClick={()=>onNavigate("browse")}>프로젝트 ↗</button></dt><dd>{projects}건</dd></div>
      <div><Files size={18} aria-hidden="true"/><dt><button className="metric-link" onClick={()=>onNavigate("admin-assets")}>등록 자산 ↗</button></dt><dd>{assets.length}건<WeeklyAssetChart assets={assets}/></dd></div>
      <div><FileCheck2 size={18} aria-hidden="true"/><dt><button className="metric-link" onClick={onReview ?? (()=>onNavigate("admin-settings"))}>자산 라이선스 확인 필요 ↗</button></dt><dd>{needsReview}건</dd></div>
    </dl>
    <section className="archive-admin-links" aria-label="관리 도구">
      <button type="button" onClick={() => onNavigate("admin-settings")}><Settings2 size={18} aria-hidden="true"/> 관리 설정 <ArrowUpRight size={16} aria-hidden="true"/></button>
      <button type="button" onClick={() => onNavigate("admin-assets")}><Files size={18} aria-hidden="true"/> 자산 관리 <ArrowUpRight size={16} aria-hidden="true"/></button>
      <button type="button" onClick={()=>onNavigate("license")}><FileCheck2 size={18} aria-hidden="true"/> 라이선스 검토함 <ArrowUpRight size={16} aria-hidden="true"/></button>
      <button type="button" onClick={() => onNavigate("naming")}><Tags size={18} aria-hidden="true"/> 네이밍 규칙 <ArrowUpRight size={16} aria-hidden="true"/></button>
    </section>
    <section className="archive-admin-recent" aria-labelledby="archive-admin-recent-title">
      <div className="archive-admin-recent-heading">
        <h2 id="archive-admin-recent-title">최근 등록 자산</h2>
        <button type="button" className="btn" onClick={() => onNavigate("admin-assets")}>전체 자산 보기</button>
      </div>
      {recent.length ? <ul>{recent.map(asset => (
        <li key={asset.id}>
          <button type="button" onClick={() => onSelectAsset(asset.id)}>
            <span className="archive-admin-asset"><strong>{asset.title}</strong><span>{asset.designer} · {asset.uploadDate}</span></span>
            <span className="archive-admin-status">{licenseReview(asset, reminderDays) === "expired" ? "만료" : licenseLabel[asset.licenseStatus]}</span>
            <ArrowUpRight size={16} aria-hidden="true"/>
          </button>
        </li>
      ))}</ul> : <p>아직 등록된 자산이 없어요.</p>}
    </section>
  </main>;
}
