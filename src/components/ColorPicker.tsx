import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pipette } from "lucide-react";
import { screenColorPicker, pickScreenColor } from "../lib/screenColor";
import { normalizeColor, RECENT_COLOR_LIMIT } from "../lib/recentColors";

type Props = {
  label: string;
  value: string;
  onChange: (color: string) => void;
  onRemember: (color: string) => void;
  recentColors: string[];
  disabled?: boolean;
  compact?: boolean;
  showHex?: boolean;
};

/** Shared editor picker: previews immediately, records only committed colors. */
export function ColorPicker({ label, value, onChange, onRemember, recentColors, disabled = false, compact = false, showHex = false }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 8, top: 8 });
  const [hex, setHex] = useState(value.toUpperCase());
  const [sampling, setSampling] = useState(false);
  const [samplingError, setSamplingError] = useState("");
  const sampler = useRef<AbortController | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const pendingColor = useRef<string | null>(null);
  const rememberRef = useRef(onRemember);
  const popoverId = useId();
  rememberRef.current = onRemember;

  useEffect(() => { setHex(value.toUpperCase()); }, [value]);
  useEffect(() => () => { sampler.current?.abort(); }, []);
  const rememberPending = () => {
    if (pendingColor.current) { rememberRef.current(pendingColor.current); pendingColor.current = null; }
  };
  const close = (restoreFocus = false) => {
    rememberPending(); setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect(); if (!rect) return;
      const panelWidth = 242, panelHeight = 315;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
      const top = Math.max(8, Math.min(rect.bottom + 7, window.innerHeight - panelHeight - 8));
      setPosition({ left, top });
    };
    const outside = (event: PointerEvent) => {
      if (sampler.current) return;
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) { rememberPending(); setOpen(false); }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !sampler.current) { event.preventDefault(); rememberPending(); setOpen(false); triggerRef.current?.focus(); }
    };
    // Native change fires after the system picker is confirmed, unlike React's live input event.
    const input = nativeRef.current;
    const nativeCommit = () => { if (input) { rememberRef.current(input.value); pendingColor.current = null; } };
    input?.addEventListener("change", nativeCommit);
    place(); panelRef.current?.focus();
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => {
      input?.removeEventListener("change", nativeCommit);
      window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape);
    };
  }, [open]);
  useEffect(() => { if (disabled && open) { sampler.current?.abort(); rememberPending(); setOpen(false); } }, [disabled, open]);

  const selectScreenColor = async () => {
    const constructor = screenColorPicker();
    if (!constructor || sampler.current) return;
    const controller = new AbortController();
    sampler.current = controller; setSampling(true); setSamplingError("");
    try {
      // pickScreenColor calls the browser API synchronously from this click.
      const color = await pickScreenColor(constructor, controller.signal);
      if (controller.signal.aborted) return;
      if (normalizeColor(value) !== color) onRemember(value);
      onChange(color); onRemember(color); pendingColor.current = null; setHex(color);
      setOpen(false); triggerRef.current?.focus();
    } catch (error) {
      if (!controller.signal.aborted && !(error instanceof Error && error.name === "AbortError")) {
        setSamplingError("색상을 가져오지 못했어요. 다시 시도하거나 직접 선택해 주세요.");
      }
    } finally {
      if (sampler.current === controller) { sampler.current = null; setSampling(false); }
    }
  };

  const applyHex = () => {
    const color = normalizeColor(hex);
    if (!color) { setHex(value.toUpperCase()); return; }
    if (normalizeColor(value) !== color) onRemember(value);
    onChange(color); onRemember(color); pendingColor.current = null; setHex(color);
  };
  return <div className={`maker-color-picker${compact ? " compact" : ""}`}>
    {!compact && <span className="maker-color-label">{label}</span>}
    <button ref={triggerRef} type="button" className="maker-color-trigger" aria-label={`${label} 선택`} title={`${label} ${value.toUpperCase()}`} aria-expanded={open} aria-controls={open ? popoverId : undefined} disabled={disabled} onClick={() => open ? close() : setOpen(true)}><span style={{backgroundColor:value}}/></button>
    {showHex && <span className="maker-color-hex">{value.toUpperCase()}</span>}
    {open && typeof document !== "undefined" && createPortal(<div id={popoverId} ref={panelRef} tabIndex={-1} role="dialog" aria-label={`${label} 팔레트`} className="maker-color-popover" style={{position:"fixed",left:position.left,top:position.top,visibility:sampling ? "hidden" : "visible"}}>
      <div className="maker-color-popover-head"><strong>{label} 선택</strong><button type="button" aria-label="색상 선택 닫기" onClick={() => close(true)}>×</button></div>
      <div className="maker-color-custom"><input ref={nativeRef} type="color" aria-label="직접 색상 선택" value={value} onChange={event => { if (!pendingColor.current && normalizeColor(value) !== normalizeColor(event.target.value)) onRemember(value); pendingColor.current = event.target.value; onChange(event.target.value); }}/><input type="text" aria-label="색상 HEX 코드" value={hex} maxLength={7} onChange={event => setHex(event.target.value.toUpperCase())} onBlur={applyHex} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); applyHex(); event.currentTarget.blur(); } }}/></div>
      <button type="button" className="maker-color-eyedropper" onClick={selectScreenColor} title="스포이드로 화면의 색상을 선택하고 Esc로 취소할 수 있어요." disabled={!screenColorPicker() || sampling}><Pipette size={15}/> 화면에서 색상 가져오기</button>
      {!screenColorPicker() && <p className="maker-color-support">현재 환경에서는 스포이드를 지원하지 않아요. 직접 색상이나 HEX 코드를 선택해 주세요.</p>}
      {samplingError && <p className="maker-color-support" role="alert">{samplingError}</p>}
      <div className="maker-color-history-head"><strong>최근 사용한 색상</strong><span>{recentColors.length}/{RECENT_COLOR_LIMIT}</span></div>
      {recentColors.length ? <div className="maker-color-history">{recentColors.map(color => <button key={color} type="button" className="maker-color-history-swatch" aria-label={`최근 색상 ${color}`} title={color} style={{backgroundColor:color}} onClick={() => { if (normalizeColor(value) !== color) onRemember(value); onChange(color); onRemember(color); pendingColor.current = null; setHex(color); close(true); }}/>)}</div> : <p className="maker-color-empty">색상을 선택하면 여기에 표시돼요.</p>}
    </div>, document.body)}
  </div>;
}
