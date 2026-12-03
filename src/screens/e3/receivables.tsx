import React, { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api } from "../../api/client";
import { EditorialHeaderCard } from "../../components/v1/EditorialHeaderCard";
import { AccountPicker, CategoryPicker, Choice, DateField, MoneyField, ReasonField } from "../../components/v1/forms";
import { Button, Card, Chip, ErrorBox, Field, Heading, KV, Loading, Notice, Screen, Txt } from "../../components/v1/ui";
import { useDialog } from "../../context/DialogContext";
import { useModules } from "../../context/ModulesContext";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { useDone } from "../../hooks/useDone";
import { useFocusReload } from "../../hooks/useFocusReload";
import { humanDate, isIsoDate, todayLocalIso } from "../../utils/dates";
import { cmpMoney, formatSoles, normalizeMoneyInput } from "../../utils/money";
import { openWhatsApp } from "../../utils/share";

/** Registrar una cuenta por cobrar (trabajo, venta o ingreso pendiente). No mueve dinero hoy. */
export function ReceivableNewScreen() {
  const { colors } = useAppTheme();
  const { modules } = useModules();
  const done = useDone();
  const contacts = useAsync(() => (modules.people ? api.contacts() : Promise.resolve([])), [modules.people]);
  const [contactId, setContactId] = useState<string | null>(null);
  const [counterparty, setCounterparty] = useState("");
  const [concept, setConcept] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [earnedOn, setEarnedOn] = useState(() => todayLocalIso());
  const [dueDate, setDueDate] = useState("");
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
      ...(dueDate ? { dueDate } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    }),
  );

  const activeContacts = (contacts.data ?? []).filter((c) => c.status === "active");

  return (
    <Screen
      title="Nueva cuenta por cobrar"
      subtitle="No descuenta dinero de tus cuentas"
      footer={
        <Button
          title="Guardar"
          busy={save.busy}
          disabled={!valid}
          onPress={async () => {
            if (await save.submit()) done("/people");
          }}
        />
      }
    >
      <Card>
        <Field label="Concepto" value={concept} onChangeText={(v) => { setConcept(v); save.resetKey(); }} placeholder="Ej. Trabajo del martes, diseño web…" autoCapitalize="sentences" maxLength={140} />
        <MoneyField label="Monto por cobrar" value={amount} onChange={(v) => { setAmount(v); save.resetKey(); }} />
        {modules.people && activeContacts.length > 0 && (
          <Choice
            select
            label="Persona (opcional si escribes nombre abajo)"
            value={contactId}
            onChange={(v) => {
              const next = v === contactId ? null : v;
              setContactId(next);
              if (next) setCounterparty("");
              save.resetKey();
            }}
            options={activeContacts.map((c) => ({ id: c.id, label: c.name }))}
          />
        )}
        {!contactId && (
          <Field
            label="Quién te debe"
            value={counterparty}
            onChangeText={(v) => { setCounterparty(v); save.resetKey(); }}
            placeholder="Ej. Carlos, Empresa X…"
            autoCapitalize="words"
            maxLength={100}
          />
        )}
        <CategoryPicker label="Categoría de ingreso (opcional)" value={categoryId} onChange={(v) => { setCategoryId(v); save.resetKey(); }} />
        <DateField label="Fecha del trabajo / acuerdo" value={earnedOn} onChange={(v) => { setEarnedOn(v); save.resetKey(); }} />
        <DateField label="Fecha estimada de cobro" value={dueDate} optional onChange={(v) => { setDueDate(v); save.resetKey(); }} />
        {dueBeforeEarned && (
          <Txt size={12} color={colors.expenseStrong}>La fecha de cobro no puede ser anterior a la fecha del trabajo.</Txt>
        )}
        <Field label="Nota (opcional)" value={note} onChangeText={(v) => { setNote(v); save.resetKey(); }} autoCapitalize="sentences" maxLength={240} />
      </Card>
      <Notice tone="info">
        Esta cuenta no mueve tu saldo hoy. Cuando te paguen, entra aquí y toca «Cobrar» para registrar el ingreso real en tu cuenta.
      </Notice>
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

  const cancel = useSubmit(async () => api.cancelReceivable(id, cancelReason.trim()));
  const reversePay = useSubmit(async (key: string, paymentId: string, reason: string) =>
    api.reverseReceivablePayment(paymentId, reason, key),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try { await q.reload(); } finally { setRefreshing(false); }
  };

  if (q.loading && !q.data) return <Screen title="Por cobrar"><Loading /></Screen>;
  if (q.error || !q.data) return <Screen title="Por cobrar"><ErrorBox message={q.error ?? "No se encontró la cuenta por cobrar."} onRetry={q.reload} /></Screen>;

  const r = q.data;
  const activePayments = (r.payments ?? []).filter((p) => p.status === "active");
  const normPay = payAmount.trim() ? normalizeMoneyInput(payAmount) : null;
  const payBad = payAmount.trim() !== "" && (!normPay || cmpMoney(normPay, "0.00") <= 0 || cmpMoney(normPay, r.pending) > 0);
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
            {r.status === "paid" ? "Cobrado completo" : r.status === "cancelled" ? "Anulado" : "Falta cobrar"}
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
            <Txt size={11.5} muted>Total acordado</Txt>
            <Txt bold size={15}>{formatSoles(r.amount)}</Txt>
          </View>
          <View style={{ flex: 1, paddingLeft: 14, borderLeftWidth: 1, borderLeftColor: colors.border }}>
            <Txt size={11.5} muted>Ya cobrado</Txt>
            <Txt bold size={15}>{formatSoles(r.paid)}</Txt>
          </View>
        </View>
      </EditorialHeaderCard>

      <Card>
        <KV label="Persona" value={r.counterpartyName} strong />
        <KV label="Fecha del acuerdo" value={humanDate(r.earnedOn)} />
        {r.dueDate && <KV label="Fecha estimada de cobro" value={humanDate(r.dueDate)} />}
        {r.category && <KV label="Categoría" value={r.category.name} />}
        {r.note && <KV label="Nota" value={r.note} />}
        {r.cancelReason && <KV label="Motivo de anulación" value={r.cancelReason} />}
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
          <Txt size={12} muted>Entrará como un ingreso real en tu cuenta (puedes cobrar el total o un adelanto).</Txt>
          <AccountPicker label="Entra a la cuenta" value={accountId} excludeTypes={["credit"]} onChange={(v) => { setAccountId(v); collect.resetKey(); }} />
          <MoneyField label={`Monto recibido (vacío = ${formatSoles(r.pending)})`} value={payAmount} optional onChange={(v) => { setPayAmount(v); collect.resetKey(); }} />
          {payBad && <Txt size={12} color={colors.expenseStrong}>Ingresa un monto entre S/ 0.01 y {formatSoles(r.pending)}.</Txt>}
          <DateField label="Fecha del cobro (hoy si vacío)" value={paidOn} optional onChange={(v) => { setPaidOn(v); collect.resetKey(); }} />
          <Field label="Nota (opcional)" value={payNote} onChangeText={(v) => { setPayNote(v); collect.resetKey(); }} autoCapitalize="sentences" maxLength={200} />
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
                await q.reload();
              }
            }}
          />
          {collect.error && <Notice tone="err">{collect.error}</Notice>}
        </Card>
      )}

      <Heading>Cobros recibidos</Heading>
      {(r.payments ?? []).length === 0 ? (
        <Card><Txt muted>Aún no has registrado ningún cobro.</Txt></Card>
      ) : (r.payments ?? []).map((p) => (
        <Card key={p.id} outlined>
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
                    title: "¿Revertir este cobro?",
                    message: "Se revertirá el ingreso en tu cuenta y este monto volverá a quedar pendiente por cobrar.",
                    confirmLabel: "Revertir",
                    danger: true,
                  });
                  if (ok && await reversePay.submit(p.id, "Revertido desde Por cobrar")) {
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
            <Txt bold size={14}>Anular cuenta por cobrar</Txt>
            <ReasonField value={cancelReason} onChange={setCancelReason} label="Motivo" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Cancelar" variant="secondary" onPress={() => setShowCancel(false)} /></View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Confirmar anulación"
                  variant="danger"
                  busy={cancel.busy}
                  disabled={!cancelReason.trim()}
                  onPress={async () => {
                    if (await cancel.submit()) {
                      setShowCancel(false);
                      void q.reload();
                    }
                  }}
                />
              </View>
            </View>
            {cancel.error && <Notice tone="err">{cancel.error}</Notice>}
          </Card>
        ) : (
          <Button title="Anular cuenta por cobrar" variant="outlineDanger" icon="close-circle-outline" onPress={() => setShowCancel(true)} />
        )
      )}
    </Screen>
  );
}
