/** Select a connected area with a similar RGB color. Input pixels stay unchanged. */
export function selectConnectedColor(pixels: Uint8ClampedArray, width: number, height: number, x: number, y: number, tolerance: number): Uint8Array {
  const count = width * height, mask = new Uint8Array(count);
  if (width < 1 || height < 1 || pixels.length !== count * 4 || x < 0 || y < 0 || x >= width || y >= height) return mask;
  const seed = Math.floor(y) * width + Math.floor(x), offset = seed * 4;
  if (!pixels[offset + 3]) return mask;
  const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
  const threshold = Math.max(0, Math.min(255, tolerance)) ** 2 * 3;
  const visited = new Uint8Array(count), queue = new Uint32Array(count);
  let start = 0, end = 0; queue[end++] = seed; visited[seed] = 1;
  while (start < end) {
    const i = queue[start++], p = i * 4;
    const dr = pixels[p] - r, dg = pixels[p + 1] - g, db = pixels[p + 2] - b;
    if (!pixels[p + 3] || dr * dr + dg * dg + db * db > threshold) continue;
    mask[i] = 1;
    const col = i % width;
    for (const n of [col > 0 ? i - 1 : -1, col + 1 < width ? i + 1 : -1, i >= width ? i - width : -1, i + width < count ? i + width : -1]) {
      if (n >= 0 && !visited[n]) { visited[n] = 1; queue[end++] = n; }
    }
  }
  return mask;
}
