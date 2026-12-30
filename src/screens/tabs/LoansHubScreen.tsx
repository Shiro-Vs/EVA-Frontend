import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "../../api/client";
import type { BankLoanListItem, Loan } from "../../api/types";
import { EditorialHeaderCard } from "../../components/v1/EditorialHeaderCard";
import { Button, Chip, Empty, ErrorBox, Screen } from "../../components/v1/ui";
import { useModules } from "../../context/ModulesContext";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync } from "../../hooks/useAsync";
import { useFocusReload } from "../../hooks/useFocusReload";
import { useHorizontalSwipe } from "../../hooks/useHorizontalSwipe";
import { humanDate } from "../../utils/dates";
import { cmpMoney, formatSoles } from "../../utils/money";
import { SkeletonList } from "../../components/common/Skeleton";

type LoansTab = "people" | "receivables" | "bank";

function sumMoney(values: string[]): string {
  const cents = values.reduce((acc, v) => {
    const clean = v.replace(",", "").trim();
    const neg = clean.startsWith("-");
    const abs = neg ? clean.slice(1) : clean;
    const [whole = "0", frac = "00"] = abs.split(".");
    const c = BigInt(whole || "0") * 100n + BigInt((frac + "00").slice(0, 2));
    return acc + (neg ? -c : c);
  }, 0n);
  const neg = cents < 0n;
  const abs = neg ? -cents : cents;
  const s = abs.toString().padStart(3, "0");
  return `${neg ? "-" : ""}${s.slice(0, -2)}.${s.slice(-2)}`;
}

