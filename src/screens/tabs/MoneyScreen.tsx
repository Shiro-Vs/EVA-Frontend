import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api, errorMessage } from "../../api/client";
import type { Account, OperationItem } from "../../api/types";
import { EditorialHeaderCard } from "../../components/v1/EditorialHeaderCard";
import { ReorderableBankCards } from "../../components/v1/ReorderableBankCards";
import { Button, Chip, Empty, ErrorBox, Screen, Txt } from "../../components/v1/ui";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync } from "../../hooks/useAsync";
import { useFocusReload } from "../../hooks/useFocusReload";
import { applyAccountOrder, loadAccountOrder, saveAccountOrder } from "../../utils/accountOrder";
import { humanDate, todayLocalIso } from "../../utils/dates";
import { getDismissedUncategorized } from "../../utils/dismissedUncategorized";
import { cmpMoney, formatSoles } from "../../utils/money";
import { SkeletonList } from "../../components/common/Skeleton";
import { dateFilterLabel, dateRange, NO_DATES } from "../../utils/movementFilters";
import { ActiveFilters, MovementFilterPanel, type MovementFilterValues } from "./MovementFilters";
import FreshHighlight from "../../components/common/FreshHighlight";

const HIDE_KEY = "eva_hide_balances";
const HIDE_CARD_TIP_KEY = "eva_hide_card_tip_date";
const MASK = "S/ ••••";
const KINDS: Array<[string | undefined, string]> = [[undefined, "Todos"], ["income", "Ingresos"], ["expense", "Gastos"], ["transfer", "Transferencias"]];
const PAGE = 15;
const CARD_GAP = 12;
const NO_FILTERS: MovementFilterValues = { accountId: null, categoryId: null, dates: NO_DATES };

type CardAdvisorResult = {
  best: { accountId: string; name: string; cutoffDate: string; dueDate: string; daysToPay: number } | null;
  cards: Array<{ accountId: string }>;
};

function dateGroupLabel(iso: string, today: string): string {
  if (iso === today) return "Hoy";
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  if (iso === d.toISOString().slice(0, 10)) return "Ayer";
  return humanDate(iso);
}

