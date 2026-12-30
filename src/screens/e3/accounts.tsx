import React, { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "../../api/client";
import type { CardStatement, CreditDetails, Occurrence } from "../../api/types";
import { AccountPicker, CategoryPicker, Choice, DateField, FlowResult, MoneyField, PreviewFooter, ReasonField, usePreviewFlow } from "../../components/v1/forms";
import { Button, Card, Chip, Empty, ErrorBox, Field, Heading, KV, Money, Notice, RowLink, Screen, Txt } from "../../components/v1/ui";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { useDialog } from "../../context/DialogContext";
import { useDone } from "../../hooks/useDone";
import { useFocusReload } from "../../hooks/useFocusReload";
import { humanDate, isIsoDate, todayLocalIso } from "../../utils/dates";
import { cmpMoney, formatSoles, normalizeMoneyInput } from "../../utils/money";
import { SkeletonScreen } from "../../components/common/Skeleton";
import { notifySaved, operationIdOf } from "../../utils/saved";

// ───────────────────────── Conciliación ─────────────────────────

/** Compara el saldo real con el registrado; con diferencia, el ajuste lleva fecha y motivo. */
export function ReconcileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const done = useDone();
  const acc = useAsync(() => api.account(id), [id]);
  const hist = useAsync(() => api.reconciliations(id), [id]);
  useFocusReload(() => { void acc.reload(); void hist.reload(); });
  const [refreshing, setRefreshing] = useState(false);
  const [real, setReal] = useState("");
  const [asOf, setAsOf] = useState("");
  const [reason, setReason] = useState("");
  const credit = acc.data?.type === "credit";
  const realSigned = () => { const n = normalizeMoneyInput(real); return n ? (credit && n !== "0.00" ? `-${n}` : n) : null; };
  const flow = usePreviewFlow({
    preview: () => api.previewReconcile(id, { realBalance: realSigned()!, ...(asOf ? { asOf } : {}) }),
    apply: (token, key) => api.reconcile(id, { realBalance: realSigned()!, ...(asOf ? { asOf } : {}), ...(reason.trim() ? { reason: reason.trim() } : {}), previewToken: token }, key),
  });
  const touch = <T,>(set: (v: T) => void) => (v: T) => { set(v); flow.invalidate(); };
  const needsReason = flow.data?.status === "difference";
  const parsedReal = realSigned();
  const balSubtitle = acc.data
    ? credit
      ? `${acc.data.name} · en EVA deuda ${formatSoles(cmpMoney(acc.data.balance, "0.00") < 0 ? acc.data.balance.replace("-", "") : "0.00")}`
      : `${acc.data.name} · en EVA ${formatSoles(acc.data.balance)}`
    : undefined;
  const onRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([acc.reload(), hist.reload()]); } finally { setRefreshing(false); }
  };
  return (
    <Screen title="Conciliar" subtitle={balSubtitle} refreshing={refreshing} onRefresh={onRefresh}
      footer={<PreviewFooter flow={flow} previewLabel="Comparar" confirmLabel={needsReason ? "Registrar ajuste" : "Confirmar coincidencia"} disabled={parsedReal === null || (asOf !== "" && !isIsoDate(asOf))} confirmDisabled={needsReason && !reason.trim()} onConfirm={async () => { if (await flow.confirm()) done(`/account/${id}`); }} />}>
      <Card>
        <MoneyField label={credit ? "Deuda real de la tarjeta" : "Saldo real (según el banco o tu efectivo)"} value={real} onChange={touch(setReal)} />
        <DateField label="A la fecha" value={asOf} optional onChange={touch(setAsOf)} />
        {needsReason && <ReasonField value={reason} onChange={(v) => { setReason(v); }} label="Motivo del ajuste" />}
      </Card>
      <Notice tone="info">Primero revisa y corrige los movimientos. Si el saldo coincide, queda registrado como verificado; si hay diferencia, el ajuste queda en una línea propia (no es ingreso ni gasto).</Notice>
      {flow.error && <Notice tone="err">{flow.error}</Notice>}
      {flow.data && (
        <Card outlined>
          <KV label="Cuenta" value={String(flow.data.account?.name ?? acc.data?.name ?? "")} strong />
          <KV label="A la fecha" value={humanDate(String(flow.data.asOf))} />
          <KV label={credit ? "Deuda en EVA" : "Saldo en EVA"} value={formatSoles(credit && String(flow.data.registeredBalance).startsWith("-") ? String(flow.data.registeredBalance).slice(1) : String(flow.data.registeredBalance))} />
          <KV label={credit ? "Deuda real" : "Saldo real"} value={formatSoles(credit && String(flow.data.realBalance).startsWith("-") ? String(flow.data.realBalance).slice(1) : String(flow.data.realBalance))} />
          <KV label="Diferencia" value={formatSoles(String(flow.data.difference))} strong />
          <Txt size={12} muted style={{ marginTop: 6 }}>
            {flow.data.status === "matched"
              ? "El saldo coincide exactamente: se registrará la conciliación sin crear ningún ajuste."
              : "Se creará un movimiento «Ajuste» por la diferencia (sin alterar tus ingresos ni gastos del mes)."}
          </Txt>
        </Card>
      )}
      {flow.applyError && <Notice tone="err">{flow.applyError}</Notice>}
      <Heading>Conciliaciones anteriores</Heading>
      {(hist.data ?? []).length === 0 ? <Card><Txt muted>Aún no hay conciliaciones.</Txt></Card> : hist.data!.map((h) => (
        <Card key={h.id} row><Txt bold size={13}>{humanDate(h.asOf)} · {h.adjusted ? `ajuste ${formatSoles(h.difference)}` : "coincidía"}</Txt><Txt size={12} muted>{formatSoles(h.registeredBefore)} → {formatSoles(h.balanceAfter)}{h.reason ? ` · ${h.reason}` : ""}</Txt></Card>
      ))}
    </Screen>
  );
}

