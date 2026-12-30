import React, { useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "../../api/client";
import { EditorialHeaderCard } from "../../components/v1/EditorialHeaderCard";
import { AccountPicker, CategoryPicker, Choice, ContactPicker, DateField, MoneyField, ReasonField } from "../../components/v1/forms";
import { Button, Card, Chip, ErrorBox, Field, Heading, KV, Notice, Screen, Txt } from "../../components/v1/ui";
import { useDialog } from "../../context/DialogContext";
import { useModules } from "../../context/ModulesContext";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { useDone } from "../../hooks/useDone";
import { useFocusReload } from "../../hooks/useFocusReload";
import { syncReminders } from "../../notifications/scheduler";
import { humanDate, isIsoDate, todayLocalIso } from "../../utils/dates";
import { cmpMoney, formatSoles, normalizeMoneyInput } from "../../utils/money";
import { openWhatsApp } from "../../utils/share";
import { SkeletonScreen } from "../../components/common/Skeleton";

const REMINDER_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: "Sin aviso" },
  { value: 0, label: "Mismo día" },
  { value: 1, label: "1 día antes" },
  { value: 2, label: "2 días antes" },
  { value: 3, label: "3 días antes" },
  { value: 7, label: "1 semana" },
];

function reminderLabel(days: number | null): string {
  if (days === null || days === undefined) return "Sin aviso";
  if (days === 0) return "El mismo día";
  if (days === 1) return "1 día antes";
  if (days === 7) return "1 semana antes";
  return `${days} días antes`;
}

