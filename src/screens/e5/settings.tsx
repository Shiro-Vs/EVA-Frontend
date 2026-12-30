import React, { useCallback, useEffect, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { api } from "../../api/client";
import type { CardId, LeadKind, Preferences } from "../../api/types";
import { Choice } from "../../components/v1/forms";
import { Badge, Button, Card, ErrorBox, Field, Heading, Notice, Screen, Txt, SwitchRow } from "../../components/v1/ui";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { humanDate } from "../../utils/dates";
import { MultiChoice } from "../e4/shared";
import { useLock } from "../../security/LockGate";
import { permissionStatus, requestPermission, scheduledCount, syncReminders, type Permission } from "../../notifications/scheduler";
import { SkeletonList } from "../../components/common/Skeleton";
import { NotificationTestSection } from "../../notifications/NotificationTestSection"; // TEMPORAL: borrar al terminar las pruebas

const isHHMM = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function Row({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return <SwitchRow label={label} hint={hint} value={value} onValueChange={onChange} />;
}

// ───────────────────────── Qué mostrar en Inicio ─────────────────────────

/** Lo que se puede encender o apagar en Inicio (campanita, próximos vencimientos y presupuestos). Lo demás es fijo. */
const HOME_CARDS: Array<{ id: CardId; title: string; hint: string }> = [
  { id: "pending_collections", title: "Cobros pendientes", hint: "Cuánto te deben y qué está vencido" },
  { id: "upcoming_payments", title: "Próximos pagos", hint: "Recurrentes, tarjetas y cuotas del banco" },
  { id: "renewals", title: "Próximas renovaciones", hint: "Servicios que se renuevan pronto" },
  { id: "budgets", title: "Presupuestos", hint: "Cuánto llevas usado y aviso al acercarte al límite" },
  { id: "capture_pending", title: "Por revisar", hint: "Comprobantes y movimientos sin categoría" },
];

export function DashboardSettingsScreen() {
  const prefs = useAsync(() => api.preferences(), []);
  const [cards, setCards] = useState<Array<{ id: CardId; enabled: boolean }> | null>(null);
  useEffect(() => { if (prefs.data) setCards(prefs.data.dashboard.cards); }, [prefs.data]);
  const [saved, setSaved] = useState(false);
  const save = useSubmit(async () => { await api.savePreferences({ dashboard: { cards: cards! } }); setSaved(true); });
  if (!cards) return <Screen title="Qué mostrar en Inicio">{prefs.error ? <ErrorBox message={prefs.error} onRetry={prefs.reload} /> : <SkeletonList />}</Screen>;
  return (
    <Screen title="Qué mostrar en Inicio" subtitle="Tus cuentas y el resumen del mes siempre están" footer={<Button title="Guardar" busy={save.busy} onPress={save.submit} />}>
      <Card>
        {HOME_CARDS.filter((h) => cards.some((c) => c.id === h.id)).map((h) => (
          <Row key={h.id} label={h.title} hint={h.hint} value={cards.some((c) => c.id === h.id && c.enabled)} onChange={(v) => { setCards(cards.map((x) => (x.id === h.id ? { ...x, enabled: v } : x))); setSaved(false); }} />
        ))}
      </Card>
      {saved && <Notice tone="ok">Guardado.</Notice>}
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}

// ───────────────────────── Avisos ─────────────────────────

const KIND_LABEL: Record<string, string> = {
  renewal: "Renovaciones de servicios",
  collection: "Cobros pendientes",
  recurring: "Movimientos recurrentes",
  loan: "Cuotas de préstamos bancarios",
  card: "Pagos de tarjetas de crédito",
};
const DEFAULT_CARD_KIND: LeadKind = { enabled: true, leadDays: [3, 1, 0] };
const LEADS = [0, 1, 2, 3, 5, 7];

export function NotificationsSettingsScreen() {
  const prefs = useAsync(() => api.preferences(), []);
  const rem = useAsync(() => api.reminders(14), []);
  const [n, setN] = useState<Preferences["notifications"] | null>(null);
  const [saved, setSaved] = useState(false);
  const [perm, setPerm] = useState<Permission>("undetermined");
  const [scheduled, setScheduled] = useState<number | null>(null);

  const refreshDevice = useCallback(() => {
    permissionStatus().then(setPerm).catch(() => {});
    scheduledCount().then(setScheduled).catch(() => {});
  }, []);

  useEffect(() => {
    refreshDevice();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") refreshDevice(); });
    return () => sub.remove();
  }, [refreshDevice]);

  useEffect(() => {
    if (prefs.data) {
      const notif = prefs.data.notifications;
      setN({ ...notif, kinds: { ...notif.kinds, card: notif.kinds.card ?? DEFAULT_CARD_KIND } });
    }
  }, [prefs.data]);
  const allow = useSubmit(async () => {
    const p = await requestPermission();
    setPerm(p);
    if (p === "granted") await syncReminders();
    refreshDevice();
  });
  const set = (patch: Partial<Preferences["notifications"]>) => { setN((x) => (x ? { ...x, ...patch } : x)); setSaved(false); };
  const setKind = (k: keyof Preferences["notifications"]["kinds"], v: Partial<LeadKind>) => { setN((x) => (x ? { ...x, kinds: { ...x.kinds, [k]: { ...(x.kinds[k] as LeadKind), ...v } } } : x)); setSaved(false); };
  const valid = !!n && isHHMM(n.time) && (!n.quiet || (isHHMM(n.quiet.from) && isHHMM(n.quiet.to)));
  const save = useSubmit(async () => {
    await api.savePreferences({ notifications: n! });
    setSaved(true);
    await rem.reload();
    await syncReminders().catch(() => {});
    refreshDevice();
  });
  if (!n) return <Screen title="Avisos">{prefs.error ? <ErrorBox message={prefs.error} onRetry={prefs.reload} /> : <SkeletonList />}</Screen>;
  return (
    <Screen title="Avisos" subtitle="EVA nunca envía mensajes a otras personas" footer={<Button title="Guardar" busy={save.busy} disabled={!valid} onPress={save.submit} />}>
      {perm === "unsupported" ? <Notice tone="info">Las notificaciones solo funcionan en la app instalada en tu teléfono.</Notice> : perm !== "granted" && (
        <Card>
          <Txt bold>Permiso de notificaciones</Txt>
          <Txt size={13}>{perm === "denied" ? "Las notificaciones están bloqueadas: actívalas en los ajustes del teléfono para esta app." : "Para avisarte necesitamos tu permiso."}</Txt>
          {perm === "denied" ? (
            <Button title="Abrir ajustes del teléfono" icon="settings-outline" variant="secondary" onPress={() => { void Linking.openSettings(); }} />
          ) : (
            <Button title="Permitir notificaciones" busy={allow.busy} onPress={allow.submit} />
          )}
        </Card>
      )}

      {/* TEMPORAL: quitar apartado de prueba cuando termine la verificación */}
      <NotificationTestSection discreet={n.discreet} perm={perm} scheduledCount={scheduled} onSyncDone={refreshDevice} />

      <Heading>Configuración</Heading>
      <Card>
        <Row label="Activar avisos" value={n.enabled} onChange={(v) => set({ enabled: v })} />
        <Row label="Texto discreto" hint="Sin nombres ni importes en la notificación" value={n.discreet} onChange={(v) => set({ discreet: v })} />
        <Row label="Repetir lo vencido cada día" value={n.repeatOverdue} onChange={(v) => set({ repeatOverdue: v })} />
        <Field label="Hora del aviso · HH:MM" value={n.time} onChangeText={(v) => set({ time: v })} placeholder="09:00" keyboardType="numbers-and-punctuation" error={isHHMM(n.time) ? undefined : "Hora inválida"} />
        <Row label="Horario silencioso" value={!!n.quiet} onChange={(v) => set({ quiet: v ? { from: "22:00", to: "07:00" } : null })} />
        {n.quiet && (
          <>
            <Field label="Desde · HH:MM" value={n.quiet.from} onChangeText={(v) => set({ quiet: { ...n.quiet!, from: v } })} keyboardType="numbers-and-punctuation" error={isHHMM(n.quiet.from) ? undefined : "Hora inválida"} />
            <Field label="Hasta · HH:MM" value={n.quiet.to} onChangeText={(v) => set({ quiet: { ...n.quiet!, to: v } })} keyboardType="numbers-and-punctuation" error={isHHMM(n.quiet.to) ? undefined : "Hora inválida"} />
          </>
        )}
      </Card>
      {(["renewal", "collection", "recurring", "loan", "card"] as const).map((k) => (
        <Card key={k}>
          <Row label={KIND_LABEL[k]!} value={n.kinds[k].enabled} onChange={(v) => setKind(k, { enabled: v })} />
          {n.kinds[k].enabled && <MultiChoice label="Avisar con anticipación de (días)" options={LEADS.map((d) => ({ id: String(d), label: d === 0 ? "El mismo día" : `${d} día${d > 1 ? "s" : ""}` }))} value={n.kinds[k].leadDays.map(String)} onChange={(v) => setKind(k, { leadDays: v.map(Number).sort((a, b) => b - a).slice(0, 5) })} />}
        </Card>
      ))}
      <Card>
        <Row label="Presupuestos que llegan a un umbral" value={n.kinds.budget.enabled} onChange={(v) => { setN({ ...n, kinds: { ...n.kinds, budget: { enabled: v } } }); setSaved(false); }} />
        <Row label="Propuestas de captura por revisar" value={n.kinds.capture.enabled} onChange={(v) => { setN({ ...n, kinds: { ...n.kinds, capture: { enabled: v } } }); setSaved(false); }} />
      </Card>
      {saved && <Notice tone="ok">Guardado.</Notice>}
      {save.error && <Notice tone="err">{save.error}</Notice>}

      <Heading>Lo que te avisaría (próximos 14 días)</Heading>
      {rem.loading && !rem.data ? <SkeletonList /> : !rem.data?.enabled ? <Txt size={13} muted>Los avisos están apagados.</Txt> : rem.data.items.length === 0 ? <Txt size={13} muted>Nada por avisar.</Txt> : rem.data.items.map((r) => (
        <Card key={r.id} row>
          <Txt bold size={13}>{r.title}</Txt>
          {r.detail && <Txt size={12}>{r.detail}</Txt>}
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            {r.dueDate && <Badge text={`Vence ${humanDate(r.dueDate)}`} />}
            {r.overdue && <Badge text="Vencido" tone="danger" />}
            {r.fireAt.map((f) => <Badge key={f} text={`Aviso ${humanDate(f.slice(0, 10))} ${f.slice(11, 16)}`} tone="info" />)}
          </View>
        </Card>
      ))}
      <Notice tone="info">Esta lista es lo que el servidor calcula; la app programa los avisos automáticamente al abrirse y al guardar. Se borran al cerrar sesión.</Notice>
    </Screen>
  );
}

// ───────────────────────── Bloqueo y captura ─────────────────────────

const LOCKS: Array<[number, string]> = [[0, "Al salir de la app"], [60, "1 minuto"], [300, "5 minutos"], [900, "15 minutos"], [3600, "1 hora"]];

export function GeneralSettingsScreen() {
  const prefs = useAsync(() => api.preferences(), []);
  const [p, setP] = useState<Preferences | null>(null);
  const [saved, setSaved] = useState(false);
  const lock = useLock();
  useEffect(() => { if (prefs.data) setP(prefs.data); }, [prefs.data]);
  const save = useSubmit(async () => { await api.savePreferences({ security: p!.security, capture: p!.capture }); setSaved(true); await lock.refresh(); });
  if (!p) return <Screen title="Bloqueo y captura">{prefs.error ? <ErrorBox message={prefs.error} onRetry={prefs.reload} /> : <SkeletonList />}</Screen>;
  const upd = (patch: Partial<Preferences>) => { setP({ ...p, ...patch }); setSaved(false); };
  return (
    <Screen title="Bloqueo y captura" footer={<Button title="Guardar" busy={save.busy} onPress={save.submit} />}>
      <Card>
        <Choice label="Volver a pedir el PIN o la huella tras estar en segundo plano" value={String(p.security.lockAfterSeconds)} onChange={(v) => upd({ security: { lockAfterSeconds: Number(v) } })} options={LOCKS.map(([s, l]) => ({ id: String(s), label: l }))} />
        <Txt size={12} muted>El PIN y la huella se configuran en cada teléfono y no reemplazan tu inicio de sesión.</Txt>
      </Card>
      <Card>
        <Choice label="Revisar propuestas de captura" value={p.capture.reviewMode} onChange={(v) => upd({ capture: { ...p.capture, reviewMode: v } })} options={[{ id: "individual", label: "Una por una" }, { id: "batch", label: "En lote" }]} />
        <Choice label="Posibles duplicados" value={p.capture.duplicates} onChange={(v) => upd({ capture: { ...p.capture, duplicates: v } })} options={[{ id: "separate", label: "Separados con advertencia" }, { id: "grouped", label: "Agrupados como posible coincidencia" }]} />
      </Card>
      {saved && <Notice tone="ok">Guardado.</Notice>}
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}
