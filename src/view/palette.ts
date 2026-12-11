/** Flat atlas colors. The vision reader classifies lanes from these exact values. */
export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export const PAPER: Rgb = { r: 243, g: 234, b: 215 };
export const INK: Rgb = { r: 27, g: 36, b: 48 };
export const VERGE: Rgb = { r: 109, g: 138, b: 82 };
export const ROAD: Rgb = { r: 62, g: 70, b: 84 };
export const CURRENT: Rgb = { r: 42, g: 111, b: 122 };
export const RAIL: Rgb = { r: 54, g: 48, b: 46 };
export const SHUTTLE: Rgb = { r: 122, g: 96, b: 64 };
export const PAD: Rgb = { r: 70, g: 140, b: 132 };
export const HAULER: Rgb = { r: 182, g: 64, b: 50 };
export const RAFT: Rgb = { r: 196, g: 148, b: 72 };
export const TRAIN: Rgb = { r: 22, g: 20, b: 18 };
export const LAMP: Rgb = { r: 220, g: 160, b: 48 };
export const PLAYER: Rgb = { r: 30, g: 58, b: 120 };
export const BEARING: Rgb = { r: 212, g: 170, b: 64 };
export const MARGIN_LINE: Rgb = { r: 140, g: 48, b: 42 };
export const GHOST: Rgb = { r: 90, g: 110, b: 150 };

export function hex(color: Rgb): string {
  const part = (n: number) => n.toString(16).padStart(2, '0');
  return `#${part(color.r)}${part(color.g)}${part(color.b)}`;
}

export function sameRgb(a: Rgb, b: Rgb): boolean {
  return a.r === b.r && a.g === b.g && a.b === b.b;
}

export function dist2(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr + dg * dg + db * db;
}