function ReminderChips({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "AsapMedium" }}>Recordatorio</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {REMINDER_OPTIONS.map((opt) => {
          const active = value === opt.value;
          return (
            <TouchableOpacity
              key={String(opt.value)}
              disabled={disabled}
              onPress={() => onChange(opt.value)}
              activeOpacity={0.75}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? colors.primarySurface : colors.card,
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <Text
                style={{
                  color: active ? colors.onPrimary : colors.textSecondary,
                  fontSize: 12.5,
                  fontFamily: active ? "AsapSemiBold" : "AsapRegular",
                }}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Registrar una cuenta por cobrar (trabajo, venta o ingreso pendiente). No mueve dinero hoy. */
export function ReceivableNewScreen() {
  const { colors } = useAppTheme();
  const { modules } = useModules();
  const done = useDone();
  const [contactId, setContactId] = useState<string | null>(null);
  const [counterparty, setCounterparty] = useState("");
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [earnedOn, setEarnedOn] = useState(() => todayLocalIso());
  const [dueDate, setDueDate] = useState("");
  const [remindDaysBefore, setRemindDaysBefore] = useState<number | null>(1);
  const [note, setNote] = useState("");

  const normAmount = normalizeMoneyInput(amount);
  const amountValid = !!normAmount && cmpMoney(normAmount, "0.00") > 0;
  const dueBeforeEarned = dueDate !== "" && isIsoDate(dueDate) && isIsoDate(earnedOn) && dueDate < earnedOn;
  const hasParty = !!contactId || counterparty.trim().length > 0;
  const valid = hasParty && concept.trim().length > 0 && amountValid && isIsoDate(earnedOn) && (dueDate === "" || (isIsoDate(dueDate) && !dueBeforeEarned));

  const save = useSubmit(async () =>
    api.createReceivable({
      ...(contactId ? { contactId } : { counterpartyName: counterparty.trim() }),
      concept: concept.trim(),
      amount: normAmount!,
      ...(categoryId ? { categoryId } : {}),
      earnedOn,
      ...(dueDate ? { dueDate, remindDaysBefore } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    }),
  );

  return (
    <Screen
      title="Por cobrar"
      footer={
        <Button
          title="Guardar"
          busy={save.busy}
          disabled={!valid}
          onPress={async () => {
            if (await save.submit()) {
              syncReminders().catch(() => {});
              done("/people");
            }
          }}
        />
      }
    >
      <Card>
        <Field label="Concepto" value={concept} onChangeText={(v) => { setConcept(v); save.resetKey(); }} placeholder="Ej. Trabajo del martes" autoCapitalize="sentences" maxLength={140} />
        <MoneyField label="Monto" value={amount} onChange={(v) => { setAmount(v); save.resetKey(); }} />
        {modules.people && (
          <ContactPicker
            label="Contacto (opcional)"
            value={contactId}
            optional
            clearLabel="Ninguno (escribir nombre)"
            onChange={(next) => {
              setContactId(next);
              if (next) setCounterparty("");
              save.resetKey();
            }}
          />
        )}
        {!contactId && (
          <Field
            label="Persona"
            value={counterparty}
            onChangeText={(v) => { setCounterparty(v); save.resetKey(); }}
            placeholder="Quién te debe"
            autoCapitalize="words"
            maxLength={100}
          />
        )}
        <CategoryPicker label="Categoría" kind="income" value={categoryId} onChange={(v) => { setCategoryId(v); save.resetKey(); }} />
        <DateField label="Fecha" value={earnedOn} onChange={(v) => { setEarnedOn(v); save.resetKey(); }} />
        <DateField label="Fecha de cobro" value={dueDate} optional onChange={(v) => { setDueDate(v); save.resetKey(); }} />
        {dueBeforeEarned && (
          <Txt size={12} color={colors.expenseStrong}>No puede ser anterior a la fecha registrada.</Txt>
        )}
        {dueDate !== "" && isIsoDate(dueDate) && !dueBeforeEarned && (
          <ReminderChips
            value={remindDaysBefore}
            onChange={(v) => { setRemindDaysBefore(v); save.resetKey(); }}
          />
        )}
        <Field label="Nota" value={note} onChangeText={(v) => { setNote(v); save.resetKey(); }} placeholder="Opcional" autoCapitalize="sentences" maxLength={240} />
      </Card>
      <Txt size={12} muted style={{ paddingHorizontal: 4 }}>
        No descuenta de tus cuentas; suma como ingreso al cobrar.
      </Txt>
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}

/** Detalle de una cuenta por cobrar: cobrar total/parcial como ingreso real, recordar por WhatsApp, revertir o anular. */
export function ReceivableDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const dialog = useDialog();
  const { colors } = useAppTheme();
  const q = useAsync(() => api.receivable(id), [id]);
  useFocusReload(q.reload);
  const [refreshing, setRefreshing] = useState(false);

  const [accountId, setAccountId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [paidOn, setPaidOn] = useState("");
  const [payNote, setPayNote] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  /** Borrador de la fecha de cobro y su aviso; null = no se está editando. */
  const [due, setDue] = useState<{ date: string; remind: number | null } | null>(null);

  const collect = useSubmit(async (key: string) => {
    const norm = payAmount.trim() ? normalizeMoneyInput(payAmount) : null;
    return api.collectReceivable(
      id,
      {
        accountId: accountId!,
        ...(norm ? { amount: norm } : {}),
        ...(paidOn ? { paidOn } : {}),
        ...(payNote.trim() ? { note: payNote.trim() } : {}),
      },
      key,
    );
  });

  const saveDue = useSubmit(async () =>
    api.updateReceivable(id, due!.date ? { dueDate: due!.date, remindDaysBefore: due!.remind } : { dueDate: null, remindDaysBefore: null }),
  );
  const cancel = useSubmit(async () => api.cancelReceivable(id, cancelReason.trim()));
  const reversePay = useSubmit(async (key: string, paymentId: string, reason: string) =>
    api.reverseReceivablePayment(paymentId, reason, key),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try { await q.reload(); } finally { setRefreshing(false); }
  };

  if (q.loading && !q.data) return <Screen title="Por cobrar"><SkeletonScreen /></Screen>;
  if (q.error || !q.data) return <Screen title="Por cobrar"><ErrorBox message={q.error ?? "No se encontró esta cuenta."} onRetry={q.reload} /></Screen>;

  const r = q.data;
  const activePayments = (r.payments ?? []).filter((p) => p.status === "active");
  const normPay = payAmount.trim() ? normalizeMoneyInput(payAmount) : null;
  const payBad = payAmount.trim() !== "" && (!normPay || cmpMoney(normPay, "0.00") <= 0 || cmpMoney(normPay, r.pending) > 0);
  const dueEarly = !!due && isIsoDate(due.date) && due.date < r.earnedOn;
  const dueOk = !!due && (due.date === "" || (isIsoDate(due.date) && !dueEarly));
  const editDue = () => { saveDue.setError(null); setDue(due ? null : { date: r.dueDate ?? "", remind: r.dueDate ? r.remindDaysBefore : 1 }); };
  const dateBad = paidOn !== "" && !isIsoDate(paidOn);

  const remindWhatsApp = () => {
    const dueTxt = r.dueDate ? ` (acordado para el ${humanDate(r.dueDate)})` : "";
    const text = `Hola ${r.counterpartyName}, te escribo para recordarte el pago pendiente de ${formatSoles(r.pending)} por "${r.concept}"${dueTxt}. ¡Gracias!`;
    void openWhatsApp(text, r.contactPhone);
  };

  return (
    <Screen title={r.concept} subtitle={r.counterpartyName} refreshing={refreshing} onRefresh={onRefresh}>
      <EditorialHeaderCard style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "AsapMedium" }}>
            {r.status === "paid" ? "Cobrado" : r.status === "cancelled" ? "Anulado" : "Pendiente"}
          </Text>
          <Chip
            status={r.status === "paid" ? "paid" : r.status === "cancelled" ? "converted" : r.overdue ? "overdue" : "partial"}
            label={r.status === "paid" ? "Cobrado" : r.status === "cancelled" ? "Anulado" : r.overdue ? "Vencido" : "Pendiente"}
          />
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: r.status === "open" ? colors.incomeStrong : colors.text, fontSize: 32, fontFamily: "AsapBold", fontVariant: ["tabular-nums"], letterSpacing: -0.5 }}>
          {formatSoles(r.status === "open" ? r.pending : r.amount)}
        </Text>
        <View style={{ flexDirection: "row", paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
          <View style={{ flex: 1 }}>
            <Txt size={11.5} muted>Total</Txt>
            <Txt bold size={15}>{formatSoles(r.amount)}</Txt>
          </View>
          <View style={{ flex: 1, paddingLeft: 14, borderLeftWidth: 1, borderLeftColor: colors.border }}>
            <Txt size={11.5} muted>Cobrado</Txt>
            <Txt bold size={15}>{formatSoles(r.paid)}</Txt>
          </View>
        </View>
      </EditorialHeaderCard>

      <Card>
        <KV label="Persona" value={r.counterpartyName} strong />
        <KV label="Fecha" value={humanDate(r.earnedOn)} />
        {(r.dueDate || r.status === "open") && <KV label="Fecha de cobro" value={r.dueDate ? humanDate(r.dueDate) : "Sin fecha"} />}
        {r.dueDate && <KV label="Recordatorio" value={reminderLabel(r.remindDaysBefore)} />}
        {r.status === "open" && !due && (
          <Button title={r.dueDate ? "Cambiar fecha o aviso" : "Poner fecha de cobro"} icon="calendar-outline" variant="secondary" size="small" onPress={editDue} />
        )}
        {r.status === "open" && due && (
          <View style={{ gap: 10 }}>
            <DateField label="Fecha de cobro" value={due.date} optional onChange={(v) => setDue({ ...due, date: v })} />
            {dueEarly && <Txt size={12} color={colors.expenseStrong}>No puede ser anterior a la fecha registrada.</Txt>}
            {due.date !== "" && dueOk && <ReminderChips value={due.remind} disabled={saveDue.busy} onChange={(v) => setDue({ ...due, remind: v })} />}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Cancelar" variant="secondary" onPress={editDue} /></View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Guardar"
                  busy={saveDue.busy}
                  disabled={!dueOk}
                  onPress={async () => {
                    if (await saveDue.submit()) {
                      setDue(null);
                      syncReminders().catch(() => {});
                      void q.reload();
                    }
                  }}
                />
              </View>
            </View>
            {saveDue.error && <Notice tone="err">{saveDue.error}</Notice>}
          </View>
        )}
        {r.category && <KV label="Categoría" value={r.category.name} />}
        {r.note && <KV label="Nota" value={r.note} />}
        {r.cancelReason && <KV label="Motivo" value={r.cancelReason} />}
      </Card>

      {r.status === "open" && (
        <Button
          title="Recordar por WhatsApp"
          variant="secondary"
          icon="logo-whatsapp"
          onPress={remindWhatsApp}
        />
      )}

      {r.status === "open" && (
        <Card>
          <Txt bold size={15}>Registrar cobro</Txt>
          <AccountPicker label="Cuenta" value={accountId} excludeTypes={["credit"]} onChange={(v) => { setAccountId(v); collect.resetKey(); }} />
          <MoneyField label="Monto" value={payAmount} optional placeholder={formatSoles(r.pending)} onChange={(v) => { setPayAmount(v); collect.resetKey(); }} />
          {payBad && <Txt size={12} color={colors.expenseStrong}>Ingresa un monto entre S/ 0.01 y {formatSoles(r.pending)}.</Txt>}
          <DateField label="Fecha" value={paidOn} optional onChange={(v) => { setPaidOn(v); collect.resetKey(); }} />
          <Field label="Nota" value={payNote} onChangeText={(v) => { setPayNote(v); collect.resetKey(); }} placeholder="Opcional" autoCapitalize="sentences" maxLength={200} />
          <Button
            title={payAmount.trim() && normPay && cmpMoney(normPay, r.pending) < 0 ? `Cobrar ${formatSoles(normPay)}` : `Cobrar ${formatSoles(r.pending)}`}
            icon="cash-outline"
            busy={collect.busy}
            disabled={!accountId || payBad || dateBad}
            onPress={async () => {
              if (await collect.submit()) {
                setPayAmount("");
                setPaidOn("");
                setPayNote("");
                syncReminders().catch(() => {});
                await q.reload();
              }
            }}
          />
          {collect.error && <Notice tone="err">{collect.error}</Notice>}
        </Card>
      )}

      <Heading>Cobros</Heading>
      {(r.payments ?? []).length === 0 ? (
        <Card><Txt muted>Sin cobros todavía.</Txt></Card>
      ) : (r.payments ?? []).map((p) => (
        <Card key={p.id} row>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <TouchableOpacity onPress={() => router.push(`/operation/${p.operationId}` as never)} style={{ flex: 1 }}>
              <Txt bold size={14} color={p.status === "reversed" ? colors.textSecondary : colors.incomeStrong}>
                +{formatSoles(p.amount)}{p.status === "reversed" ? " (revertido)" : ""}
              </Txt>
              <Txt size={12} muted>
                {humanDate(p.paidOn)}{p.accountName ? ` · ${p.accountName}` : ""}{p.note ? ` · ${p.note}` : ""}
              </Txt>
            </TouchableOpacity>
            {p.status === "active" && (
              <Button
                title="Revertir"
                variant="secondary"
                size="small"
                busy={reversePay.busy}
                onPress={async () => {
                  const ok = await dialog.confirm({
                    title: "¿Revertir cobro?",
                    message: "Se revertirá el ingreso en tu cuenta y el monto volverá a quedar pendiente.",
                    confirmLabel: "Revertir",
                    danger: true,
                  });
                  if (ok && await reversePay.submit(p.id, "Revertido desde Por cobrar")) {
                    syncReminders().catch(() => {});
                    void q.reload();
                  }
                }}
              />
            )}
          </View>
        </Card>
      ))}
      {reversePay.error && <Notice tone="err">{reversePay.error}</Notice>}

      {r.status === "open" && activePayments.length === 0 && (
        showCancel ? (
          <Card>
            <Txt bold size={14}>Anular</Txt>
            <ReasonField value={cancelReason} onChange={setCancelReason} label="Motivo" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Cancelar" variant="secondary" onPress={() => setShowCancel(false)} /></View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Confirmar"
                  variant="danger"
                  busy={cancel.busy}
                  disabled={!cancelReason.trim()}
                  onPress={async () => {
                    if (await cancel.submit()) {
                      setShowCancel(false);
                      syncReminders().catch(() => {});
                      void q.reload();
                    }
                  }}
                />
              </View>
            </View>
            {cancel.error && <Notice tone="err">{cancel.error}</Notice>}
          </Card>
        ) : (
          <Button title="Anular cuenta" variant="outlineDanger" icon="close-circle-outline" onPress={() => setShowCancel(true)} />
        )
      )}
    </Screen>
  );
}