/** Pestaña Dinero: tu saldo, tus cuentas, avisos inteligentes y tus movimientos con búsqueda y agrupación por fecha. */
export default function MoneyScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const cardW = Math.min(224, Math.round(useWindowDimensions().width * 0.56));
  const cardH = Math.round(cardW / 1.586);
  const accounts = useAsync(() => api.accounts(), [], { cached: true });
  const summary = useAsync(() => api.summary(), [], { cached: true });
  const uncategorized = useAsync(() => api.operations({ uncategorized: "true", limit: 20 }).catch(() => null), [], { cached: true });
  const [kind, setKind] = useState<string | undefined>(undefined);
  const [filters, setFilters] = useState<MovementFilterValues>(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [hidden, setHidden] = useState(false);
  /** Páginas siguientes, atadas a la primera página de la que salieron: si esta cambia (filtro, recarga), dejan de valer. */
  const [extra, setExtra] = useState<{ base: object; items: OperationItem[]; cursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dismissedUncat, setDismissedUncat] = useState<Set<string>>(new Set());
  const [tipDismissedToday, setTipDismissedToday] = useState(false);
  const [accountOrder, setAccountOrder] = useState<string[]>([]);
  const [draggingCards, setDraggingCards] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    AsyncStorage.getItem(HIDE_KEY).then((v) => setHidden(v === "1")).catch(() => {});
    getDismissedUncategorized().then(setDismissedUncat).catch(() => {});
    AsyncStorage.getItem(HIDE_CARD_TIP_KEY).then((v) => setTipDismissedToday(v === todayLocalIso())).catch(() => {});
    loadAccountOrder().then(setAccountOrder).catch(() => {});
  }, []);

  const dismissCardTip = () => {
    setTipDismissedToday(true);
    void AsyncStorage.setItem(HIDE_CARD_TIP_KEY, todayLocalIso()).catch(() => {});
  };

  const toggleHidden = () => {
    setHidden((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(HIDE_KEY, next ? "1" : "0").catch(() => {});
      return next;
    });
  };

  const list = useMemo(
    () => applyAccountOrder((accounts.data ?? []).filter((a) => a.status === "active"), accountOrder),
    [accounts.data, accountOrder],
  );
  const handleReorderAccounts = useCallback((nextAccounts: Account[]) => {
    const ids = nextAccounts.map((a) => a.id);
    setAccountOrder(ids);
    void saveAccountOrder(ids);
  }, []);
  const archived = useMemo(() => (accounts.data ?? []).filter((a) => a.status === "archived"), [accounts.data]);
  const creditCount = useMemo(() => list.filter((a) => a.type === "credit").length, [list]);
  const advisor = useAsync(
    async () => (creditCount >= 2 ? ((await api.cardAdvisor().catch(() => null)) as CardAdvisorResult | null) : null),
    [creditCount],
  );

  const today = todayLocalIso();
  // Las transferencias no llevan categoría: ahí ese filtro no se aplica.
  const categoryId = kind === "transfer" ? null : filters.categoryId;
  const query = { limit: PAGE, kind, accountId: filters.accountId ?? undefined, categoryId: categoryId ?? undefined, ...dateRange(filters.dates, today), q: debouncedSearch || undefined };
  const ops = useAsync(() => api.operations(query), [JSON.stringify(query)], { cached: true });
  const categories = useAsync(async () => (categoryId ? api.categories("active") : null), [!!categoryId], { cached: true }); // solo para el nombre del filtro
  const more = extra && extra.base === ops.data ? extra : null;
  const cursor = more ? more.cursor : ops.data?.nextCursor ?? null;
  useEffect(() => { setMoreError(null); }, [ops.data]);

  const reload = useCallback(() => {
    void accounts.reload();
    void summary.reload();
    void ops.reload();
    void uncategorized.reload();
    void advisor.reload();
    AsyncStorage.getItem(HIDE_KEY).then((v) => setHidden(v === "1")).catch(() => {});
    getDismissedUncategorized().then(setDismissedUncat).catch(() => {});
  }, [accounts.reload, summary.reload, ops.reload, uncategorized.reload, advisor.reload]);
  useFocusReload(reload);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([accounts.reload(), summary.reload(), ops.reload(), uncategorized.reload(), advisor.reload()]);
    } finally {
      setRefreshing(false);
    }
  }, [accounts.reload, summary.reload, ops.reload, uncategorized.reload, advisor.reload]);

  const loadMore = async () => {
    const base = ops.data;
    if (!base || !cursor || loadingMore) return;
    setLoadingMore(true); setMoreError(null);
    try {
      const r = await api.operations({ ...query, cursor });
      setExtra((x) => ({ base, items: [...(x?.base === base ? x.items : []), ...r.items], cursor: r.nextCursor }));
    } catch (e) { setMoreError(errorMessage(e)); }
    finally { setLoadingMore(false); }
  };

  const [showArchived, setShowArchived] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const s = summary.data;
  const excludedCount = list.filter((a) => a.excludeFromTotal).length;
  const includedCount = s ? s.balance.accounts : list.length - excludedCount;
  const items = useMemo(() => [...(ops.data?.items ?? []), ...(more?.items ?? [])], [ops.data, more]);
  const accountById = useMemo(() => new Map((accounts.data ?? []).map((a) => [a.id, a.name])), [accounts.data]);
  const patchFilters = (patch: Partial<MovementFilterValues>) => setFilters((f) => ({ ...f, ...patch }));
  const dateLabel = dateFilterLabel(filters.dates, today);
  const activeFilters = [
    ...(filters.accountId ? [{ key: "account", label: accountById.get(filters.accountId) ?? "Cuenta", onRemove: () => patchFilters({ accountId: null }) }] : []),
    ...(categoryId ? [{ key: "category", label: (categories.data ?? []).flatMap((c) => [c, ...(c.children ?? [])]).find((c) => c.id === categoryId)?.name ?? "Categoría", onRemove: () => patchFilters({ categoryId: null }) }] : []),
    ...(dateLabel ? [{ key: "date", label: dateLabel, onRemove: () => patchFilters({ dates: NO_DATES }) }] : []),
  ];
  const filtered = activeFilters.length > 0;

  const grouped = useMemo(() => {
    const out: Array<{ date: string; label: string; netCents: bigint; ops: OperationItem[] }> = [];
    const parseC = (v: string) => {
      const clean = v.replace(",", "").trim();
      const neg = clean.startsWith("-");
      const abs = neg ? clean.slice(1) : clean;
      const [w = "0", f = "00"] = abs.split(".");
      const c = BigInt(w || "0") * 100n + BigInt((f + "00").slice(0, 2));
      return neg ? -c : c;
    };
    for (const op of items) {
      let grp = out[out.length - 1];
      if (!grp || grp.date !== op.occurredOn) {
        grp = { date: op.occurredOn, label: dateGroupLabel(op.occurredOn, today), netCents: 0n, ops: [] };
        out.push(grp);
      }
      grp.ops.push(op);
      if (op.status === "confirmed") {
        const abs = parseC(op.amount.replace("-", ""));
        if (op.kind === "income") grp.netCents += abs;
        else if (op.kind === "expense") grp.netCents -= abs;
      }
    }
    return out;
  }, [items, today]);

  const visibleUncat = useMemo(
    () => (uncategorized.data?.items ?? []).filter((o) => !dismissedUncat.has(o.id)),
    [uncategorized.data?.items, dismissedUncat],
  );
  const uncatCount = visibleUncat.length;
  const uncatHasMore = !!uncategorized.data?.nextCursor && uncatCount > 0;
  const bestCard = advisor.data?.cards && advisor.data.cards.length >= 2 && !tipDismissedToday ? advisor.data.best : null;

  return (
    <Screen title="Dinero" back={false} scrollEnabled={!draggingCards} refreshing={refreshing} onRefresh={onRefresh} right={<Button title="Cuenta" icon="add" size="compact" onPress={() => router.push("/account/new" as never)} />}>
      <EditorialHeaderCard style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "AsapMedium" }}>
            Saldo total · {includedCount} {includedCount === 1 ? "cuenta" : "cuentas"}{excludedCount > 0 ? ` (${excludedCount} excluida${excludedCount === 1 ? "" : "s"})` : ""}
          </Text>
          <TouchableOpacity
            onPress={toggleHidden}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Mostrar saldos" : "Ocultar saldos"}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ width: 32, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name={hidden ? "eye-off-outline" : "eye-outline"} size={20} color={hidden ? colors.primary : colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.text, fontSize: 34, fontFamily: "AsapBold", fontVariant: ["tabular-nums"], letterSpacing: -0.5 }}>
          {hidden ? MASK : s ? formatSoles(s.balance.net) : "…"}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>
          Deuda de tarjetas ya descontada
        </Text>
        {s?.creditLines && s.creditLines.cards > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Ionicons name="card-outline" size={14} color={colors.textSecondary} />
              <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "AsapMedium" }}>Línea de crédito disponible</Text>
            </View>
            <Text style={{ color: colors.text, fontSize: 14, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
              {hidden ? MASK : formatSoles(s.creditLines.available)}
            </Text>
          </View>
        )}
      </EditorialHeaderCard>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontFamily: "AsapBold" }}>Mis cuentas</Text>
          {list.length > 1 && (
            <Text style={{ color: draggingCards ? colors.primary : colors.muted, fontSize: 11.5, fontFamily: draggingCards ? "AsapBold" : "Asap" }}>
              {draggingCards ? "Desliza para acomodar…" : "Mantén y arrastra"}
            </Text>
          )}
        </View>
        {bestCard && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingVertical: 4,
            }}
          >
            <TouchableOpacity
              onPress={() => router.push(`/account/${bestCard.accountId}/card` as never)}
              activeOpacity={0.75}
              accessibilityRole="button"
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 7 }}
            >
              <Ionicons name="card-outline" size={16} color={colors.textSecondary} />
              <Text numberOfLines={1} style={{ flex: 1, color: colors.textSecondary, fontSize: 13, fontFamily: "Asap" }}>
                Hoy te conviene <Text style={{ color: colors.text, fontFamily: "AsapSemiBold" }}>{bestCard.name}</Text>: {bestCard.daysToPay} días de plazo
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={dismissCardTip}
              accessibilityRole="button"
              accessibilityLabel="Ocultar sugerencia por hoy"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="close" size={15} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )}
      </View>
      {accounts.loading && !accounts.data ? <SkeletonList /> : accounts.error ? <ErrorBox message={accounts.error} onRetry={accounts.reload} /> : list.length === 0 ? (
        <Empty icon="wallet-outline" title="Aún no tienes cuentas" text="Crea tu primera cuenta con su saldo actual. No cuenta como ingreso del mes." action={<Button title="Crear cuenta" icon="add" onPress={() => router.push("/account/new" as never)} />} />
      ) : (
        <ReorderableBankCards
          accounts={list}
          cardW={cardW}
          cardH={cardH}
          gap={CARD_GAP}
          hidden={hidden}
          onPressAccount={(id) => router.push(`/account/${id}` as never)}
          onPressNew={() => router.push("/account/new" as never)}
          onReorder={handleReorderAccounts}
          onDragStateChange={setDraggingCards}
        />
      )}

      {archived.length > 0 && (
        <View style={{ gap: 8 }}>
          <TouchableOpacity onPress={() => setShowArchived((v) => !v)} accessibilityRole="button" hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Ionicons name={showArchived ? "chevron-up" : "archive-outline"} size={15} color={colors.textSecondary} />
            <Txt size={12} muted bold>{showArchived ? "Ocultar cuentas archivadas" : `Ver cuentas archivadas (${archived.length})`}</Txt>
          </TouchableOpacity>
          {showArchived && archived.map((a) => (
            <TouchableOpacity key={a.id} onPress={() => router.push(`/account/${a.id}/edit` as never)} activeOpacity={0.75} accessibilityRole="button"
              style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.card }}>
              <View style={{ flex: 1 }}>
                <Txt bold size={14} numberOfLines={1}>{a.name}</Txt>
                <Txt size={12} muted>{hidden ? MASK : formatSoles(a.balance)} · Archivada</Txt>
              </View>
              <Chip status="converted" label="Gestionar" />
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontFamily: "AsapBold" }}>Movimientos</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {uncatCount > 0 && (
            <TouchableOpacity
              onPress={() => router.push("/classify" as never)}
              activeOpacity={0.75}
              accessibilityRole="button"
              style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4, paddingVertical: 5 }}
            >
              <Ionicons name="pricetag-outline" size={12} color={colors.primary} />
              <Text style={{ color: colors.primary, fontSize: 13, fontFamily: "AsapSemiBold" }}>
                {uncatHasMore ? `${uncatCount}+` : uncatCount} sin cat.
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => {
              setShowSearch((prev) => {
                if (prev && search) setSearch("");
                return !prev;
              });
            }}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={showSearch ? "Ocultar búsqueda" : "Buscar movimientos"}
            style={{
              width: 34,
              height: 34,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: showSearch || search ? `${colors.primary}18` : "transparent",
            }}
          >
            <Ionicons name="search-outline" size={20} color={showSearch || search ? colors.primary : colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowFilters((v) => !v)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={showFilters ? "Ocultar filtros" : "Filtrar movimientos"}
            accessibilityState={{ expanded: showFilters }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 12,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: showFilters || filtered ? `${colors.primary}18` : "transparent",
            }}
          >
            <Ionicons name="options-outline" size={20} color={showFilters || filtered ? colors.primary : colors.textSecondary} />
            {filtered && (
              <View style={{ position: "absolute", top: 6, right: 6, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {(showSearch || search.length > 0) && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 13, borderRadius: 14, backgroundColor: `${colors.text}07` }}>
          <Ionicons name="search-outline" size={16} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            autoFocus={showSearch && !search}
            placeholder="Buscar por descripción…"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            style={{ flex: 1, color: colors.text, fontFamily: search ? "AsapSemiBold" : "Asap", fontSize: 14, paddingVertical: 7 }}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={17} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -24 }} contentContainerStyle={{ paddingHorizontal: 24, gap: 6, paddingVertical: 1 }}>
        {KINDS.map(([k, label]) => <FilterChip key={label} label={label} active={kind === k} onPress={() => setKind(k)} />)}
      </ScrollView>

      {showFilters && <MovementFilterPanel value={filters} onChange={patchFilters} kind={kind} showAccount={list.length > 1 || !!filters.accountId} />}
      <ActiveFilters items={activeFilters} onClear={() => setFilters(NO_FILTERS)} />

      {ops.loading && !ops.data ? <SkeletonList /> : ops.error ? <ErrorBox message={ops.error} onRetry={ops.reload} /> : items.length === 0 ? (
        <Empty
          icon={debouncedSearch || filtered ? "search-outline" : "swap-vertical-outline"}
          title={debouncedSearch || filtered ? "Sin resultados" : "Sin movimientos"}
          text={debouncedSearch ? `No encontramos movimientos con «${debouncedSearch}»${filtered ? " y los filtros puestos" : ""}.` : filtered ? "No hay movimientos con los filtros puestos." : "Aquí verás tus ingresos, gastos y transferencias."}
          action={filtered ? <Button title="Quitar filtros" variant="secondary" onPress={() => setFilters(NO_FILTERS)} /> : !debouncedSearch ? <Button title="Registrar movimiento" icon="add" onPress={() => router.push("/operation/new" as never)} /> : undefined}
        />
      ) : (
        <View style={{ gap: 14 }}>
          {grouped.map((g) => {
            const absC = g.netCents < 0n ? -g.netCents : g.netCents;
            const sC = absC.toString().padStart(3, "0");
            const netStr = `${sC.slice(0, -2)}.${sC.slice(-2)}`;
            const netSign = g.netCents > 0n ? "+" : g.netCents < 0n ? "-" : "";
            const netColor = g.netCents > 0n ? colors.incomeStrong : g.netCents < 0n ? colors.expenseStrong : colors.textSecondary;
            return (
            <View key={g.date} style={{ gap: 2 }}>
              <TouchableOpacity
                onPress={() => router.push({ pathname: "/reports", params: { tab: "daily", date: g.date } } as never)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Ver resumen del ${g.label}`}
                style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "AsapSemiBold" }}>
                  {g.label}
                </Text>
                {g.netCents !== 0n && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <Text style={{ color: hidden ? colors.textSecondary : netColor, fontSize: 12.5, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
                      {hidden ? MASK : `${netSign}${formatSoles(netStr)}`}
                    </Text>
                    <Ionicons name="chevron-forward" size={12} color={colors.muted} />
                  </View>
                )}
              </TouchableOpacity>
              <View>
                {g.ops.map((o, i) => {
                  const fromName = o.accountName ?? (o.accountId ? accountById.get(o.accountId) : null) ?? "Cuenta";
                  const fromLabel = o.accountDeleted ? `${fromName} (eliminada)` : fromName;
                  const toName = o.toAccountName ?? (o.toAccountId ? accountById.get(o.toAccountId) : null) ?? "Cuenta";
                  const toLabel = o.toAccountDeleted ? `${toName} (eliminada)` : toName;
                  return (
                    <OperationRow
                      key={o.id}
                      op={o}
                      first={i === 0}
                      hidden={hidden}
                      accountLabel={
                        o.kind === "transfer" && (o.accountId || o.accountName) && (o.toAccountId || o.toAccountName)
                          ? `${fromLabel} → ${toLabel}`
                          : (o.accountId || o.accountName)
                            ? (o.accountDeleted ? `${fromName} (Cuenta eliminada)` : fromName)
                            : null
                      }
                      onPress={() => router.push(`/operation/${o.id}` as never)}
                    />
                  );
                })}
              </View>
            </View>
            );
          })}
        </View>
      )}
      {moreError && <ErrorBox message={moreError} onRetry={loadMore} />}
      {cursor && <Button title="Ver más movimientos" variant="secondary" size="compact" busy={loadingMore} onPress={loadMore} />}
    </Screen>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      style={{ minHeight: 34, paddingHorizontal: 12, justifyContent: "center", borderRadius: 10, backgroundColor: active ? colors.primarySurface : `${colors.text}0A` }}>
      <Txt size={13} bold={active} color={active ? colors.onPrimary : colors.text}>{label}</Txt>
    </TouchableOpacity>
  );
}

const OP_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  income: "arrow-down-circle-outline",
  expense: "arrow-up-circle-outline",
  transfer: "swap-horizontal-outline",
  adjustment: "construct-outline",
  reversal: "refresh-outline",
  opening: "flag-outline",
};
const OP_FALLBACK: Record<string, string> = {
  income: "Ingreso",
  expense: "Gasto",
  transfer: "Transferencia",
  adjustment: "Ajuste",
  reversal: "Reversión",
  opening: "Saldo inicial",
};
const LEGACY_REV_RE = /^Reversión de [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function OperationRow({ op, first, hidden, accountLabel, onPress }: { op: OperationItem; first: boolean; hidden: boolean; accountLabel: string | null; onPress: () => void }) {
  const { colors } = useAppTheme();
  const reversed = op.status === "reversed";
  const isTransfer = op.kind === "transfer";
  const isIncome = op.kind === "income";
  const isExpense = op.kind === "expense";
  const iconColor = isTransfer ? colors.primary : isIncome ? colors.incomeStrong : isExpense ? colors.expenseStrong : colors.textSecondary;
  const amountColor = isTransfer ? colors.primary : isIncome ? colors.incomeStrong : isExpense ? colors.expenseStrong : colors.text;
  const absAmt = op.amount.replace("-", "");
  const sign = isTransfer ? "" : isIncome ? "+" : isExpense ? "-" : cmpMoney(op.amount, "0.00") < 0 ? "-" : "+";
  const subParts = [accountLabel, op.category?.name].filter(Boolean).join(" · ");
  const rawDesc = op.description?.trim() ?? "";
  const title = !rawDesc ? (OP_FALLBACK[op.kind] ?? "Movimiento") : LEGACY_REV_RE.test(rawDesc) ? "Reversión de movimiento" : rawDesc;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border, opacity: reversed ? 0.55 : 1 }}>
      <FreshHighlight operationId={op.id} />
      <Ionicons name={OP_ICON[op.kind] ?? "ellipse-outline"} size={21} color={iconColor} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14.5, fontFamily: "AsapBold" }}>{title}</Text>
        {subParts ? <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>{subParts}</Text> : null}
      </View>
      {reversed && <Chip status="reversed" label="Revertido" />}
      <Text style={{ color: hidden ? colors.textSecondary : amountColor, fontSize: 14.5, fontFamily: "AsapBold", fontVariant: ["tabular-nums"] }}>
        {hidden ? MASK : `${sign}${formatSoles(absAmt)}`}
      </Text>
    </TouchableOpacity>
  );
}