// ───────────────────────── Tarjeta de crédito ─────────────────────────

export function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const dialog = useDialog();
  const acc = useAsync(() => api.account(id), [id]);
  const det = useAsync(() => api.creditDetails(id), [id]);
  const sts = useAsync(() => api.statements(id), [id]);
  const plans = useAsync(() => api.installmentPlans(id), [id]);
  useFocusReload(() => { void acc.reload(); void det.reload(); void sts.reload(); void plans.reload(); });
  const [refreshing, setRefreshing] = useState(false);
  const cfg = det.data && "cutoffDay" in det.data ? (det.data as CreditDetails) : null;
  const [line, setLine] = useState<string | null>(null);
  const [cutoff, setCutoff] = useState<string | null>(null);
  const [due, setDue] = useState<string | null>(null);
  const saveCfg = useSubmit(async () => api.setCreditDetails(id, {
    creditLine: (line ?? cfg?.creditLine ?? "") ? normalizeMoneyInput(line ?? cfg?.creditLine ?? "") : null, cutoffDay: Number.parseInt(cutoff ?? String(cfg?.cutoffDay ?? ""), 10), dueDay: Number.parseInt(due ?? String(cfg?.dueDay ?? ""), 10),
  }));
  const cancel = useSubmit(async (_k: string, planId: string) => api.cancelInstallmentPlan(planId));
  const c = (acc.data as unknown as { credit?: { creditLine: string | null; used: string; available: string | null } | null })?.credit;
  const rawBal = acc.data?.balance ?? "0.00";
  const balCmp = cmpMoney(rawBal, "0.00");
  const used = c?.used ?? (balCmp < 0 ? rawBal.replace("-", "") : "0.00");
  const isArchived = acc.data?.status === "archived";
  const onRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([acc.reload(), det.reload(), sts.reload(), plans.reload()]); } finally { setRefreshing(false); }
  };
  return (
    <Screen title={acc.data?.name ?? "Tarjeta"} subtitle="Tarjeta de crédito" refreshing={refreshing} onRefresh={onRefresh}>
      <Card>
        <KV label="Deuda actual" value={formatSoles(used)} strong color={cmpMoney(used, "0.00") > 0 ? undefined : undefined} />
        {balCmp > 0 && <KV label="Saldo a favor" value={formatSoles(rawBal)} />}
        {c?.creditLine != null && <KV label="Línea de crédito" value={formatSoles(c.creditLine)} />}
        {c?.available != null && <KV label="Línea disponible (no es dinero propio)" value={formatSoles(c.available)} />}
      </Card>
      <Heading>Corte y pago</Heading>
      <Card>
        <MoneyField label="Línea de crédito" value={line ?? cfg?.creditLine ?? ""} optional onChange={setLine} />
        <Field label="Día de corte (1–31)" value={cutoff ?? String(cfg?.cutoffDay ?? "")} onChangeText={setCutoff} keyboardType="number-pad" />
        <Field label="Día límite de pago (1–31)" value={due ?? String(cfg?.dueDay ?? "")} onChangeText={setDue} keyboardType="number-pad" />
        <Button title="Guardar configuración" busy={saveCfg.busy} disabled={isArchived || !(cutoff ?? cfg?.cutoffDay) || !(due ?? cfg?.dueDay)} onPress={async () => { if (await saveCfg.submit()) { setLine(null); setCutoff(null); setDue(null); void det.reload(); void acc.reload(); } }} />
        {saveCfg.error && <Notice tone="err">{saveCfg.error}</Notice>}
      </Card>
      {!isArchived && (
        <View style={{ gap: 10 }}>
          <Button title="Registrar estado de cuenta" icon="document-text-outline" onPress={() => router.push(`/account/${id}/statement/new` as never)} />
          <Button title="Compra en cuotas" variant="secondary" icon="layers-outline" onPress={() => router.push(`/account/${id}/installments/new` as never)} />
          <Button title="Conciliar saldo" variant="secondary" icon="git-compare-outline" onPress={() => router.push(`/account/${id}/reconcile` as never)} />
        </View>
      )}
      <Heading>Estados de cuenta</Heading>
      {(sts.data ?? []).length === 0 ? <Card><Txt muted>Sin estados de cuenta.</Txt></Card> : sts.data!.map((s) => (
        <RowLink key={s.id} onPress={() => router.push(`/card-statement/${s.id}` as never)}>
          <View style={{ flex: 1 }}><Txt bold>Corte {humanDate(s.cutoffDate)}</Txt><Txt size={12} muted>Pagar hasta {humanDate(s.dueDate)} · período {formatSoles(s.periodTotal)} · mínimo {formatSoles(s.minimumPayment)}</Txt></View>
          <Chip status={s.status === "paid" ? "paid" : s.overdue ? "overdue" : s.status === "partial" ? "partial" : s.status === "void" ? "converted" : "unpaid"} label={s.status === "void" ? "Anulado" : s.overdue ? "Vencido" : undefined} />
        </RowLink>
      ))}
      {cancel.error && <Notice tone="err">{cancel.error}</Notice>}
      <Heading>Compras en cuotas</Heading>
      {(plans.data ?? []).length === 0 ? <Card><Txt muted>Sin compras en cuotas.</Txt></Card> : plans.data!.map((p) => (
        <Card key={p.id} row>
          <Txt bold>{p.description || "Compra en cuotas"} · {formatSoles(p.principal)} en {p.installments}</Txt>
          <Txt size={12} muted>Por pagar en cuotas: {formatSoles(p.upcomingTotal)} · {p.status === "active" ? "vigente" : "cancelado"}</Txt>
          {p.schedule.map((x) => <KV key={x.number} label={`Cuota ${x.number} · ${humanDate(x.dueDate)}`} value={formatSoles(x.amount)} />)}
          {p.status === "active" && (
            <Button
              title="Cancelar plan"
              variant="secondary"
              busy={cancel.busy}
              onPress={async () => {
                const ok = await dialog.confirm({
                  title: "¿Cancelar plan de cuotas?",
                  message: "Se cancelará el calendario de cuotas. El gasto original en la tarjeta sigue registrado (podrás revertirlo después si corresponde).",
                  confirmLabel: "Cancelar plan",
                  danger: true,
                });
                if (ok && await cancel.submit(p.id)) void plans.reload();
              }}
            />
          )}
        </Card>
      ))}
    </Screen>
  );
}

