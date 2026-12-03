import { normalizeColor } from "./recentColors";

type NativeEyeDropper = { open: (options?: {signal?: AbortSignal}) => Promise<{sRGBHex: string}> };
export type EyeDropperConstructor = new () => NativeEyeDropper;

/** The browser only exposes this API in supported, secure contexts. */
export function screenColorPicker(): EyeDropperConstructor | null {
  if (typeof window === "undefined" || !window.isSecureContext) return null;
  const constructor = (window as Window & {EyeDropper?: EyeDropperConstructor}).EyeDropper;
  return typeof constructor === "function" ? constructor : null;
}

/** Keep the native call directly within the initiating click's user activation. */
export async function pickScreenColor(constructor: EyeDropperConstructor, signal?: AbortSignal): Promise<string> {
  const result = await new constructor().open({signal});
  const color = normalizeColor(result.sRGBHex);
  if (!color) throw new Error("Invalid color returned by eyedropper");
  return color;
}
