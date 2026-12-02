import React, { useEffect, useState } from "react";
import { HelpCircle, X } from "lucide-react";

export type GuideStep = { title: string; description: string };
export function EditorGuide({ guideId, steps, active = true }: { guideId: string; steps: GuideStep[]; active?: boolean }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active) return;
    try { if (sessionStorage.getItem(`editor-guide:${guideId}`) !== "seen") { setIndex(0); setOpen(true); } }
    catch { setIndex(0); setOpen(true); }
  }, [active, guideId]);
  const close = () => {
    setOpen(false);
    try { sessionStorage.setItem(`editor-guide:${guideId}`, "seen"); } catch { /* 사용 안내는 저장 없이도 닫을 수 있어요. */ }
  };
  if (!active || steps.length === 0) return null;
  const step = steps[Math.min(index, steps.length - 1)];
  return <div className="editor-guide">
    <button type="button" className="editor-guide-trigger" aria-expanded={open} aria-controls={`guide-${guideId}`} onClick={() => { if (open) close(); else { setIndex(0); setOpen(true); } }}><HelpCircle size={16}/> 사용 방법</button>
    {open && <section id={`guide-${guideId}`} className="editor-guide-bubble" aria-label="작업 화면 사용 안내">
      <button type="button" className="editor-guide-close" aria-label="사용 안내 닫기" onClick={close}><X size={16}/></button>
      <span className="editor-guide-count">사용 안내 · {index + 1} / {steps.length}</span>
      <strong>{step.title}</strong><p>{step.description}</p>
      <div className="editor-guide-actions">{index > 0 && <button type="button" className="editor-guide-previous" onClick={() => setIndex(value => value - 1)}>이전</button>}<button type="button" className="editor-guide-next" onClick={() => index + 1 < steps.length ? setIndex(value => value + 1) : close()}>{index + 1 < steps.length ? "다음" : "확인"}</button></div>
    </section>}
  </div>;
}
