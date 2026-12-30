import React, { useState } from "react";
import { Text } from "react-native";
import type { MoneyAnswer, MoneyQuestion } from "../../api/moneyDecision";
import { useAppTheme } from "../../hooks/useAppTheme";
import { cmpMoney, formatSoles, normalizeMoneyInput, suggestAllocation, sumMoney } from "../../utils/money";
import { Choice, MoneyField } from "../v1/forms";
import EVADialog from "./EVADialog";

type Way = "deduct" | "short";
/** Importe que no se parte entre dos líneas del mensaje. */
const soles = (v: string) => formatSoles(v).replace(" ", "\u00A0");

/** Pregunta única antes de que una cuenta quede en negativo o use dinero apartado para metas. Nada se elige por la persona. */
export default function MoneyDecisionDialog({ question, onAnswer }: { question: MoneyQuestion; onAnswer: (a: MoneyAnswer | null) => void }) {
  const { colors } = useAppTheme();
  const { negative, reserve } = question;
  const [way, setWay] = useState<Way | null>(null);
  // Con varias metas se propone un reparto editable; con una sola no hay nada que repartir.
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    reserve ? suggestAllocation(reserve.eaten, reserve.goals.map((g) => ({ id: g.goalId, pending: g.reserved, dueDate: "" }))) : {});

  const only = reserve?.goals.length === 1 ? reserve.goals[0]! : null;
  const deductions = (reserve?.goals ?? [])
    .map((g) => ({ goalId: g.goalId, amount: normalizeMoneyInput(amounts[g.goalId] ?? "") ?? "0.00", reserved: g.reserved }));
  const typedWrong = Object.values(amounts).some((v) => v.trim() !== "" && !normalizeMoneyInput(v));
  const tooMuch = deductions.some((d) => cmpMoney(d.amount, d.reserved) > 0);
  const missing = !!reserve && cmpMoney(sumMoney(deductions.map((d) => d.amount)), reserve.eaten) < 0;
  const ready = !reserve || way === "short" || (way === "deduct" && !typedWrong && !tooMuch && !missing);

  const answer = (): MoneyAnswer => ({
    ...(negative ? { acceptNegativeBalance: true as const } : {}),
    ...(way === "short" ? { acceptReserveShortfall: true as const } : {}),
    ...(way === "deduct" ? { goalDeductions: deductions.filter((d) => cmpMoney(d.amount, "0.00") > 0).map(({ goalId, amount }) => ({ goalId, amount })) } : {}),
  });

  const negativeText = negative ? `«${negative.accountName}» tiene ${soles(negative.balance)} y quedaría en ${soles(negative.balanceAfter)}.` : null;
  const reserveText = reserve ? `Usarías ${soles(reserve.eaten)} que apartaste para ${only ? `la meta «${only.name}»` : "tus metas"}.` : null;
  const body = { color: colors.textSecondary, fontSize: 13, fontFamily: "Asap", lineHeight: 18 } as const;

  return (
    <EVADialog
      spec={{
        kind: "confirm",
        title: negative ? "La cuenta quedaría en negativo" : "Es dinero de tus metas",
        message: [negativeText, reserveText, reserve ? null : "¿Lo registras igual?"].filter(Boolean).join(" "),
        confirmLabel: "Registrar igual",
      }}
      confirmDisabled={!ready}
      onResult={(ok) => onAnswer(ok ? answer() : null)}
    >
      {reserve && (
        <>
          <Choice<Way> label="¿Qué hacemos con lo apartado?" value={way} onChange={setWay} options={[
            { id: "deduct", label: only ? "Descontarlo de la meta" : "Descontarlo de las metas", hint: "Tendrás menos apartado" },
            { id: "short", label: "No tocar lo apartado", hint: only ? "La meta quedará con un faltante" : "Las metas quedarán con un faltante" },
          ]} />
          {way === "deduct" && !only && (
            <>
              {reserve.goals.map((g) => (
                <MoneyField key={g.goalId} label={`${g.name} · apartado ${formatSoles(g.reserved)}`} value={amounts[g.goalId] ?? ""} onChange={(v) => setAmounts((a) => ({ ...a, [g.goalId]: v }))} />
              ))}
              {(missing || tooMuch) && (
                <Text accessibilityRole="alert" style={[body, { color: colors.expenseStrong }]}>
                  {tooMuch ? "Una meta no tiene tanto apartado en esta cuenta." : `En total debe sumar al menos ${formatSoles(reserve.eaten)}.`}
                </Text>
              )}
            </>
          )}
        </>
      )}
    </EVADialog>
  );
}