export function StatementNewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const done = useDone();
  const [cutoff, setCutoff] = useState("");
  const [due, setDue] = useState("");
  const [total, setTotal] = useState("");
  const [min, setMin] = useState("");
  const [balance, setBalance] = useState("");
  const [note, setNote] = useState("");
  const save = useSubmit(async (key: string) => api.createStatement(id, {
    cutoffDate: cutoff, dueDate: due, periodTotal: normalizeMoneyInput(total)!, minimumPayment: normalizeMoneyInput(min)!, ...(normalizeMoneyInput(balance) ? { totalBalance: normalizeMoneyInput(balance)! } : {}), ...(note.trim() ? { note: note.trim() } : {}),
  }, key));
  const ok = isIsoDate(cutoff) && isIsoDate(due) && !!normalizeMoneyInput(total) && !!normalizeMoneyInput(min);
  return (
    <Screen title="Estado de cuenta" subtitle="Tal como lo informa el banco" footer={<Button title="Registrar" busy={save.busy} disabled={!ok} onPress={async () => { if (await save.submit()) done(`/account/${id}/card`); }} />}>
      <Card>
        <DateField label="Fecha de corte" value={cutoff} onChange={(v) => { setCutoff(v); save.resetKey(); }} />
        <DateField label="Fecha límite de pago" value={due} onChange={(v) => { setDue(v); save.resetKey(); }} />
        <MoneyField label="Pago total del período" value={total} onChange={(v) => { setTotal(v); save.resetKey(); }} />
        <MoneyField label="Pago mínimo" value={min} onChange={(v) => { setMin(v); save.resetKey(); }} />
        <MoneyField label="Deuda total informada" value={balance} optional onChange={(v) => { setBalance(v); save.resetKey(); }} />
        <Field label="Nota (opcional)" value={note} onChangeText={(v) => { setNote(v); save.resetKey(); }} autoCapitalize="sentences" />
      </Card>
      <Notice tone="info">El pago total del período no es toda la deuda: la deuda total solo se guarda si el banco la informa.</Notice>
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}

export function StatementScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const dialog = useDialog();
  const st = useAsync(() => api.cardStatement(id), [id]);
  const ops = useAsync(() => api.operations({ kind: "transfer", limit: 100 }), []);
  useFocusReload(() => { void st.reload(); void ops.reload(); });
  const [refreshing, setRefreshing] = useState(false);
  const [opId, setOpId] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);
  const link = useSubmit(async (key: string) => api.linkCardPayment(id, opId!, key));
  const unlink = useSubmit(async (_k: string, pid: string) => api.unlinkCardPayment(pid));
  if (st.loading && !st.data) return <Screen title="Estado de cuenta"><SkeletonScreen /></Screen>;
  if (st.error || !st.data) return <Screen title="Estado de cuenta"><ErrorBox message={st.error ?? "No se encontró el estado de cuenta."} onRetry={st.reload} /></Screen>;
  const s = st.data;
  const hereTo = (ops.data?.items ?? []).filter((o) => o.toAccountId === s.accountId && o.status === "confirmed" && !s.payments.some((p) => p.operationId === o.id));
  const onRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([st.reload(), ops.reload()]); } finally { setRefreshing(false); }
  };
  const doVoid = async () => {
    if (voiding) return;
    const ok = await dialog.confirm({
      title: "¿Anular este estado de cuenta?",
      message: "Quedará marcado como anulado y se desvincularán sus pagos asociados (las transferencias en tus cuentas no se borran).",
      confirmLabel: "Anular",
      danger: true,
    });
    if (!ok) return;
    setVoiding(true);
    try {
      await api.voidStatement(id, "Anulado desde la app");
      await st.reload();
    } catch (e) {
      await dialog.fail(e, "No se pudo anular");
    } finally {
      setVoiding(false);
    }
  };
  return (
    <Screen title={`Corte ${humanDate(s.cutoffDate)}`} subtitle={`Pagar hasta ${humanDate(s.dueDate)}`} refreshing={refreshing} onRefresh={onRefresh}>
      <Card>
        <KV label="Pago total del período" value={formatSoles(s.periodTotal)} strong /><KV label="Pago mínimo" value={formatSoles(s.minimumPayment)} />
        {s.totalBalance && <KV label="Deuda total informada" value={formatSoles(s.totalBalance)} />}
        <KV label="Pagado" value={formatSoles(s.paid)} /><KV label="Falta" value={formatSoles(s.remaining)} strong />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
          <Chip status={s.status === "paid" ? "paid" : s.status === "partial" ? "partial" : s.status === "void" ? "converted" : "unpaid"} label={s.status === "void" ? "Anulado" : undefined} />
          {s.minimumCovered && s.status !== "void" && <Chip status="paid" label="Mínimo cubierto" />}
          {s.overdue && <Chip status="overdue" />}
        </View>
      </Card>
      <Heading>Pagos vinculados</Heading>
      {s.payments.length === 0 ? <Card><Txt muted>Ningún pago vinculado.</Txt></Card> : s.payments.map((p) => (
        <Card key={p.id} row><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Txt style={{ flex: 1 }} size={13}>{humanDate(p.occurredOn)} · {formatSoles(p.amount)}</Txt><Button title="Quitar" variant="secondary" size="small" busy={unlink.busy} onPress={async () => { if (await unlink.submit(p.id)) void st.reload(); }} /></View></Card>
      ))}
      {s.status !== "void" && (
        <Card>
          <Choice select label="Vincular una transferencia a esta tarjeta" value={opId} onChange={(v) => { setOpId(v); link.resetKey(); }} options={hereTo.map((o) => ({ id: o.id, label: `${humanDate(o.occurredOn)} · ${formatSoles(o.amount)}`, hint: o.description || undefined }))} />
          {hereTo.length === 0 && <Txt size={12} muted>No hay transferencias hacia esta tarjeta por vincular.</Txt>}
          <Button title="Vincular pago" busy={link.busy} disabled={!opId} onPress={async () => { if (await link.submit()) { setOpId(null); void st.reload(); } }} />
          {cmpMoney(s.remaining, "0.00") > 0 && (
            <Button
              title="Registrar transferencia a esta tarjeta"
              variant="secondary"
              icon="swap-horizontal-outline"
              onPress={() => router.push({ pathname: "/operation/new", params: { kind: "transfer", toAccountId: s.accountId } } as never)}
            />
          )}
          {(link.error || unlink.error) && <Notice tone="err">{link.error ?? unlink.error}</Notice>}
        </Card>
      )}
      {s.status !== "void" && (
        <Button title="Anular estado de cuenta" variant="outlineDanger" icon="close-circle-outline" busy={voiding} onPress={doVoid} />
      )}
    </Screen>
  );
}

