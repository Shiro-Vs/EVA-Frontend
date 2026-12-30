import { balanceLines, savingsPercent } from "../balance";

const results = (netCost: string, costs: string, earned = "0.00") => ({
  sharedServices: { paidToSuppliers: "0.00", collected: "0.00", refunds: "0.00", netCost },
  financialCosts: { total: costs, loanInterest: "0.00", loanLateFees: "0.00", bankInterest: "0.00", bankInsurance: "0.00", bankFees: "0.00" },
  financialIncome: earned,
});

describe("balance del mes en Inicio", () => {
  it("las líneas explican la diferencia entre ingresos, gastos y saldo", () => {
    const lines = balanceLines(results("224.55", "32.80"));
    expect(lines).toEqual([
      { label: "Servicios compartidos", amount: "224.55", adds: false },
      { label: "Intereses y comisiones", amount: "32.80", adds: false },
    ]);
    const total = ["5932.45", "-4258.36", ...lines.map((l) => (l.adds ? l.amount : `-${l.amount}`))].reduce((sum, v) => sum + Math.round(Number(v) * 100), 0);
    expect(total).toBe(141674);
  });

  it("omite lo que está en cero", () => {
    expect(balanceLines(results("0.00", "0.00"))).toEqual([]);
  });

  it("muestra a favor los cobros que superan lo pagado y los intereses ganados", () => {
    expect(balanceLines(results("-15.50", "0.00", "8.00"))).toEqual([
      { label: "Servicios compartidos", amount: "15.50", adds: true },
      { label: "Intereses ganados", amount: "8.00", adds: true },
    ]);
  });

  it("el ahorro sale del saldo final, no de ingresos menos gastos", () => {
    expect(savingsPercent("1416.74", "5932.45")).toBe(24);
    expect(savingsPercent("-50.00", "100.00")).toBe(-50);
    expect(savingsPercent("110.00", "100.00", "10.00")).toBe(100);
    expect(savingsPercent("-50.00", "0.00")).toBeNull();
  });
});
