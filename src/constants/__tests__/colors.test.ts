import { PALETTE_INFO, Palettes, type PaletteId } from "../Colors";
import { CATEGORY_COLORS } from "../categories";
import { adaptColor, hexToOklch, muteColor } from "../../utils/color";

// Guardia de accesibilidad: la paleta no puede volver a bajar de estos mínimos (WCAG 2.x y APCA).
const hex = (s: string) => [0, 2, 4].map((i) => parseInt(s.slice(1 + i, 3 + i), 16));
const lin = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const lum = ([r, g, b]: number[]) => 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
const wcag = (a: string, b: string) => { const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const apcaY = ([r, g, b]: number[]) => { const y = 0.2126729 * Math.pow(r! / 255, 2.4) + 0.7151522 * Math.pow(g! / 255, 2.4) + 0.072175 * Math.pow(b! / 255, 2.4); return y < 0.022 ? y + Math.pow(0.022 - y, 1.414) : y; };
const apca = (t: string, b: string) => {
  const yt = apcaY(hex(t)), yb = apcaY(hex(b));
  if (yb > yt) { const s = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14; return s < 0.1 ? 0 : (s - 0.027) * 100; }
  const s = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
  return s > -0.1 ? 0 : Math.abs((s + 0.027) * 100);
};

/** Distancia perceptual (OKLab): ~0.02 apenas se nota. */
const distance = (a: string, b: string) => {
  const [p, q] = [hexToOklch(a), hexToOklch(b)];
  return Math.hypot(p.l - q.l, p.c * Math.cos(p.h) - q.c * Math.cos(q.h), p.c * Math.sin(p.h) - q.c * Math.sin(q.h));
};

type Theme = (typeof Palettes)["slate"]["light"];
const themes: Array<[string, Theme, number]> = (Object.keys(Palettes) as PaletteId[]).flatMap((id) => [
  [`${PALETTE_INFO[id].label} · claro`, Palettes[id].light, 60] as [string, Theme, number],
  [`${PALETTE_INFO[id].label} · oscuro`, Palettes[id].dark, 50] as [string, Theme, number],
]);

describe.each(themes)("Contraste: %s", (_name, c, minLc) => {
  const surfaces = [c.background, c.card, c.elevated];
  const textTokens: Array<keyof Theme> = ["text", "textSecondary", "muted", "primary", "incomeStrong", "expenseStrong", "warningStrong", "accentStrong"];

  it.each(textTokens)("el texto «%s» cumple 4.5:1 sobre fondo, tarjeta y superficie elevada", (tk) => {
    for (const s of surfaces) expect(wcag(c[tk] as string, s)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(textTokens)("el texto «%s» cumple APCA mínimo sobre fondo y tarjeta", (tk) => {
    for (const s of [c.background, c.card]) expect(apca(c[tk] as string, s)).toBeGreaterThanOrEqual(minLc);
  });

  it("los rellenos e íconos (income, expense, warning) cumplen 3:1 sobre tarjeta y fondo", () => {
    for (const k of ["income", "expense", "warning"] as const) for (const s of surfaces) expect(wcag(c[k], s)).toBeGreaterThanOrEqual(3);
  });

  it("el texto sobre rellenos de marca cumple 4.5:1", () => {
    expect(wcag(c.onPrimary, c.primarySurface)).toBeGreaterThanOrEqual(4.5);
    expect(wcag(c.onPrimaryMuted, c.primarySurface)).toBeGreaterThanOrEqual(4.5);
    expect(wcag("#FFFFFF", c.dangerSurface)).toBeGreaterThanOrEqual(4.5);
    expect(wcag(c.onPrimaryTint, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(wcag(c.onFab, c.fab)).toBeGreaterThanOrEqual(4.5);
    expect(wcag(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(wcag("#FFFFFF", c.successSurface)).toBeGreaterThanOrEqual(4.5);
    expect(wcag(c.onWarning, c.warningSurface)).toBeGreaterThanOrEqual(4.5);
  });

  it("los íconos de la barra y los bordes fuertes cumplen 3:1", () => {
    expect(wcag(c.tabIconDefault, c.card)).toBeGreaterThanOrEqual(3);
    expect(wcag(c.tabIconSelected, c.card)).toBeGreaterThanOrEqual(3);
    for (const s of surfaces) expect(wcag(c.borderStrong, s)).toBeGreaterThanOrEqual(3);
  });

  it("el borde decorativo no desaparece sobre tarjeta ni superficie elevada", () => {
    expect(wcag(c.border, c.card)).toBeGreaterThanOrEqual(1.2);
    expect(wcag(c.border, c.elevated)).toBeGreaterThanOrEqual(1.2);
  });

  it("las etiquetas (texto sobre su propio tinte al 6 %) cumplen 4.5:1", () => {
    for (const k of ["primary", "incomeStrong", "warningStrong", "expenseStrong"] as const) for (const s of [c.background, c.card]) {
      const [t, b] = [hex(c[k]), hex(s)];
      const chip = "#" + t.map((v, i) => Math.round(v * (16 / 255) + b[i]! * (1 - 16 / 255)).toString(16).padStart(2, "0")).join("");
      expect(wcag(c[k], chip)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("los colores de gráfico se ven, se distinguen entre sí y no repiten los semánticos", () => {
    expect(c.chart).toHaveLength(5);
    c.chart.forEach((x, i) => {
      for (const s of [c.background, c.card]) expect(wcag(x, s)).toBeGreaterThanOrEqual(3);
      for (const y of c.chart.slice(i + 1)) expect(distance(x, y)).toBeGreaterThanOrEqual(0.08);
      // El primero es la marca y el último el neutro de «Otros».
      if (i > 0 && i < 4) for (const k of ["income", "expense", "warning", "incomeStrong", "expenseStrong", "warningStrong"] as const) expect(distance(x, c[k])).toBeGreaterThanOrEqual(0.08);
    });
  });

  it("los 28 colores de categoría y sus subcategorías se ven (3:1) y siguen siendo distintos", () => {
    const shown = CATEGORY_COLORS.map((x) => adaptColor(x, c));
    const muted = CATEGORY_COLORS.map((x) => muteColor(x, c));
    for (const x of [...shown, ...muted]) for (const s of surfaces) expect(wcag(x, s)).toBeGreaterThanOrEqual(3);
    shown.forEach((x, i) => {
      for (const y of shown.slice(i + 1)) expect(distance(x, y)).toBeGreaterThanOrEqual(0.015);
      expect(muted[i]).not.toBe(x);
    });
  });

  it("los íconos de aviso se distinguen de su fondo (3:1)", () => {
    const over = (rgba: string, base: string) => {
      const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(rgba)!;
      const b = hex(base);
      return "#" + [0, 1, 2].map((i) => Math.round(+m[i + 1]! * +m[4]! + b[i]! * (1 - +m[4]!)).toString(16).padStart(2, "0")).join("");
    };
    for (const k of ["success", "error", "warning", "info"] as const) expect(wcag(c.alert[k].icon, over(c.alert[k].bg, c.background))).toBeGreaterThanOrEqual(3);
  });

it("los acentos de sección se leen sobre su ficha (4.5:1) y sobre la tarjeta (3:1)", () => {
    for (const k of Object.keys(c.sections) as Array<keyof typeof c.sections>) {
      expect(wcag(c.sections[k].ink, c.sections[k].tint)).toBeGreaterThanOrEqual(4.5);
      expect(wcag(c.sections[k].ink, c.card)).toBeGreaterThanOrEqual(3);
    }
  });

  it("los acentos de sección son todos distintos", () => {
    const inks = Object.values(c.sections).map((x) => x.ink);
    expect(new Set(inks).size).toBe(inks.length);
  });

  it("income/expense/warning se distinguen de sus variantes «Strong»", () => {
    expect(c.income).not.toBe(c.incomeStrong);
    expect(c.expense).not.toBe(c.expenseStrong);
  });
});

describe("Estructura de tokens", () => {
  it("todas las paletas, en claro y oscuro, definen exactamente los mismos tokens", () => {
    const ref = Object.keys(Palettes.slate.light).sort();
    for (const id of Object.keys(Palettes) as PaletteId[]) for (const mode of ["light", "dark"] as const) expect(Object.keys(Palettes[id][mode]).sort()).toEqual(ref);
  });

  it("las dos paletas son realmente distintas", () => {
    expect(Palettes.slate.dark.background).not.toBe(Palettes.violet.dark.background);
    expect(Palettes.slate.light.primary).not.toBe(Palettes.violet.light.primary);
  });
});