export function InstallmentNewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const done = useDone();
  const [amount, setAmount] = useState("");
  const [n, setN] = useState("3");
  const [first, setFirst] = useState("");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const save = useSubmit(async (key: string) => api.installmentPurchase(id, {
    amount: normalizeMoneyInput(amount)!, installments: Number.parseInt(n, 10), firstDueDate: first, ...(desc.trim() ? { description: desc.trim() } : {}), ...(cat ? { categoryId: cat } : {}), ...(date ? { date } : {}),
  }, key));
  const normAmount = normalizeMoneyInput(amount);
  const k = Number.parseInt(n, 10);
  const valid = !!normAmount && cmpMoney(normAmount, "0.00") > 0 && Number.isInteger(k) && k >= 2 && k <= 60 && isIsoDate(first) && (date === "" || isIsoDate(date));
  return (
    <Screen title="Compra en cuotas" footer={<Button title="Registrar compra" busy={save.busy} disabled={!valid} onPress={async () => { if (await save.submit()) done(`/account/${id}/card`); }} />}>
      <Card>
        <MoneyField label="Total de la compra" value={amount} onChange={(v) => { setAmount(v); save.resetKey(); }} />
        <Field label="Cantidad de cuotas (2–60)" value={n} onChangeText={(v) => { setN(v); save.resetKey(); }} keyboardType="number-pad" />
        <DateField label="Vence la primera cuota" value={first} onChange={(v) => { setFirst(v); save.resetKey(); }} />
        <DateField label="Fecha de la compra" value={date} optional onChange={(v) => { setDate(v); save.resetKey(); }} />
        <Field label="Descripción (opcional)" value={desc} onChangeText={(v) => { setDesc(v); save.resetKey(); }} autoCapitalize="sentences" />
        <CategoryPicker label="Categoría" value={cat} onChange={(v) => { setCat(v); save.resetKey(); }} />
      </Card>
      <Notice tone="info">Se registra UN gasto por el total (sube la deuda de la tarjeta). Las cuotas son solo el calendario.</Notice>
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}

// ───────────────────────── Recurrentes ─────────────────────────

function formatFrequency(unit: "day" | "week" | "month" | "year", count: number): string {
  const n = Math.max(1, Number.isFinite(count) ? count : 1);
  if (n === 1) {
    return unit === "day" ? "todos los días" : unit === "week" ? "cada semana" : unit === "month" ? "cada mes" : "cada año";
  }
  const label = unit === "day" ? "días" : unit === "week" ? "semanas" : unit === "month" ? "meses" : "años";
  return `cada ${n} ${label}`;
}

