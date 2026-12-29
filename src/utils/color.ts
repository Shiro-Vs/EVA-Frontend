// Conversión OKLCH y ajuste de contraste para colores que NO vienen del tema (los que elige el usuario).
// Solo se mueve la claridad: el matiz se conserva y el croma se recorta si el color sale de sRGB.

type Rgb = [number, number, number];
export interface Oklch { l: number; c: number; h: number }
export interface Surfaces { background: string; card: string; elevated: string }

const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const linearRgb = (hex: string): Rgb => [toLinear(parseInt(hex.slice(1, 3), 16) / 255), toLinear(parseInt(hex.slice(3, 5), 16) / 255), toLinear(parseInt(hex.slice(5, 7), 16) / 255)];

const luminance = (hex: string) => {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Contraste WCAG 2.x entre dos colores `#RRGGBB`. */
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = linearRgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function oklchToLinear({ l, c, h }: Oklch): Rgb {
  const a = c * Math.cos(h), b = c * Math.sin(h);
  const L = Math.pow(l + 0.3963377774 * a + 0.2158037573 * b, 3);
  const M = Math.pow(l - 0.1055613458 * a - 0.0638541728 * b, 3);
  const S = Math.pow(l - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

/** OKLCH → `#RRGGBB`; reduce el croma hasta entrar en sRGB. */
export function oklchToHex(color: Oklch): string {
  let c = color.c;
  let rgb = oklchToLinear(color);
  while (c > 0 && rgb.some((v) => v < -1e-4 || v > 1.0001)) {
    c = Math.max(0, c - 0.004);
    rgb = oklchToLinear({ ...color, c });
  }
  return "#" + rgb.map((v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

const MIN_GRAPHIC = 3;
const cache = new Map<string, string>();

/**
 * Hace visible un color elegido por el usuario sobre las superficies del tema (>=3:1), sin cambiar lo que se guarda.
 * En vez de llevar todos al mismo límite, comprime la claridad: así mostaza y amarillo siguen siendo distintos.
 */
export function adaptColor(hex: string, surfaces: Surfaces): string {
  if (!isHex(hex)) return hex;
  const bases = [surfaces.background, surfaces.card, surfaces.elevated];
  const key = hex + bases.join("");
  const hit = cache.get(key);
  if (hit) return hit;

  const dark = luminance(surfaces.background) < 0.18;
  const step = dark ? 0.004 : -0.004;
  const passes = (x: string) => bases.every((b) => contrast(x, b) >= MIN_GRAPHIC);
  const push = (color: Oklch): Oklch => {
    let l = color.l;
    while (l > 0 && l < 1 && !passes(oklchToHex({ ...color, l }))) l += step;
    return { ...color, l };
  };

  const color = hexToOklch(hex);
  // `extreme`: la claridad más difícil de la paleta de categorías; `safe`: desde aquí ya no hace falta tocar nada.
  const extreme = dark ? 0.44 : 0.8;
  const safe = dark ? 0.8 : 0.45;
  let out = hex.toUpperCase();
  if (dark ? color.l < safe : color.l > safe) {
    const limit = push({ ...color, l: extreme }).l;
    const t = Math.min(1, (color.l - safe) / (extreme - safe));
    out = oklchToHex(push({ ...color, l: safe + t * (limit - safe) }));
  }
  cache.set(key, out);
  return out;
}

/** Versión apagada de un color (menos croma) para las subcategorías; también cumple 3:1. */
export function muteColor(hex: string, surfaces: Surfaces): string {
  if (!isHex(hex)) return hex;
  const base = hexToOklch(adaptColor(hex, surfaces));
  return adaptColor(oklchToHex({ ...base, c: base.c * 0.5 }), surfaces);
}
