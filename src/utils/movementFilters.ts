import { daysInMonth, parseIso, shiftMonth, toIso } from "./calendar";
import { humanDate, isIsoDate } from "./dates";

export type Period = "any" | "month" | "last" | "custom";
export interface DateFilter { period: Period; from: string; to: string }

export const NO_DATES: DateFilter = { period: "any", from: "", to: "" };
export const PERIODS: Array<{ id: Period; label: string }> = [
  { id: "any", label: "Todas" }, { id: "month", label: "Este mes" }, { id: "last", label: "Mes pasado" }, { id: "custom", label: "Elegir" },
];

/** Por qué no se puede aplicar lo escrito, o null si está bien. */
export function dateFilterProblem(f: DateFilter): string | null {
  if (f.period !== "custom") return null;
  return isIsoDate(f.from) && isIsoDate(f.to) && f.from > f.to ? "La fecha «desde» es posterior a la fecha «hasta»." : null;
}

/** Rango que se pide al servidor. Una fecha a medio escribir o un rango al revés no filtran. */
export function dateRange(f: DateFilter, today: string): { from?: string; to?: string } {
  if (f.period === "any") return {};
  if (f.period === "custom") {
    if (dateFilterProblem(f)) return {};
    return { ...(isIsoDate(f.from) ? { from: f.from } : {}), ...(isIsoDate(f.to) ? { to: f.to } : {}) };
  }
  const now = parseIso(today)!;
  const { year, month } = f.period === "month" ? now : shiftMonth(now.year, now.month, -1);
  return { from: toIso(year, month, 1), to: toIso(year, month, daysInMonth(year, month)) };
}

/** Texto corto del filtro de fechas activo; null si no filtra nada. */
export function dateFilterLabel(f: DateFilter, today: string): string | null {
  if (f.period === "month") return "Este mes";
  if (f.period === "last") return "Mes pasado";
  const { from, to } = dateRange(f, today);
  if (from && to) return from === to ? humanDate(from) : `${humanDate(from)} – ${humanDate(to)}`;
  if (from) return `Desde ${humanDate(from)}`;
  return to ? `Hasta ${humanDate(to)}` : null;
}
