import React, { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

export function useExpandedWorkspace(visible: boolean) {
  const [expanded, setExpanded] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!visible) setExpanded(false); }, [visible]);
  useEffect(() => {
    if (!expanded || !visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [expanded, visible]);
  return { expanded, setExpanded, toggleRef };
}

export function WorkspaceExpandButton({ expanded, onChange, buttonRef }: { expanded: boolean; onChange: (value: boolean) => void; buttonRef: React.RefObject<HTMLButtonElement | null> }) {
  return <button ref={buttonRef} type="button" className="workspace-expand-button" aria-pressed={expanded} onClick={() => onChange(!expanded)}>{expanded ? <Minimize2 size={16}/> : <Maximize2 size={16}/>} {expanded ? "작은 화면으로 돌아가기" : "작업 화면 크게 열기"}</button>;
}
