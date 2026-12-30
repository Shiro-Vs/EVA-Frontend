import type { Money, MonthlyData } from "../../api/types";
import { cmpMoney } from "../../utils/money";

type Results = MonthlyData["results"];

export interface BalanceLine {
  label: string;
  amount: Money;
  /** Suma al saldo (dinero a favor) o lo reduce. */
  adds: boolean;
}

const isZero = (v: Money) => cmpMoney(v, "0.00") === 0;

/** Lo que el servidor también cuenta en el resultado del mes, además de ingresos y gastos. Solo lo que tiene importe. */
export function balanceLines(r: Pick<Results, "sharedServices" | "financialCosts" | "financialIncome">): BalanceLine[] {
  const shared = r.sharedServices.netCost;
  const inFavor = shared.startsWith("-"); // te devolvieron más de lo que pagaste este mes
  return [
    { label: "Servicios compartidos", amount: inFavor ? shared.slice(1) : shared, adds: inFavor },
    { label: "Intereses y comisiones", amount: r.financialCosts.total, adds: false },
    { label: "Intereses ganados", amount: r.financialIncome, adds: true },
  ].filter((l) => !isZero(l.amount));
}

/** Porcentaje de lo ganado que queda libre, según el resultado del servidor. Nulo si no hubo ingresos. */
export function savingsPercent(net: Money, income: Money, financialIncome: Money = "0.00"): number | null {
  const earned = Number(income) + Number(financialIncome);
  return earned > 0 ? Math.round((Number(net) / earned) * 100) : null;
}