export function RecurringScreen() {
  const router = useRouter();
  const [status, setStatus] = useState<"active" | "paused" | "archived">("active");
  const [refreshing, setRefreshing] = useState(false);
  const pend = useAsync(() => api.recurringPending(14), []);
  const tpls = useAsync(() => api.recurringTemplates(status), [status]);
  useFocusReload(() => { void pend.reload(); void tpls.reload(); });
  const skip = useSubmit(async (_k: string, o: Occurrence) => api.skipOccurrence(o.id));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await Promise.all([pend.reload(), tpls.reload()]); } finally { setRefreshing(false); }
  };

  return (
    <Screen title="Recurrentes" subtitle="Solo proponen: nada se registra solo" refreshing={refreshing} onRefresh={onRefresh} footer={<Button title="Nueva recurrencia" icon="add" onPress={() => router.push("/recurring/new" as never)} />}>
      <Heading>Por decidir</Heading>
      {(pend.data?.due ?? []).length === 0 ? <Card><Txt muted>No hay nada por decidir.</Txt></Card> : pend.data!.due.map((o) => (
        <Card key={o.id} row>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}><Txt bold style={{ flex: 1, flexShrink: 1 }}>{o.templateName}</Txt><Money value={o.amount} size={15} tone={o.kind === "income" ? "income" : "expense"} /></View>
          <Txt size={12} muted>{o.kind === "income" ? "Ingreso" : "Gasto"} del {humanDate(o.dueDate)}</Txt>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <View style={{ flex: 1 }}><Button title="Confirmar" onPress={() => router.push(`/recurring/occurrence/${o.id}` as never)} /></View>
            <View style={{ flex: 1 }}><Button title="Omitir" variant="secondary" busy={skip.busy} onPress={async () => { if (await skip.submit(o)) void pend.reload(); }} /></View>
          </View>
        </Card>
      ))}
      {skip.error && <Notice tone="err">{skip.error}</Notice>}
      {(pend.data?.upcoming ?? []).length > 0 && <Heading>Próximas</Heading>}
      {(pend.data?.upcoming ?? []).map((u) => (
        <RowLink key={u.templateId} onPress={() => router.push(`/recurring/${u.templateId}` as never)}>
          <View style={{ flex: 1 }}>
            <Txt bold>{u.name}</Txt>
            <Txt size={12} muted>{u.kind === "income" ? "Ingreso" : "Gasto"} · {humanDate(u.dueDate)}</Txt>
          </View>
          <Money value={u.amount} size={14} tone={u.kind === "income" ? "income" : "expense"} />
        </RowLink>
      ))}
      <Heading>Plantillas</Heading>
      <Choice value={status} onChange={setStatus} options={[{ id: "active", label: "Activas" }, { id: "paused", label: "En pausa" }, { id: "archived", label: "Archivadas" }]} />
      {(tpls.data ?? []).length === 0 ? (
        <Card><Txt muted>{status === "active" ? "Sin plantillas activas." : status === "paused" ? "Sin plantillas en pausa." : "Sin plantillas archivadas."}</Txt></Card>
      ) : (tpls.data ?? []).map((t) => (
        <RowLink key={t.id} onPress={() => router.push(`/recurring/${t.id}` as never)}>
          <View style={{ flex: 1 }}><Txt bold>{t.name}</Txt><Txt size={12} muted>{formatSoles(t.amount)} · {t.account.name}{t.nextDue ? ` · próxima ${humanDate(t.nextDue)}` : ""}</Txt></View>
          {t.status !== "active" ? <Chip status="converted" label={t.status === "paused" ? "En pausa" : "Archivada"} /> : !!t.pendingCount && <Chip status="partial" label={`${t.pendingCount} por decidir`} />}
        </RowLink>
      ))}
    </Screen>
  );
}

const UNITS = [{ id: "day", label: "Diario" }, { id: "week", label: "Semanal" }, { id: "month", label: "Mensual" }, { id: "year", label: "Anual" }] as const;

function estimateOccurrences(unit: "day" | "week" | "month" | "year", count: number, start: string, end: string): number | null {
  if (!isIsoDate(start) || !isIsoDate(end) || end < start || !Number.isInteger(count) || count < 1) return null;
  const parse = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!));
  };
  const anchor = parse(start);
  const endDt = parse(end);
  const anchorDay = anchor.getUTCDate();
  let cur = anchor;
  let total = 0;
  while (cur <= endDt && total <= 500) {
    total++;
    const next = new Date(cur.getTime());
    if (unit === "day") next.setUTCDate(next.getUTCDate() + count);
    else if (unit === "week") next.setUTCDate(next.getUTCDate() + count * 7);
    else if (unit === "month") {
      const targetMonth = next.getUTCMonth() + count;
      const y = next.getUTCFullYear() + Math.floor(targetMonth / 12);
      const m = ((targetMonth % 12) + 12) % 12;
      const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      next.setUTCFullYear(y, m, Math.min(anchorDay, lastDay));
    } else {
      const y = next.getUTCFullYear() + count;
      const m = next.getUTCMonth();
      const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      next.setUTCFullYear(y, m, Math.min(anchorDay, lastDay));
    }
    cur = next;
  }
  return total;
}

