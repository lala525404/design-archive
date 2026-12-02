import React, { useEffect, useRef, useState } from "react";
import { selectConnectedColor } from "../lib/imageLayers";

export type SplitPart = { data: string; x: number; y: number; width: number; height: number; sourceWidth: number; sourceHeight: number };
type Props = { imageData: string; onCancel: () => void; onApply: (parts: [SplitPart, SplitPart]) => void };
export function ImageLayerSplitter({ imageData, onCancel, onApply }: Props) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [seed, setSeed] = useState<{x:number;y:number} | null>(null);
  const [tolerance, setTolerance] = useState(24);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const source = useRef<ImageData | null>(null);
  const currentMask = useRef<Uint8Array | null>(null);
  useEffect(() => {
    let active = true; const img = new Image();
    img.onload = () => { if (!active) return; try { const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)); const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale)); const ctx = canvas.getContext("2d", {willReadFrequently:true}); if (!ctx) throw Error(); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); source.current = ctx.getImageData(0, 0, canvas.width, canvas.height); setImage(img); } catch { setError("이미지를 읽지 못했어요."); } };
    img.onerror = () => setError("이미지를 읽지 못했어요."); img.src = imageData;
    return () => { active = false; };
  }, [imageData]);
  useEffect(() => {
    const data = source.current; if (!data || !seed) return;
    const mask = selectConnectedColor(data.data, data.width, data.height, seed.x, seed.y, tolerance); currentMask.current = mask;
    const canvas = document.createElement("canvas"); canvas.width = data.width; canvas.height = data.height; const ctx = canvas.getContext("2d"); if (!ctx) return;
    const overlay = ctx.createImageData(data.width, data.height); let count = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) { const p = i * 4; overlay.data[p] = 36; overlay.data[p+1] = 107; overlay.data[p+2] = 253; overlay.data[p+3] = 115; count++; }
    ctx.putImageData(overlay, 0, 0); setPreview(canvas.toDataURL("image/png")); setError(count ? "" : "불투명한 영역을 선택해 주세요.");
  }, [seed, tolerance, image]);
  const apply = () => {
    const data = source.current, mask = currentMask.current; if (!data || !mask || !seed) { setError("분리할 부분을 먼저 눌러 주세요."); return; }
    const build = (selected: boolean): SplitPart | null => {
      let left = data.width, right = -1, top = data.height, bottom = -1;
      for (let i = 0; i < mask.length; i++) if (!!mask[i] === selected && data.data[i*4+3]) { const x = i % data.width, y = Math.floor(i / data.width); left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y); }
      if (right < left) return null;
      const w = right-left+1, h = bottom-top+1, canvas = document.createElement("canvas"); canvas.width=w; canvas.height=h;
      const ctx = canvas.getContext("2d"); if (!ctx) return null; const out = ctx.createImageData(w,h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const src = ((y+top)*data.width+x+left), dest = (y*w+x)*4; if (!!mask[src] === selected) out.data.set(data.data.subarray(src*4,src*4+4),dest); }
      ctx.putImageData(out,0,0); return {data:canvas.toDataURL("image/png"),x:left,y:top,width:w,height:h,sourceWidth:data.width,sourceHeight:data.height};
    };
    try { const chosen = build(true), rest = build(false); if (!chosen || !rest) { setError("선택 영역과 나머지가 모두 있어야 분리할 수 있어요. 다른 부분을 누르거나 색상 범위를 줄여 주세요."); return; } onApply([rest, chosen]); } catch { setError("영역을 분리하지 못했어요. 다시 시도해 주세요."); }
  };
  return <div className="maker-crop-overlay"><div className="maker-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="split-title"><h2 id="split-title">색상 영역 분리</h2><p>이미지에서 분리할 부분을 클릭하세요. 연결된 비슷한 색상이 파란색으로 표시돼요.</p><p className="maker-note">단색 배경이나 색이 뚜렷한 이미지에 적합해요. AI 자동 인식이 아니며, 글자는 편집 가능한 텍스트로 바뀌지 않아요. 긴 변이 1,600px을 넘는 이미지는 분리할 때 축소됩니다.</p>{image && <div className="maker-split-image" onClick={event => { const rect = event.currentTarget.getBoundingClientRect(), data = source.current; if (data) setSeed({x:Math.min(data.width-1,Math.max(0,Math.floor((event.clientX-rect.left)*data.width/rect.width))),y:Math.min(data.height-1,Math.max(0,Math.floor((event.clientY-rect.top)*data.height/rect.height)))}); }}><img src={imageData} alt="분리할 이미지. 색상 영역을 클릭해 선택하세요." draggable={false}/>{preview && <img className="maker-split-mask" src={preview} alt=""/>}</div>}<label className="maker-split-range">색상 범위 <strong>{tolerance}</strong><input type="range" min="0" max="100" value={tolerance} onChange={event => setTolerance(Number(event.target.value))}/></label><p className="maker-note">이미지는 외부로 전송되지 않고 이 브라우저에서 처리돼요. 분리 후에는 되돌리기로 복원할 수 있어요.</p>{error && <p role="alert">{error}</p>}<div className="maker-actions"><button type="button" className="maker-outline" onClick={onCancel}>취소</button><button type="button" className="btn btn-primary" disabled={!seed || !!error} onClick={apply}>두 개의 요소로 분리</button></div></div></div>;
}
