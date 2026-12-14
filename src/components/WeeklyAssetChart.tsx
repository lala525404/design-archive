import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DesignAsset } from "../types";

const day = 86400000;
const week = 7 * day;
const weeksVisible = 6;

function dateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp : undefined;
}

function monday(timestamp: number) {
  return timestamp - ((new Date(timestamp).getUTCDay() + 6) % 7) * day;
}

export function countRegistrationWeeks(assets: DesignAsset[]) {
  const counts = new Map<number, number>();
  for (const asset of assets) {
    const dates = [asset.uploadDate, ...(asset.versions ?? []).map(version => version.uploadDate)]
      .map(dateOnly).filter((date): date is number => date !== undefined);
    if (!dates.length) continue;
    const start = monday(Math.min(...dates));
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  return counts;
}

const shortDate = (timestamp: number) => new Date(timestamp).toISOString().slice(5, 10).replace("-", ".");
const fullDate = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10).replaceAll("-", ".");

export function WeeklyAssetChart({ assets }: { assets: DesignAsset[] }) {
  const [page, setPage] = useState(0);
  const counts = countRegistrationWeeks(assets);
  if (!counts.size) return <p className="archive-week-caption">최초 등록일이 있는 자산을 집계하면 그래프가 표시돼요.</p>;
  const first = Math.min(...counts.keys());
  const last = Math.max(...counts.keys());
  const lastPage = Math.floor((last - first) / (week * weeksVisible));
  const activePage = Math.min(page, lastPage);
  const end = last - activePage * week * weeksVisible;
  const start = end - (weeksVisible - 1) * week;
  const weeks = Array.from({ length: weeksVisible }, (_, index) => {
    const startDate = start + index * week;
    return { startDate, count: counts.get(startDate) ?? 0 };
  });
  const max = Math.max(...counts.values());
  return <figure className="archive-week-chart">
    <figcaption className="archive-week-heading">
      <div><strong>주간 신규 등록</strong><span>{fullDate(start)} ~ {fullDate(end + 6 * day)}</span></div>
      <div className="archive-week-pagination">
        <button type="button" aria-label="이전 6주" disabled={activePage >= lastPage}
          onClick={() => setPage(activePage + 1)}><ChevronLeft size={16}/></button>
        <button type="button" aria-label="다음 6주" disabled={activePage === 0}
          onClick={() => setPage(activePage - 1)}><ChevronRight size={16}/></button>
      </div>
    </figcaption>
    <ol className="archive-week-bars" aria-label="월요일부터 일요일까지의 자산 최초 등록 건수">
      {weeks.map(({ startDate, count }) => {
        const label = `${fullDate(startDate)} ~ ${fullDate(startDate + 6 * day)}, ${count}건`;
        return <li key={startDate} title={label}>
          <span className="sr-only">{label}</span>
          <div className="archive-week-column" aria-hidden="true">
            <div className="archive-week-bar" style={{ height: `${count / max * 100}%` }}><span>{count}</span></div>
          </div>
          <span className="archive-week-date" aria-hidden="true">{shortDate(startDate)}</span>
        </li>;
      })}
    </ol>
  </figure>;
}