export function RecurringNewScreen() {
  const router = useRouter();
  const done = useDone();
  const { colors } = useAppTheme();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [account, setAccount] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [desc, setDesc] = useState("");
  const [unit, setUnit] = useState<"day" | "week" | "month" | "year">("month");
  const [count, setCount] = useState("1");
  const [start, setStart] = useState(() => todayLocalIso());
  const [end, setEnd] = useState("");

  const normAmount = normalizeMoneyInput(amount);
  const amountValid = !!normAmount && cmpMoney(normAmount, "0.00") > 0;
  const parsedCount = Number.parseInt(count, 10);
  const countValid = Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 365;
  const endBeforeStart = end !== "" && isIsoDate(end) && isIsoDate(start) && end < start;
  const datesValid = isIsoDate(start) && (end === "" || (isIsoDate(end) && !endBeforeStart));
  const estimated = countValid && end !== "" && datesValid ? estimateOccurrences(unit, parsedCount, start, end) : null;

  const save = useSubmit(async () => api.createRecurring({
    name: name.trim(),
    kind,
    accountId: account!,
    amount: normAmount!,
    ...(cat ? { categoryId: cat } : {}),
    ...(desc.trim() ? { description: desc.trim() } : {}),
    interval: { unit, count: parsedCount },
    startDate: start,
    ...(end ? { endDate: end } : {}),
  }));

  return (
    <Screen title="Nueva recurrencia" subtitle="Solo para movimientos que se repiten" footer={<Button title="Crear" busy={save.busy} disabled={!name.trim() || !account || !amountValid || !countValid || !datesValid} onPress={async () => { if (await save.submit()) done("/recurring"); }} />}>
      <Card>
        <Field label="Nombre" value={name} onChangeText={(v) => { setName(v); save.resetKey(); }} placeholder="Ej. Alquiler" autoCapitalize="sentences" />
        <Choice label="Tipo" value={kind} onChange={setKind} options={[{ id: "expense", label: "Gasto" }, { id: "income", label: "Ingreso" }]} />
        {kind === "income" && (
          <View style={{ gap: 6, padding: 10, borderRadius: 12, backgroundColor: `${colors.primary}10`, borderWidth: 1, borderColor: `${colors.primary}30` }}>
            <Txt size={12.5}>¿Es un pago único que te deben (no se repite)? Regístralo mejor en <Txt bold size={12.5}>Por cobrar</Txt>.</Txt>
            <Button title="Ir a Por cobrar" variant="secondary" size="compact" icon="wallet-outline" onPress={() => router.replace("/receivables/new" as never)} />
          </View>
        )}
        <AccountPicker label={kind === "income" ? "Entra a" : "Se paga con"} value={account} excludeTypes={kind === "income" ? ["credit"] : undefined} onChange={setAccount} />
        <MoneyField label="Importe esperado" value={amount} onChange={setAmount} />
        <CategoryPicker value={cat} kind={kind} onChange={setCat} />
        <Field label="Descripción (opcional)" value={desc} onChangeText={setDesc} autoCapitalize="sentences" />
      </Card>
      <Card>
        <Choice label="Se repite" value={unit} onChange={setUnit} options={UNITS.map((u) => ({ id: u.id, label: u.label }))} />
        <Field label="Cada cuántos" value={count} onChangeText={setCount} keyboardType="number-pad" error={!countValid ? "Ingresa un número entre 1 y 365" : undefined} />
        {countValid && (
          <Notice tone={unit === "day" && parsedCount === 1 ? "warn" : "info"}>
            Se propondrá <Txt bold size={13}>{formatFrequency(unit, parsedCount)}</Txt>
            {estimated !== null
              ? ` (${estimated > 500 ? "más de 500 veces" : `${estimated} ${estimated === 1 ? "vez" : "veces"}`}, del ${humanDate(start)} al ${humanDate(end)})`
              : isIsoDate(start) ? ` a partir del ${humanDate(start)}` : ""}.
          </Notice>
        )}
        <DateField label="Primera fecha" value={start} onChange={setStart} />
        <DateField label="Termina el" value={end} optional onChange={setEnd} />
        {endBeforeStart && <Txt size={12} color={colors.expenseStrong}>La fecha final no puede ser anterior a la primera fecha.</Txt>}
      </Card>
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}

export function RecurringDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const dialog = useDialog();
  const { colors } = useAppTheme();
  const t = useAsync(() => api.recurringTemplate(id), [id]);
  useFocusReload(t.reload);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState<string | null>(null);
  const [editCat, setEditCat] = useState<string | null | undefined>(undefined);
  const [editDesc, setEditDesc] = useState<string | null>(null);
  const [editUnit, setEditUnit] = useState<"day" | "week" | "month" | "year" | null>(null);
  const [editCount, setEditCount] = useState<string | null>(null);
  const [editStart, setEditStart] = useState<string | null>(null);
  const [editEnd, setEditEnd] = useState<string | null>(null);

  const patch = useSubmit(async () => {
    const cur = t.data!;
    const normA = editAmount !== null ? normalizeMoneyInput(editAmount) : null;
    const nextUnit = editUnit ?? cur.interval.unit;
    const nextCount = editCount !== null ? Number.parseInt(editCount, 10) : cur.interval.count;
    const intervalChanged = nextUnit !== cur.interval.unit || nextCount !== cur.interval.count;
    const nextStart = editStart ?? cur.startDate;
    return api.patchRecurring(id, {
      ...(editName !== null && editName.trim() && editName.trim() !== cur.name ? { name: editName.trim() } : {}),
      ...(normA && cmpMoney(normA, "0.00") > 0 && normA !== cur.amount ? { amount: normA } : {}),
      ...(editCat !== undefined && editCat !== cur.categoryId ? { categoryId: editCat } : {}),
      ...(editDesc !== null && editDesc.trim() !== cur.description ? { description: editDesc.trim() } : {}),
      ...(intervalChanged ? { interval: { unit: nextUnit, count: nextCount } } : {}),
      ...(editStart !== null && nextStart !== cur.startDate ? { startDate: nextStart } : {}),
      ...(editEnd !== null && (editEnd || null) !== cur.endDate ? { endDate: editEnd || null } : {}),
    }, cur.version);
  });
  const act = useSubmit(async (_k: string, a: "pause" | "resume" | "archive") => api.setRecurringStatus(id, a));
  const remove = useSubmit(async () => api.deleteRecurring(id));
  const reopen = useSubmit(async (_k: string, oid: string) => api.reopenOccurrence(oid));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await t.reload(); } finally { setRefreshing(false); }
  };

  if (t.loading && !t.data) return <Screen title="Recurrencia"><SkeletonScreen /></Screen>;
  if (t.error || !t.data) return <Screen title="Recurrencia"><ErrorBox message={t.error ?? "No se encontró la recurrencia."} onRetry={t.reload} /></Screen>;
  const d = t.data;
  const editNormA = editAmount !== null ? normalizeMoneyInput(editAmount) : null;
  const editAmountBad = editAmount !== null && (!editNormA || cmpMoney(editNormA, "0.00") <= 0);
  const effUnit = editUnit ?? d.interval.unit;
  const effCountStr = editCount ?? String(d.interval.count);
  const effCount = Number.parseInt(effCountStr, 10);
  const editCountBad = !Number.isInteger(effCount) || effCount < 1 || effCount > 365;
  const effStart = editStart ?? d.startDate;
  const editStartBad = editStart !== null && !isIsoDate(editStart);
  const effEnd = editEnd !== null ? editEnd : (d.endDate ?? "");
  const editEndBad = effEnd !== "" && (!isIsoDate(effEnd) || (isIsoDate(effStart) && effEnd < effStart));
  const scheduleDirty = (effUnit !== d.interval.unit)
    || (!editCountBad && effCount !== d.interval.count)
    || (editStart !== null && !editStartBad && editStart !== d.startDate)
    || (editEnd !== null && !editEndBad && (editEnd || null) !== d.endDate);
  const dirty = (editName !== null && editName.trim().length > 0 && editName.trim() !== d.name)
    || (editAmount !== null && !editAmountBad && editNormA !== d.amount)
    || (editCat !== undefined && editCat !== d.categoryId)
    || (editDesc !== null && editDesc.trim() !== d.description)
    || scheduleDirty;

  return (
    <Screen
      title={d.name}
      subtitle={`${d.kind === "income" ? "Ingreso" : "Gasto"} de ${formatSoles(d.amount)} · ${d.account.name}`}
      refreshing={refreshing}
      onRefresh={onRefresh}
      right={d.status !== "archived" ? (
        <Button title={editing ? "Cerrar" : "Editar"} variant="secondary" size="compact" onPress={() => setEditing((v) => !v)} />
      ) : undefined}
    >
      <Card>
        <KV label="Estado" value={d.status === "active" ? "Activa" : d.status === "paused" ? "En pausa" : "Archivada"} />
        <KV label="Frecuencia" value={formatFrequency(d.interval.unit, d.interval.count)} />
        {d.nextDue && <KV label="Próxima" value={humanDate(d.nextDue)} />}
        {d.endDate && <KV label="Termina el" value={humanDate(d.endDate)} />}
        {d.description ? <KV label="Descripción" value={d.description} /> : null}
      </Card>

      {d.status !== "archived" && editing && (
        <Card>
          <Txt bold size={14}>Editar plantilla</Txt>
          <Field label="Nombre" value={editName ?? d.name} onChangeText={setEditName} autoCapitalize="sentences" maxLength={80} />
          <MoneyField label="Importe esperado" value={editAmount ?? d.amount} onChange={setEditAmount} />
          {editAmountBad && <Txt size={12} color={colors.expenseStrong}>El importe debe ser mayor a S/ 0.00.</Txt>}
          <CategoryPicker value={editCat === undefined ? d.categoryId : editCat} kind={d.kind} onChange={setEditCat} />
          <Field label="Descripción" value={editDesc ?? d.description} onChangeText={setEditDesc} autoCapitalize="sentences" maxLength={200} />
          <Choice label="Se repite" value={effUnit} onChange={setEditUnit} options={UNITS.map((u) => ({ id: u.id, label: u.label }))} />
          <Field label="Cada cuántos" value={effCountStr} onChangeText={setEditCount} keyboardType="number-pad" error={editCountBad ? "Ingresa un número entre 1 y 365" : undefined} />
          {!editCountBad && <Txt size={12} muted>Se propondrá {formatFrequency(effUnit, effCount)}.</Txt>}
          <DateField label="Primera fecha" value={effStart} onChange={setEditStart} />
          {editStartBad && <Txt size={12} color={colors.expenseStrong}>Fecha inválida.</Txt>}
          <DateField label="Termina el" value={effEnd} optional onChange={setEditEnd} />
          {editEndBad && <Txt size={12} color={colors.expenseStrong}>La fecha final no puede ser anterior al inicio ({isIsoDate(effStart) ? humanDate(effStart) : effStart}).</Txt>}
          {scheduleDirty && <Txt size={12} muted>Al cambiar frecuencia o fechas se regeneran solo las ocurrencias pendientes; lo ya confirmado no se toca.</Txt>}
          <Button
            title="Guardar cambios"
            busy={patch.busy}
            disabled={!dirty || editAmountBad || editCountBad || editStartBad || editEndBad}
            onPress={async () => {
              if (await patch.submit()) {
                setEditName(null);
                setEditAmount(null);
                setEditCat(undefined);
                setEditDesc(null);
                setEditUnit(null);
                setEditCount(null);
                setEditStart(null);
                setEditEnd(null);
                setEditing(false);
                void t.reload();
              }
            }}
          />
          {patch.error && <Notice tone="err">{patch.error}</Notice>}
        </Card>
      )}

      <View style={{ gap: 10 }}>
        {d.status === "active" && <Button title="Pausar" variant="secondary" busy={act.busy} onPress={async () => { if (await act.submit("pause")) void t.reload(); }} />}
        {(d.status === "paused" || d.status === "archived") && <Button title={d.status === "archived" ? "Restaurar plantilla" : "Reanudar"} busy={act.busy} onPress={async () => { if (await act.submit("resume")) void t.reload(); }} />}
        {d.status !== "archived" && (
          <Button
            title="Archivar plantilla"
            variant="secondary"
            busy={act.busy}
            onPress={async () => {
              const ok = await dialog.confirm({
                title: `¿Archivar «${d.name}»?`,
                message: "Dejará de proponer futuros movimientos y se limpiarán las ocurrencias pendientes. Los movimientos que ya confirmaste no se borran.",
                confirmLabel: "Archivar",
                cancelLabel: "Cancelar",
              });
              if (ok && await act.submit("archive")) router.back();
            }}
          />
        )}
        <Button
          title="Eliminar plantilla"
          variant="outlineDanger"
          icon="trash-outline"
          busy={remove.busy}
          onPress={async () => {
            const ok = await dialog.confirm({
              title: `¿Eliminar «${d.name}»?`,
              message: "Se eliminará esta plantilla y sus ocurrencias pendientes u omitidas. Solo se permite si aún no tiene movimientos confirmados.",
              confirmLabel: "Eliminar",
              cancelLabel: "Cancelar",
              danger: true,
            });
            if (ok && await remove.submit()) router.replace("/recurring" as never);
          }}
        />
      </View>
      {(act.error || remove.error) && <Notice tone="err">{act.error ?? remove.error}</Notice>}

      <Heading>Ocurrencias</Heading>
      {(d.occurrences ?? []).length === 0 ? (
        <Card><Txt muted>Todavía no se ha generado ninguna ocurrencia.</Txt></Card>
      ) : (d.occurrences ?? []).map((o) => (
        <Card key={o.id} row>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Txt style={{ flex: 1 }} size={13}>{humanDate(o.dueDate)} · {formatSoles(o.amount)}</Txt>
            <Chip status={o.status === "confirmed" ? (o.operationReversed ? "converted" : "paid") : o.status === "skipped" ? "converted" : "partial"} label={o.status === "confirmed" ? (o.operationReversed ? "Revertido" : "Confirmada") : o.status === "skipped" ? "Omitida" : "Por decidir"} />
          </View>
          {o.status === "pending" && <Button title="Decidir" variant="secondary" size="small" onPress={() => router.push(`/recurring/occurrence/${o.id}` as never)} />}
          {(o.status === "skipped" || o.operationReversed) && <Button title="Reabrir" variant="secondary" size="small" busy={reopen.busy} onPress={async () => { if (await reopen.submit(o.id)) void t.reload(); }} />}
        </Card>
      ))}
      {reopen.error && <Notice tone="err">{reopen.error}</Notice>}
    </Screen>
  );
}

