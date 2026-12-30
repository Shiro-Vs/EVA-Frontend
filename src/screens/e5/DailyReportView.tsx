import React, { useMemo } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api } from "../../api/client";
import type { Category, OperationItem } from "../../api/types";
import { EditorialHeaderCard } from "../../components/v1/EditorialHeaderCard";
import { Empty, ErrorBox } from "../../components/v1/ui";
import { resolveCategoryVisual } from "../../constants/categories";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync } from "../../hooks/useAsync";
import { useFocusReload } from "../../hooks/useFocusReload";
import { humanDate, shiftIsoDays } from "../../utils/dates";
import { cmpMoney, formatSoles } from "../../utils/money";
import { collectOperations } from "../../utils/operationPages";
import { SkeletonList } from "../../components/common/Skeleton";

const WEEKDAY = ["D", "L", "M", "X", "J", "V", "S"];
const KIND_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  income: "arrow-down-circle-outline",
  expense: "arrow-up-circle-outline",
  transfer: "swap-horizontal-outline",
  adjustment: "construct-outline",
  reversal: "refresh-outline",
  opening: "flag-outline",
};
const KIND_LABEL: Record<string, string> = {
  income: "Ingreso",
  expense: "Gasto",
  transfer: "Transferencia",
  adjustment: "Ajuste",
  reversal: "Reversión",
  opening: "Saldo inicial",
};
const LEGACY_REV_RE = /^Reversión de [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toCents(amount: string): bigint {
  const clean = amount.replace(",", "").trim();
  const neg = clean.startsWith("-");
  const abs = neg ? clean.slice(1) : clean;
  const [whole = "0", frac = "00"] = abs.split(".");
  const c = BigInt(whole || "0") * 100n + BigInt((frac + "00").slice(0, 2));
  return neg ? -c : c;
}

function fromCents(cents: bigint): string {
  const neg = cents < 0n;
  const abs = neg ? -cents : cents;
  const s = abs.toString().padStart(3, "0");
  return `${neg ? "-" : ""}${s.slice(0, -2)}.${s.slice(-2)}`;
}

function dayTitle(iso: string, today: string): string {
  if (iso === today) return "Hoy";
  if (iso === shiftIsoDays(today, -1)) return "Ayer";
  return humanDate(iso);
}

const NO_ITEMS: OperationItem[] = [];

/** Vista de Resumen diario: totales del día, tendencia de 7 días, categorías y movimientos del día. */
export function DailyReportView({
  date,
  today,
  onChangeDate,
  refreshKey,
}: {
  date: string;
  today: string;
  onChangeDate: (next: string) => void;
  refreshKey: number;
}) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const fromDate = shiftIsoDays(date, -6);

  const opsQ = useAsync(
    async () => ({ of: date, items: (await collectOperations({ from: fromDate, to: date }, 200, 25)).items }),
    [fromDate, date, refreshKey],
    { cached: true },
  );
  const catsQ = useAsync(() => api.categories().catch(() => [] as Category[]), [refreshKey], { cached: true });
  useFocusReload(opsQ.reload);

  const catVisualById = useMemo(() => {
    const map = new Map<string, { icon: string; color: string }>();
    for (const r of catsQ.data ?? []) {
      map.set(r.id, resolveCategoryVisual(r, null, colors.primary, colors));
      for (const k of r.children ?? []) {
        map.set(k.id, resolveCategoryVisual(k, r, colors.primary, colors));
      }
    }
    return map;
  }, [catsQ.data, colors]);

  // Lo de otro día no se usa: mostraría ceros o importes que no son del día elegido.
  const ready = opsQ.data?.of === date;
  const allItems = ready ? opsQ.data!.items : NO_ITEMS;

  const { dayItems, income, expense, net, byCategory, weekBars, weekAvg } = useMemo(() => {
    const byDate = new Map<string, OperationItem[]>();
    for (const o of allItems) {
      const arr = byDate.get(o.occurredOn) ?? [];
      arr.push(o);
      byDate.set(o.occurredOn, arr);
    }

    const selected = byDate.get(date) ?? [];
    let incCents = 0n;
    let expCents = 0n;
    const catMap = new Map<string, { id: string | null; name: string; cents: bigint; count: number }>();

    for (const o of selected) {
      if (o.status !== "confirmed") continue;
      const absC = toCents(o.amount.replace("-", ""));
      if (o.kind === "income") incCents += absC;
      else if (o.kind === "expense") {
        expCents += absC;
        const key = o.category?.id ?? "__none__";
        const label = o.category?.name ?? "Sin categoría";
        const cur = catMap.get(key) ?? { id: o.category?.id ?? null, name: label, cents: 0n, count: 0 };
        cur.cents += absC;
        cur.count += 1;
        catMap.set(key, cur);
      }
    }

    const catList = [...catMap.values()]
      .sort((a, b) => (a.cents === b.cents ? 0 : a.cents > b.cents ? -1 : 1))
      .map((v) => ({
        id: v.id,
        name: v.name,
        amount: fromCents(v.cents),
        count: v.count,
        percent: expCents > 0n ? Math.round(Number((v.cents * 100n) / expCents)) : 0,
      }));

    // 7 barras terminando en `date`
    const bars: Array<{ iso: string; dow: string; dayNum: string; cents: bigint }> = [];
    let sumWeekExp = 0n;
    for (let i = -6; i <= 0; i++) {
      const iso = shiftIsoDays(date, i);
      const dObj = new Date(`${iso}T00:00:00Z`);
      const list = byDate.get(iso) ?? [];
      let exp = 0n;
      for (const o of list) {
        if (o.status === "confirmed" && o.kind === "expense") {
          exp += toCents(o.amount.replace("-", ""));
        }
      }
      sumWeekExp += exp;
      bars.push({
        iso,
        dow: WEEKDAY[dObj.getUTCDay()] ?? "",
        dayNum: iso.slice(8, 10).replace(/^0/, ""),
        cents: exp,
      });
    }

    return {
      dayItems: selected,
      income: fromCents(incCents),
      expense: fromCents(expCents),
      net: fromCents(incCents - expCents),
      byCategory: catList,
      weekBars: bars,
      weekAvg: fromCents(sumWeekExp / 7n),
    };
  }, [allItems, date]);

  const canNext = date < today;
  const netCmp = cmpMoney(net, "0.00");
  const maxBarCents = weekBars.reduce((m, b) => (b.cents > m ? b.cents : m), 0n);
  const palette = colors.chart;

  return (
    <View style={{ gap: 14 }}>
      {/* Selector de día limpio sin bordes */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 2 }}>
        <TouchableOpacity
          onPress={() => onChangeDate(shiftIsoDays(date, -1))}
          accessibilityRole="button"
          accessibilityLabel="Día anterior"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: `${colors.text}0A` }}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={{ alignItems: "center" }}>
          <Text style={{ color: colors.text, fontSize: 19, fontFamily: "AsapBold" }}>{dayTitle(date, today)}</Text>
          {(date === today || date === shiftIsoDays(today, -1)) && (
            <Text style={{ color: colors.textSecondary, fontSize: 11.5, fontFamily: "Asap" }}>{humanDate(date)}</Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => { if (canNext) onChangeDate(shiftIsoDays(date, 1)); }}
          disabled={!canNext}
          accessibilityRole="button"
          accessibilityLabel="Día siguiente"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: `${colors.text}0A`, opacity: canNext ? 1 : 0.25 }}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      {!ready && !opsQ.error ? (
        <SkeletonList />
      ) : opsQ.error ? (
        <ErrorBox message={opsQ.error} onRetry={opsQ.reload} />
      ) : (
        <>
          {/* Tarjeta editorial del día */}
          <EditorialHeaderCard style={{ gap: 12 }}>
            <View style={{ gap: 2 }}>
              <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "AsapMedium" }}>
                Balance del día
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  color: netCmp > 0 ? colors.incomeStrong : netCmp < 0 ? colors.expenseStrong : colors.text,
                  fontSize: 32,
                  fontFamily: "AsapBold",
                  fontVariant: ["tabular-nums"],
                  letterSpacing: -0.5,
                }}
              >
                {netCmp > 0 ? `+${formatSoles(net)}` : formatSoles(net)}
              </Text>
            </View>
            <View style={{ flexDirection: "row", paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Ionicons name="arrow-down" size={11} color={colors.incomeStrong} />
                  <Text style={{ color: colors.textSecondary, fontSize: 11.5, fontFamily: "AsapMedium" }}>Ingresos</Text>
                </View>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.incomeStrong, fontSize: 17, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                  {formatSoles(income)}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 2, paddingLeft: 14, borderLeftWidth: 1, borderLeftColor: colors.border }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Ionicons name="arrow-up" size={11} color={colors.expenseStrong} />
                  <Text style={{ color: colors.textSecondary, fontSize: 11.5, fontFamily: "AsapMedium" }}>Gastos</Text>
                </View>
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.expenseStrong, fontSize: 17, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                  {formatSoles(expense)}
                </Text>
              </View>
            </View>
          </EditorialHeaderCard>

          {/* Gastos de los últimos 7 días (barras interactivas) */}
          <View style={{ gap: 10, paddingVertical: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
              <Text style={{ color: colors.text, fontSize: 15, fontFamily: "AsapBold" }}>Gastos últimos 7 días</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "AsapMedium", fontVariant: ["tabular-nums"] }}>
                Prom. {formatSoles(weekAvg)}/día
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 92, gap: 6, paddingTop: 10 }}>
              {weekBars.map((b) => {
                const selected = b.iso === date;
                const ratio = maxBarCents > 0n ? Number((b.cents * 100n) / maxBarCents) / 100 : 0;
                const h = b.cents > 0n ? Math.max(8, Math.round(ratio * 56)) : 4;
                return (
                  <TouchableOpacity
                    key={b.iso}
                    onPress={() => onChangeDate(b.iso)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`${humanDate(b.iso)}: ${formatSoles(fromCents(b.cents))}`}
                    style={{ flex: 1, alignItems: "center", gap: 5 }}
                  >
                    <View
                      style={{
                        width: "70%",
                        maxWidth: 26,
                        height: h,
                        borderRadius: 6,
                        backgroundColor: selected
                          ? colors.primary
                          : b.cents > 0n
                            ? `${colors.primary}45`
                            : `${colors.text}14`,
                      }}
                    />
                    <Text style={{ color: selected ? colors.primary : colors.textSecondary, fontSize: 11, fontFamily: selected ? "AsapBold" : "AsapMedium" }}>
                      {b.dow}
                    </Text>
                    <Text style={{ color: selected ? colors.text : colors.muted, fontSize: 10, fontFamily: selected ? "AsapBold" : "Asap", marginTop: -3 }}>
                      {b.dayNum}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Desglose por categoría del día */}
          {byCategory.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={{ color: colors.text, fontSize: 15, fontFamily: "AsapBold" }}>En qué gastaste</Text>
              {byCategory.map((c, idx) => {
                const vis = c.id ? catVisualById.get(c.id) : null;
                const barColor = vis?.color ?? palette[idx % palette.length]!;
                return (
                  <View key={c.id ?? c.name} style={{ gap: 5 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      {vis && <Ionicons name={vis.icon as never} size={18} color={vis.color} />}
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 13.5, fontFamily: "AsapSemiBold" }}>{c.name}</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 11, fontFamily: "Asap" }}>
                          {c.count} {c.count === 1 ? "movimiento" : "movimientos"} · {c.percent}%
                        </Text>
                      </View>
                      <Text style={{ color: colors.text, fontSize: 14, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                        {formatSoles(c.amount)}
                      </Text>
                    </View>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" }}>
                      <View style={{ height: "100%", width: `${Math.max(3, Math.min(100, c.percent))}%`, borderRadius: 3, backgroundColor: barColor }} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Lista abierta de movimientos del día */}
          <View style={{ gap: 4 }}>
            <Text style={{ color: colors.text, fontSize: 15, fontFamily: "AsapBold" }}>
              Movimientos del día {dayItems.length > 0 ? `(${dayItems.length})` : ""}
            </Text>
            {dayItems.length === 0 ? (
              <Empty
                icon="sunny-outline"
                title="Sin movimientos este día"
                text="No registraste ingresos, gastos ni transferencias en esta fecha."
              />
            ) : (
              <View>
                {dayItems.map((o, i) => {
                  const reversed = o.status === "reversed";
                  const isTransfer = o.kind === "transfer";
                  const isIncome = o.kind === "income";
                  const isExpense = o.kind === "expense";
                  const iconColor = isTransfer ? colors.primary : isIncome ? colors.incomeStrong : isExpense ? colors.expenseStrong : colors.textSecondary;
                  const amountColor = isTransfer ? colors.primary : isIncome ? colors.incomeStrong : isExpense ? colors.expenseStrong : colors.text;
                  const absAmt = o.amount.replace("-", "");
                  const sign = isTransfer ? "" : isIncome ? "+" : isExpense ? "-" : cmpMoney(o.amount, "0.00") < 0 ? "-" : "+";
                  const rawDesc = o.description?.trim() ?? "";
                  const title = !rawDesc ? (KIND_LABEL[o.kind] ?? "Movimiento") : LEGACY_REV_RE.test(rawDesc) ? "Reversión de movimiento" : rawDesc;
                  const sub = [
                    isTransfer && o.accountName && o.toAccountName ? `${o.accountName} → ${o.toAccountName}` : o.accountName,
                    o.category?.name,
                  ].filter(Boolean).join(" · ");
                  return (
                    <TouchableOpacity
                      key={o.id}
                      onPress={() => router.push(`/operation/${o.id}` as never)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        paddingVertical: 11,
                        borderTopWidth: i === 0 ? 0 : 1,
                        borderTopColor: colors.border,
                        opacity: reversed ? 0.55 : 1,
                      }}
                    >
                      <Ionicons name={KIND_ICON[o.kind] ?? "ellipse-outline"} size={21} color={iconColor} />
                      <View style={{ flex: 1, gap: 1 }}>
                        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14.5, fontFamily: "AsapBold" }}>
                          {title}{reversed ? " (revertido)" : ""}
                        </Text>
                        {sub ? <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>{sub}</Text> : null}
                      </View>
                      <Text style={{ color: amountColor, fontSize: 14.5, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                        {sign}{formatSoles(absAmt)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </>
      )}
    </View>
  );
}
