export function assetSourceUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch {
    // Incomplete or invalid URLs remain unavailable.
  }
}