/** Confirmar una ocurrencia (con lo esperado o corregido) o vincularla a un movimiento que ya existe. */
export function OccurrenceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const done = useDone();
  const dialog = useDialog();
  const pend = useAsync(() => api.recurringPending(0), []);
  const occ = (pend.data?.due ?? []).find((o) => o.id === id);
  const ops = useAsync(() => api.operations({ limit: 60 }), []);
  useFocusReload(() => { void pend.reload(); void ops.reload(); });
  const [mode, setMode] = useState<"confirm" | "link">("confirm");
  const [amount, setAmount] = useState("");
  const [account, setAccount] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [opId, setOpId] = useState<string | null>(null);
  const [accept, setAccept] = useState(false);

  const normAmount = normalizeMoneyInput(amount);
  const amountInvalid = amount.trim() !== "" && (!normAmount || cmpMoney(normAmount, "0.00") <= 0);
  const dateInvalid = date !== "" && !isIsoDate(date);

  const confirm = useSubmit(async (key: string) => api.confirmOccurrence(id, {
    ...(normAmount && cmpMoney(normAmount, "0.00") > 0 ? { amount: normAmount } : {}),
    ...(account ? { accountId: account } : {}),
    ...(date ? { date } : {}),
    ...(accept ? { acceptReserveShortfall: true } : {}),
  }, key));
  const link = useSubmit(async () => api.linkOccurrence(id, opId!));
  const skip = useSubmit(async () => api.skipOccurrence(id));
  if (pend.loading && !pend.data) return <Screen title="Ocurrencia"><SkeletonScreen /></Screen>;
  if (!occ) return <Screen title="Ocurrencia"><Notice tone="info">Esta ocurrencia ya se decidió.</Notice></Screen>;
  const goalConflict = confirm.error?.includes("dinero reservado");
  return (
    <Screen title={occ.templateName} subtitle={`${occ.kind === "income" ? "Ingreso" : "Gasto"} esperado del ${humanDate(occ.dueDate)} · ${formatSoles(occ.amount)}`}>
      <Choice value={mode} onChange={setMode} options={[{ id: "confirm", label: "Registrar ahora" }, { id: "link", label: "Ya lo registré: vincular" }]} />
      {mode === "confirm" ? (
        <Card>
          <MoneyField label={`Importe (esperado ${formatSoles(occ.amount)})`} value={amount} optional onChange={(v) => { setAmount(v); confirm.resetKey(); }} />
          <AccountPicker label="Cuenta (si es otra)" value={account} excludeTypes={occ.kind === "income" ? ["credit"] : undefined} onChange={(v) => { setAccount(v); confirm.resetKey(); }} />
          <DateField label="Fecha (si no es la esperada)" value={date} optional onChange={(v) => { setDate(v); confirm.resetKey(); }} />
          {goalConflict && <Button title={accept ? "Aceptado el faltante: confirma de nuevo" : "Aceptar que lo reservado supere el saldo"} variant="secondary" onPress={() => { setAccept(true); confirm.resetKey(); }} />}
          <Button title="Confirmar y registrar" busy={confirm.busy} disabled={amountInvalid || dateInvalid} onPress={async () => { const r = await confirm.submit(); if (r) { notifySaved("Movimiento registrado", operationIdOf(r)); done("/recurring"); } }} />
          <Button title="Omitir esta vez" variant="secondary" busy={skip.busy} onPress={async () => { if (await skip.submit()) done("/recurring"); }} />
          {(confirm.error || skip.error) && <Notice tone="err">{confirm.error ?? skip.error}</Notice>}
        </Card>
      ) : (
        <Card>
          <Choice
            select
            label="Movimiento ya registrado"
            value={opId}
            onChange={setOpId}
            options={(ops.data?.items ?? [])
              .filter((o) => o.kind === occ.kind && o.status === "confirmed")
              .map((o) => ({
                id: o.id,
                label: `${humanDate(o.occurredOn)} · ${formatSoles(o.amount.replace("-", ""))}`,
                hint: [o.accountName || null, o.description || null].filter(Boolean).join(" · ") || undefined,
              }))}
          />
          <Button title="Vincular" busy={link.busy} disabled={!opId} onPress={async () => {
            const res = await link.submit();
            if (res) {
              const warns = (res.warnings as string[] | undefined) ?? [];
              if (warns.length > 0) {
                const notes: string[] = [];
                if (warns.includes("AMOUNT_DIFFERS")) notes.push(`El importe vinculado (${formatSoles(String(res.actualAmount))}) difiere del esperado (${formatSoles(String(res.expectedAmount))}).`);
                if (warns.includes("DATE_DIFFERS")) notes.push(`La fecha vinculada (${humanDate(String(res.actualDate))}) difiere de la esperada (${humanDate(String(res.expectedDate))}).`);
                await dialog.notify({ title: "Vinculado con diferencias", message: notes.join("\n") });
              }
              done("/recurring");
            }
          }} />
          {link.error && <Notice tone="err">{link.error}</Notice>}
          <Txt size={12} muted>No se crea otro movimiento; si el importe o la fecha difieren, se informa.</Txt>
        </Card>
      )}
    </Screen>
  );
}
