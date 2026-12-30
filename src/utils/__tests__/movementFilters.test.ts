import { dateFilterLabel, dateFilterProblem, dateRange, NO_DATES } from "../movementFilters";

const custom = (from: string, to: string) => ({ period: "custom" as const, from, to });

describe("filtro de fechas de los movimientos", () => {
  it("este mes y mes pasado cubren el mes completo, también al cambiar de año", () => {
    expect(dateRange({ ...NO_DATES, period: "month" }, "2027-02-10")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(dateRange({ ...NO_DATES, period: "last" }, "2027-01-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(dateRange(NO_DATES, "2027-01-31")).toEqual({});
  });

  it("con fechas elegidas basta una; lo que está a medio escribir no filtra", () => {
    expect(dateRange(custom("2026-11-05", ""), "2026-12-30")).toEqual({ from: "2026-11-05" });
    expect(dateRange(custom("2026-11", "2026-11-20"), "2026-12-30")).toEqual({ to: "2026-11-20" });
    expect(dateFilterLabel(custom("2026-11", ""), "2026-12-30")).toBeNull();
  });

  it("un rango al revés se avisa y no se aplica", () => {
    const f = custom("2026-11-20", "2026-11-05");
    expect(dateFilterProblem(f)).toMatch(/posterior/);
    expect(dateRange(f, "2026-12-30")).toEqual({});
    expect(dateFilterLabel(f, "2026-12-30")).toBeNull();
    expect(dateFilterProblem(custom("2026-11-05", "2026-11-05"))).toBeNull();
  });
});