/** Pestaña principal de Préstamos: préstamos entre personas, cuentas por cobrar y préstamos bancarios. */
export default function LoansHubScreen() {
  const { colors } = useAppTheme();
  const { modules } = useModules();
  const router = useRouter();
  const [tab, setTab] = useState<LoansTab>(modules.people ? "people" : "receivables");
  const [refreshing, setRefreshing] = useState(false);
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  useEffect(() => { if (asked === "people" || asked === "receivables" || asked === "bank") setTab(asked); }, [asked]);

  const tabOrder: LoansTab[] = modules.people ? ["people", "receivables", "bank"] : ["receivables", "bank"];
  const activeTab: LoansTab = tabOrder.includes(tab) ? tab : tabOrder[0]!;

  const loansQ = useAsync(() => (modules.people ? api.loans() : Promise.resolve<Loan[]>([])), [modules.people], { cached: true });
  const recQ = useAsync(() => api.receivables(), [], { cached: true });
  const bankQ = useAsync(() => api.bankLoans(), [], { cached: true });

  const reload = useCallback(() => {
    if (modules.people) void loansQ.reload();
    void recQ.reload();
    void bankQ.reload();
  }, [modules.people, loansQ.reload, recQ.reload, bankQ.reload]);
  useFocusReload(reload);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        ...(modules.people ? [loansQ.reload()] : []),
        recQ.reload(),
        bankQ.reload(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [modules.people, loansQ.reload, recQ.reload, bankQ.reload]);

  const personLoans = loansQ.data ?? [];
  const receivables = recQ.data ?? [];
  const bankLoans = bankQ.data ?? [];

  const openLent = useMemo(
    () => personLoans.filter((l) => l.status === "open" && l.direction !== "borrowed"),
    [personLoans],
  );
  const openBorrowed = useMemo(
    () => personLoans.filter((l) => l.status === "open" && l.direction === "borrowed"),
    [personLoans],
  );
  const openReceivables = useMemo(
    () => receivables.filter((r) => r.status === "open"),
    [receivables],
  );
  const activeBank = useMemo(
    () => bankLoans.filter((b) => b.status === "active"),
    [bankLoans],
  );

  const totalToReceive = useMemo(
    () => sumMoney([...openLent.map((l) => l.pending), ...openReceivables.map((r) => r.pending)]),
    [openLent, openReceivables],
  );
  const totalOwed = useMemo(
    () => sumMoney([...openBorrowed.map((l) => l.pending), ...activeBank.map((b) => b.remainingScheduled)]),
    [openBorrowed, activeBank],
  );

  const loading = (modules.people && loansQ.loading && !loansQ.data) || (recQ.loading && !recQ.data) || (bankQ.loading && !bankQ.data);
  const error = (modules.people ? loansQ.error : null) ?? recQ.error ?? bankQ.error;

  const newRoute = activeTab === "bank" ? "/bank-loans/new" : activeTab === "receivables" ? "/receivables/new" : "/loans/new";

  const swipeHandlers = useHorizontalSwipe({
    onSwipeLeft: () => {
      const idx = tabOrder.indexOf(activeTab);
      if (idx < tabOrder.length - 1) setTab(tabOrder[idx + 1]!);
    },
    onSwipeRight: () => {
      const idx = tabOrder.indexOf(activeTab);
      if (idx > 0) setTab(tabOrder[idx - 1]!);
    },
  });

  const tabItems: Array<{ id: LoansTab; label: string }> = [
    ...(modules.people ? [{ id: "people" as const, label: "Personas" }] : []),
    { id: "receivables", label: "Por cobrar" },
    { id: "bank", label: "Bancarios" },
  ];

  const receiveCount = openLent.length + openReceivables.length;

  return (
    <Screen
      title="Préstamos"
      back={false}
      refreshing={refreshing}
      onRefresh={onRefresh}
      panHandlers={swipeHandlers}
      right={<Button title="Nuevo" icon="add" size="compact" onPress={() => router.push(newRoute as never)} />}
    >
      {/* Resumen superior editorial sin borde */}
      <EditorialHeaderCard style={{ flexDirection: "row" }}>
        <View style={{ flex: 1, gap: 2, paddingRight: 12 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "AsapMedium" }}>
            Te deben
          </Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: cmpMoney(totalToReceive, "0.00") > 0 ? colors.incomeStrong : colors.text, fontSize: 25, fontFamily: "AsapBold", fontVariant: ["tabular-nums"], letterSpacing: -0.4 }}>
            {formatSoles(totalToReceive)}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 11.5, fontFamily: "Asap" }}>
            {receiveCount} {receiveCount === 1 ? "pendiente" : "pendientes"}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2, paddingLeft: 14, borderLeftWidth: 1, borderLeftColor: colors.border }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "AsapMedium" }}>
            Debes
          </Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text, fontSize: 25, fontFamily: "AsapBold", fontVariant: ["tabular-nums"], letterSpacing: -0.4 }}>
            {formatSoles(totalOwed)}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 11.5, fontFamily: "Asap" }}>
            {openBorrowed.length + activeBank.length} {openBorrowed.length + activeBank.length === 1 ? "activo" : "activos"}
          </Text>
        </View>
      </EditorialHeaderCard>

      {/* Acceso rápido a Personas (solo si Personas está activo) */}
      {modules.people && (
        <TouchableOpacity
          onPress={() => router.push("/contacts" as never)}
          activeOpacity={0.75}
          accessibilityRole="button"
          style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 }}
        >
          <Ionicons name="people-outline" size={20} color={colors.textSecondary} />
          <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 14, fontFamily: "AsapSemiBold" }}>Contactos</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </TouchableOpacity>
      )}

      {/* Sub-pestañas: Personas | Por cobrar | Bancarios */}
      <View style={{ flexDirection: "row", gap: 6, backgroundColor: `${colors.text}12`, borderRadius: 16, padding: 4 }}>
        {tabItems.map((t) => {
          const on = activeTab === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              onPress={() => setTab(t.id)}
              activeOpacity={0.75}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: "center", backgroundColor: on ? colors.background : "transparent" }}
            >
              <Text numberOfLines={1} style={{ color: on ? colors.primary : colors.textSecondary, fontSize: 13, fontFamily: on ? "AsapBold" : "AsapMedium" }}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <SkeletonList />
      ) : error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : activeTab === "people" ? (
        personLoans.length === 0 ? (
          <Empty
            icon="swap-horizontal-outline"
            title="Sin préstamos entre personas"
            text="Registra dinero que prestaste o que te prestaron para llevar sus cuotas y saldos al día."
            action={<Button title="Nuevo préstamo" icon="add" onPress={() => router.push("/loans/new" as never)} />}
          />
        ) : (
          <View>
            {personLoans.map((l, i) => {
              const isBorrowed = l.direction === "borrowed";
              const dirLabel = isBorrowed ? "Te prestó" : "Le prestaste";
              const dirColor = isBorrowed ? colors.expenseStrong : colors.incomeStrong;
              return (
                <TouchableOpacity
                  key={l.id}
                  onPress={() => router.push(`/loan/${l.id}` as never)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
                >
                  <Ionicons name={isBorrowed ? "arrow-down-circle-outline" : "arrow-up-circle-outline"} size={23} color={dirColor} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontFamily: "AsapBold" }}>{l.contactName}</Text>
                    <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>
                      {dirLabel} · desde {humanDate(l.openedOn)} · capital {formatSoles(l.principal)}
                    </Text>
                    {l.note ? (
                      <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "AsapItalic" }}>
                        {l.note}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 3 }}>
                    <Chip
                      status={l.status === "open" ? "partial" : l.status === "cancelled" ? "converted" : "paid"}
                      label={l.status === "open" ? "Abierto" : l.status === "cancelled" ? "Anulado" : "Cerrado"}
                    />
                    <Text style={{ color: cmpMoney(l.pending, "0.00") > 0 ? dirColor : colors.textSecondary, fontSize: 13.5, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                      {formatSoles(l.pending)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )
      ) : activeTab === "receivables" ? (
        receivables.length === 0 ? (
          <Empty
            icon="wallet-outline"
            title="Sin cuentas por cobrar"
            text="Anota trabajos hechos hoy o ventas que te pagarán después. No afecta tu saldo hasta que te paguen."
            action={<Button title="Nueva cuenta por cobrar" icon="add" onPress={() => router.push("/receivables/new" as never)} />}
          />
        ) : (
          <View>
            {receivables.map((r, i) => (
              <TouchableOpacity
                key={r.id}
                onPress={() => router.push(`/receivable/${r.id}` as never)}
                activeOpacity={0.75}
                accessibilityRole="button"
                style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border, opacity: r.status === "cancelled" ? 0.55 : 1 }}
              >
                <Ionicons
                  name={r.status === "paid" ? "checkmark-circle-outline" : "cash-outline"}
                  size={22}
                  color={r.status === "paid" ? colors.incomeStrong : r.overdue ? colors.expenseStrong : colors.primary}
                />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontFamily: "AsapBold" }}>{r.concept}</Text>
                  <Text numberOfLines={1} style={{ color: r.overdue ? colors.expenseStrong : colors.textSecondary, fontSize: 12, fontFamily: r.overdue ? "AsapSemiBold" : "Asap" }}>
                    {r.counterpartyName}{r.dueDate ? ` · cobra ${humanDate(r.dueDate)}` : ` · ${humanDate(r.earnedOn)}`}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 3 }}>
                  <Chip
                    status={r.status === "paid" ? "paid" : r.status === "cancelled" ? "converted" : r.overdue ? "overdue" : "partial"}
                    label={r.status === "paid" ? "Cobrado" : r.status === "cancelled" ? "Anulado" : r.overdue ? "Vencido" : "Pendiente"}
                  />
                  <Text style={{ color: r.status === "open" ? colors.incomeStrong : colors.textSecondary, fontSize: 13.5, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                    {formatSoles(r.status === "open" ? r.pending : r.amount)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )
      ) : bankLoans.length === 0 ? (
        <Empty
          icon="business-outline"
          title="Sin préstamos bancarios"
          text="Registra tus préstamos de banco o financieras para controlar cuotas y vencimientos."
          action={<Button title="Nuevo préstamo bancario" icon="add" onPress={() => router.push("/bank-loans/new" as never)} />}
        />
      ) : (
        <View>
          {bankLoans.map((b: BankLoanListItem, i: number) => (
            <TouchableOpacity
              key={b.id}
              onPress={() => router.push(`/bank-loan/${b.id}` as never)}
              activeOpacity={0.75}
              accessibilityRole="button"
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
            >
              <Ionicons name="business-outline" size={22} color={b.status === "active" ? colors.primary : colors.muted} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text numberOfLines={1} style={{ color: colors.text, fontSize: 15, fontFamily: "AsapBold" }}>{b.name}</Text>
                <Text numberOfLines={1} style={{ color: b.overdue > 0 ? colors.expenseStrong : colors.textSecondary, fontSize: 12, fontFamily: b.overdue > 0 ? "AsapSemiBold" : "Asap" }}>
                  {b.status === "closed"
                    ? "Cerrado"
                    : b.nextDue
                      ? `Cuota ${b.nextDue.number} · vence ${humanDate(b.nextDue.dueDate)}${b.overdue > 0 ? ` · ${b.overdue} vencida${b.overdue === 1 ? "" : "s"}` : ""}`
                      : b.entity ?? "Activo"}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 3 }}>
                <Chip status={b.status === "closed" ? "paid" : b.overdue > 0 ? "overdue" : "partial"} label={b.status === "closed" ? "Cerrado" : b.overdue > 0 ? "Vencido" : "Activo"} />
                <Text style={{ color: colors.text, fontSize: 13.5, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                  {formatSoles(b.remainingScheduled)}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </Screen>
  );
}
