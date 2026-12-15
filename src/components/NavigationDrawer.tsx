import { TeamAccountActions } from "./TeamWorkPanel";
import React, { useEffect, useRef } from "react";
import { X, ArrowUpRight } from "lucide-react";
import { UserRole } from "../types";
interface Props {
  sampleMode?: boolean;
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  canOpenAdmin?: boolean;
  canUpload?: boolean;
  previewName?: string;
  onRoleChange: (r: UserRole) => void;
  onNavigate: (
    v: "landing" | "search" | "browse" | "journal" | "guide" | "upload" | "prompt" | "license" | "naming" | "admin" | "profile",
  ) => void;
  myUploadsCount: number; onMyUploads?:()=>void;
  onOpenTeamWork?: () => void;
  onOpenTool?: (tool: "course" | "design") => void;
}
export function NavigationDrawer({
  isOpen,
  onClose,
  sampleMode = true, currentRole,
  canOpenAdmin = false,
  canUpload = currentRole !== "user",
  previewName,
  onRoleChange,
  onNavigate,
  myUploadsCount, onMyUploads,
  onOpenTool,
  onOpenTeamWork,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (isOpen) {
      d?.showModal();
      document.body.style.overflow = "hidden";
    } else d?.close();
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);
  const nav = (v: Parameters<Props["onNavigate"]>[0]) => {
    onNavigate(v);
    onClose();
  };
  return (
    <dialog
      ref={ref}
      className="nav-dialog"
      aria-label="전체 메뉴"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="drawer">
        <div className="drawer-head">
          <TeamAccountActions onProfile={() => nav("profile")}/>
          <button className="icon-btn" onClick={onClose} aria-label="메뉴 닫기">
            <X size={21} />
          </button>
        </div>
        <nav>
          {(
            [
              ...(canOpenAdmin ? [["admin", "관리자 페이지"]] as const : []),
              ["landing", "처음으로"],
              ["search", "자산 찾기"],
              ...(canUpload ? [["upload", "자산 등록"]] as const : []),
              ["browse", "폴더로 보기"],
              ["journal", "디자인 저널"],
              ["license", "라이선스 확인"],
              ...(currentRole !== "user" ? [["naming", "네이밍 규칙"]] as const : []),
              ["guide", "사용 가이드"],
            ] as const
          ).map(([v, label]) => (
            <button key={v} onClick={() => nav(v)}>
              {label}
              <ArrowUpRight size={20} />
            </button>
          ))}
          {onOpenTeamWork && <button type="button" onClick={() => { onClose(); onOpenTeamWork(); }}>{sampleMode ? "내 작업" : "팀 작업 저장·검색"} <ArrowUpRight size={20}/></button>}
          <div className="drawer-tool-group"><strong>제작 도구</strong><button type="button" onClick={() => { onOpenTool?.("course"); onClose(); }}>교안 만들기 <ArrowUpRight size={18}/></button><button type="button" onClick={() => { onOpenTool?.("design"); onClose(); }}>2차 디자인 만들기 <ArrowUpRight size={18}/></button></div>
        </nav>
        <div className="drawer-bottom">
          <button className="my-uploads" onClick={()=>{onClose();onMyUploads?.()}}>내가 등록한 작업 {myUploadsCount}개 ↗</button>
          <a
            className="drawer-lock"
            href="/__logout"
            onClick={() => {
              try {
                sessionStorage.removeItem("da_unlocked");
              } catch {
                /* 무시 */
              }
            }}
          >
            잠그기
          </a>
          {sampleMode && <details>
            <summary>{previewName ? `${previewName} 권한 체험 중` : "체험용 사용자 모드"}</summary>
            <select
              aria-label="샘플 사용자 권한"
              value={previewName ? "preview" : currentRole}
              onChange={(e) => onRoleChange(e.target.value as UserRole)}
            >
              {previewName && <option value="preview" disabled>{previewName} 미리 보기</option>}
              <option value="user">일반 사용자</option>
              <option value="designer">디자이너</option>
              <option value="admin">관리자</option>
            </select>
          </details>}
        </div>
      </div>
    </dialog>
  );
}


