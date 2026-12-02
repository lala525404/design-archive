/** Embed a JPEG into a one-page PDF. Page proportions match the original canvas. */
export function jpegToPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  if (!jpeg.length || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error("Invalid image");
  const encoder = new TextEncoder(), chunks: Uint8Array[] = [], offsets = [0];
  let length = 0;
  const push = (value: string | Uint8Array) => { const bytes = typeof value === "string" ? encoder.encode(value) : value; chunks.push(bytes); length += bytes.length; };
  const object = (number: number, body: string) => { offsets[number] = length; push(`${number} 0 obj\n${body}\nendobj\n`); };
  const scale = Math.min(.75, 14400 / Math.max(width, height));
  const w = Number((width * scale).toFixed(3)), h = Number((height * scale).toFixed(3));
  push("%PDF-1.4\n%PDF\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets[4] = length; push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${Math.round(width)} /Height ${Math.round(height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); push("\nendstream\nendobj\n");
  const stream = `q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`;
  object(5, `<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}endstream`);
  const xref = length; push("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const result = new Uint8Array(length); let at = 0; for (const chunk of chunks) { result.set(chunk, at); at += chunk.length; } return result;
}
