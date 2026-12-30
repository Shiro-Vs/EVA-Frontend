import React from "react";
import { Platform, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api } from "../../api/client";
import { Button, Card, Chip, ErrorBox, Heading, KV, LinkRow, Money, RowLink, Screen, Txt } from "../../components/v1/ui";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync } from "../../hooks/useAsync";
import { useFocusReload } from "../../hooks/useFocusReload";
import { chargeChip, humanDate, humanRange } from "../../utils/dates";
import { cmpMoney, formatSoles } from "../../utils/money";
import { openWhatsApp, shareText } from "../../utils/share";
import { SkeletonScreen } from "../../components/common/Skeleton";

export default function ContactDetailScreen({ contactId }: { contactId: string }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const st = useAsync(() => api.contactStatement(contactId), [contactId]);
  const credit = useAsync(() => api.contactCredit(contactId), [contactId]);
  const contacts = useAsync(() => api.contacts(), []);
  const reload = React.useCallback(() => { void st.reload(); void credit.reload(); }, [st.reload, credit.reload]);
  useFocusReload(reload);
  const [copied, setCopied] = React.useState(false);

  if (st.loading && !st.data) return <Screen title="Contacto"><SkeletonScreen /></Screen>;
  if (st.error || !st.data) return <Screen title="Contacto"><ErrorBox message={st.error ?? "No se encontró el contacto."} onRetry={st.reload} /></Screen>;
  const s = st.data;
  const owes = cmpMoney(s.totals.pending, "0.00") > 0;
  const phone = contacts.data?.find((c) => c.id === contactId)?.phone ?? null;
  const receivables = s.receivables ?? [];
  const openLoans = (s.loans ?? []).filter((l) => l.status === "open");

  return (
    <Screen title={s.contact.name} footer={<Button title="Registrar cobro" icon="cash-outline" onPress={() => router.push({ pathname: "/receipt/new", params: { contactId } })} />}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Card style={{ flex: 1 }}><Txt muted size={13}>Pendiente</Txt><Money value={s.totals.pending} size={24} numberOfLines={1} adjustsFontSizeToFit tone={owes ? "expense" : undefined} />{cmpMoney(s.totals.overdue, "0.00") > 0 && <Txt size={12} muted>{formatSoles(s.totals.overdue)} vencido</Txt>}</Card>
        <Card style={{ flex: 1 }}><Txt muted size={13}>Saldo a favor</Txt><Money value={credit.data?.total ?? "0.00"} size={24} numberOfLines={1} adjustsFontSizeToFit tone="income" />{cmpMoney(s.totals.creditReserved, "0.00") > 0 && <Txt size={12} muted>{formatSoles(s.totals.creditReserved)} reservado</Txt>}</Card>
      </View>

      {s.services.length === 0 && openLoans.length === 0 && receivables.length === 0 && <Card><Txt muted>Sin servicios ni préstamos todavía.</Txt></Card>}
      {s.services.map((svc) => (
        <View key={svc.subscriptionId} style={{ gap: 8 }}>
          <Heading>{svc.name}</Heading>
          <Card outlined>
            {svc.seats.map((seat) => <KV key={seat.seatId} label={`${seat.label} · cuota ${formatSoles(seat.quota)}`} value={cmpMoney(seat.pending, "0.00") > 0 ? `debe ${formatSoles(seat.pending)}` : "al día"} />)}
          </Card>
          {svc.charges.map((c) => (
            <Card key={c.obligationId} row>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Txt bold size={14}>{c.seatLabel} · {humanRange(c.cycle.start, c.cycle.end)}</Txt>
                  <Txt size={12} muted>Vence el {humanDate(c.dueDate)} · cargo {formatSoles(c.net)}{c.applied !== "0.00" ? ` · pagado ${formatSoles(c.applied)}` : ""}</Txt>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Chip status={chargeChip(c)} />
                  <Money value={c.pending} size={14} />
                </View>
              </View>
            </Card>
          ))}
        </View>
      ))}

      {receivables.length > 0 && (
        <View style={{ gap: 8 }}>
          <Heading>Cuentas por cobrar</Heading>
          {receivables.map((r) => (
            <RowLink key={r.id} onPress={() => router.push(`/receivable/${r.id}` as never)}>
              <Ionicons name="cash-outline" size={22} color={colors.incomeStrong} />
              <View style={{ flex: 1 }}>
                <Txt bold>{r.concept}</Txt>
                <Txt size={12} muted>{r.dueDate ? `${r.overdue ? "Venció" : "Vence"} el ${humanDate(r.dueDate)}` : `Del ${humanDate(r.earnedOn)}`}</Txt>
              </View>
              <Money value={r.pending} size={14} tone="income" />
            </RowLink>
          ))}
        </View>
      )}

      {openLoans.length > 0 && (
        <View style={{ gap: 8 }}>
          <Heading>Préstamos activos</Heading>
          {openLoans.map((l) => {
            const isLent = l.direction !== "borrowed";
            return (
              <RowLink key={l.id} onPress={() => router.push(`/loan/${l.id}` as never)}>
                <Ionicons name={isLent ? "arrow-up-circle-outline" : "arrow-down-circle-outline"} size={22} color={isLent ? colors.incomeStrong : colors.expenseStrong} />
                <View style={{ flex: 1 }}>
                  <Txt bold>{isLent ? "Le prestaste" : "Te prestó"}</Txt>
                  <Txt size={12} muted>Desde {humanDate(l.openedOn)} · capital {formatSoles(l.principal)}</Txt>
                </View>
                <Money value={l.pending} size={14} tone={isLent ? "income" : "expense"} />
              </RowLink>
            );
          })}
        </View>
      )}

      {(credit.data?.reservations ?? []).length > 0 && (
        <>
          <Heading>Crédito reservado</Heading>
          <Card outlined>
            {credit.data!.reservations.map((r) => <KV key={r.id} label={`Para ${r.subscriptionName}`} value={formatSoles(r.amount)} />)}
          </Card>
        </>
      )}

      <View>
        <LinkRow title="Cobros registrados" icon="receipt-outline" onPress={() => router.push(`/contact/${contactId}/receipts` as never)} />
        <LinkRow title="Convertir deuda en préstamo" icon="swap-horizontal-outline" onPress={() => router.push(`/contact/${contactId}/convert` as never)} />
        <LinkRow title="Préstamos" icon="cash-outline" onPress={() => router.push({ pathname: "/loans", params: { contactId } })} />
      {owes && (
        <LinkRow title="Recordar por WhatsApp" icon="logo-whatsapp" onPress={async () => { const ok = await openWhatsApp(s.shareText, phone); if (!ok) await shareText(s.shareText); }} />
      )}
      <LinkRow title={copied ? (Platform.OS === "web" ? "Texto listo para pegar" : "Estado compartido") : "Compartir estado de cuenta"} icon="share-outline" onPress={async () => { await shareText(s.shareText); setCopied(true); setTimeout(() => setCopied(false), 2500); }} />
      </View>
      <Txt size={12} muted>Prepara un texto discreto para ti: EVA no envía mensajes por su cuenta.</Txt>
    </Screen>
  );
}
