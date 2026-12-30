import React, { useCallback, useEffect, useRef, useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { api, errorMessage } from "../../api/client";
import type { AccountType, Preview } from "../../api/types";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { humanDate, isIsoDate, todayLocalIso } from "../../utils/dates";
import { formatSoles, normalizeMoneyInput } from "../../utils/money";
import { control, hitSlopFor } from "../../constants/Layout";
import { Button, Card, Field, Loading, Notice, Txt } from "./ui";
import { SelectField, type SelectOption } from "./Select";
import { DateInput } from "./DatePicker";
import { resolveCategoryVisual } from "../../constants/categories";

// Bloques de formulario compartidos por las pantallas de la Entrega 2. Cada pantalla pide exactamente los campos que
// exige la API (docs 13); el aspecto se afinará después.

export function Label({ children }: { children: React.ReactNode }) {
  return <Txt size={13} muted style={{ marginBottom: 6, fontFamily: "AsapSemiBold" }}>{children}</Txt>;
}

/** Selección única con chips. */
/** Hasta 4 opciones se muestran como etiquetas; con más (o con `select`) se usa un selector que no crece con la lista. */
export function Choice<T extends string>({ label, options, value, onChange, select, inline }: { label?: string; options: Array<{ id: T; label: string; hint?: string }>; value: T | null; onChange: (v: T) => void; select?: boolean; inline?: boolean }) {
  const { colors } = useAppTheme();
  if (select || options.length > 4) return <SelectField label={label} options={options} value={value} onChange={onChange} inline={inline} />;
  return (
    <View style={{ marginBottom: 4 }}>
      {label && <Label>{label}</Label>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <TouchableOpacity key={o.id} onPress={() => onChange(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              hitSlop={hitSlopFor(control.chip)}
              style={{ paddingHorizontal: 12, paddingVertical: 6, minHeight: control.chip, justifyContent: "center", borderRadius: o.hint ? 16 : 99, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? `${colors.primary}1A` : "transparent" }}>
              <Text style={{ color: on ? colors.primary : colors.text, fontFamily: "AsapMedium", fontSize: 13, flexShrink: 1 }}>{o.label}</Text>
              {o.hint ? <Text style={{ color: colors.textSecondary, fontFamily: "Asap", fontSize: 11, flexShrink: 1 }}>{o.hint}</Text> : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/** Cuentas activas para elegir. Preselecciona la predeterminada. */
export function AccountPicker({ label = "Cuenta", value, onChange, exclude, excludeTypes }: { label?: string; value: string | null; onChange: (id: string) => void; exclude?: string | null; excludeTypes?: AccountType[] }) {
  const accounts = useAsync(() => api.accounts(), [], { cached: true });
  const list = (accounts.data ?? []).filter((a) => a.status === "active" && a.id !== exclude && !(excludeTypes && excludeTypes.includes(a.type)));
  const valid = !!value && list.some((a) => a.id === value);
  const autoPicked = useRef<string | null>(null); // elegida por la app a partir de la lista guardada, no por la persona
  useEffect(() => {
    if (!accounts.data) return;
    const suggested = (list.find((a) => a.isDefault) ?? list[0])?.id;
    if (accounts.stale) {
      // La lista guardada puede no tener una cuenta recién creada: propone una, pero nunca cambia la que ya venía elegida.
      if (!value && suggested) { autoPicked.current = suggested; onChange(suggested); }
      return;
    }
    const replaceable = !valid || autoPicked.current === value;
    autoPicked.current = null;
    if (replaceable && suggested && suggested !== value) onChange(suggested);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid, list.length, accounts.data, accounts.stale]);
  if ((accounts.loading && !accounts.data) || (accounts.stale && !!value && !valid)) return <Loading />;
  if (accounts.error) return <Notice tone="err">{accounts.error}</Notice>;
  if (list.length === 0) return <Notice tone="warn">{excludeTypes?.includes("credit") ? "Necesitas una cuenta que no sea tarjeta de crédito para registrar un ingreso." : "Primero crea una cuenta desde Inicio."}</Notice>;
  return <SelectField label={label} options={list.map((a) => ({ id: a.id, label: a.name, hint: formatSoles(a.balance) }))} value={valid ? value : null} onChange={(id) => { autoPicked.current = null; onChange(id); }} />;
}

/** Cuenta opcional (p. ej. la cuenta con la que se suele pagar un servicio): permite elegir «Ninguna». */
export function OptionalAccountPicker({ label = "Cuenta", value, onChange, inline, noneLabel = "Ninguna" }: { label?: string; value: string | null; onChange: (id: string | null) => void; inline?: boolean; noneLabel?: string }) {
  const accounts = useAsync(() => api.accounts(), [], { cached: true });
  const list = (accounts.data ?? []).filter((a) => a.status === "active" || a.id === value); // la ya elegida se muestra aunque se haya archivado
  if (accounts.loading && !accounts.data) return <Loading />;
  if (accounts.error) return <Notice tone="err">{accounts.error}</Notice>;
  return (
    <SelectField label={label} value={value} onChange={(v) => onChange(v)} placeholder={noneLabel} clearLabel={noneLabel} onClear={() => onChange(null)} inline={inline}
      options={list.map((a) => ({ id: a.id, label: a.name, hint: a.status === "active" ? formatSoles(a.balance) : "Archivada" }))} />
  );
}

/** Selector de contactos activos con opción integrada para crear una persona nueva sin salir del formulario. */
export function ContactPicker({ label = "Persona", value, onChange, optional, clearLabel, placeholder = "Elegir persona…", inline }: {
  label?: string; value: string | null; onChange: (id: string | null) => void; optional?: boolean; clearLabel?: string; placeholder?: string; inline?: boolean;
}) {
  const contacts = useAsync(() => api.contacts(), [], { cached: true });
  const people = (contacts.data ?? []).filter((c) => c.status === "active");
  if (contacts.loading && !contacts.data) return <Loading />;
  if (contacts.error) return <Notice tone="err">{contacts.error}</Notice>;
  return (
    <SelectField
      label={label}
      value={value}
      onChange={(v) => onChange(v)}
      placeholder={placeholder}
      clearLabel={optional ? (clearLabel ?? "Ninguna") : undefined}
      onClear={optional ? () => onChange(null) : undefined}
      inline={inline}
      options={people.map((c) => ({ id: c.id, label: c.name }))}
      quickAdd={{
        label: "Agregar persona",
        placeholder: "Ej. María",
        submitLabel: "Agregar",
        onCreate: async (name) => {
          try {
            const created = await api.createContact({ name });
            await contacts.reload();
            return created.id;
          } catch (e) {
            throw new Error(errorMessage(e));
          }
        },
      }}
    />
  );
}

/** Inicios de ciclo futuros del servicio: la API solo admite cambios que empiezan en uno de ellos. */
export function FutureCyclePicker({ subscriptionId, label = "Rige desde el inicio del ciclo", value, onChange }: { subscriptionId: string; label?: string; value: string | null; onChange: (date: string) => void }) {
  const cycles = useAsync(() => api.cycles(subscriptionId), [subscriptionId]);
  const generate = useSubmit(async (key: string) => {
    await api.generateAhead(subscriptionId, 1, key);
    await cycles.reload();
  });
  const today = todayLocalIso();
  const starts = (cycles.data ?? []).map((c) => c.startDate).filter((d) => d > today).sort();
  useEffect(() => { if (!value && starts.length) onChange(starts[0]!); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [value, starts.length]);
  if (cycles.loading && !cycles.data) return <Loading />;
  if (cycles.error) return <Notice tone="err">{cycles.error}</Notice>;
  if (starts.length === 0) {
    return (
      <View style={{ gap: 8 }}>
        <Notice tone="warn">Todavía no hay un ciclo futuro generado para programar este cambio.</Notice>
        <Button title="Generar próximo ciclo" icon="add-circle-outline" variant="secondary" size="compact" busy={generate.busy} onPress={() => void generate.submit()} />
        {generate.error && <Notice tone="err">{generate.error}</Notice>}
      </View>
    );
  }
  return <SelectField label={label} options={starts.map((d) => ({ id: d, label: `${humanDate(d)} (${d})` }))} value={value} onChange={onChange} />;
}

/** Fecha: se escribe solo con números (AAAA-MM-DD) o se elige en el calendario. */
export function DateField({ label, value, onChange, optional }: { label: string; value: string; onChange: (v: string) => void; optional?: boolean }) {
  return <DateInput label={label} value={value} onChange={onChange} optional={optional} />;
}

/** Importe en soles con validación. */
export function MoneyField({ label, value, onChange, optional, placeholder = "Ej. 0.00" }: { label: string; value: string; onChange: (v: string) => void; optional?: boolean; placeholder?: string }) {
  const bad = value.trim() !== "" && !normalizeMoneyInput(value);
  return <Field label={`${label} (S/)${optional ? " · opcional" : ""}`} value={value} onChangeText={onChange} placeholder={placeholder} keyboardType="decimal-pad" error={bad ? "Importe inválido" : undefined} />;
}

/** Importe protagonista: lo primero y más grande del formulario, con el teclado ya abierto. */
export function BigMoneyField({ value, onChange, color, autoFocus }: { value: string; onChange: (v: string) => void; color?: string; autoFocus?: boolean }) {
  const { colors } = useAppTheme();
  const bad = value.trim() !== "" && !normalizeMoneyInput(value);
  const ink = color ?? colors.text;
  return (
    <View style={{ alignItems: "center", paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, alignSelf: "stretch" }}>
        <Text style={{ color: colors.textSecondary, fontSize: 24, fontFamily: "AsapSemiBold" }}>S/</Text>
        <TextInput
          value={value}
          onChangeText={onChange}
          autoFocus={autoFocus}
          placeholder="0.00"
          placeholderTextColor={colors.muted}
          keyboardType="decimal-pad"
          maxLength={12}
          accessibilityLabel="Importe en soles"
          style={{ width: Math.max(104, value.length * 25 + 14), flexShrink: 1, textAlign: "center", paddingVertical: 4, paddingHorizontal: 0, outlineWidth: 0, color: ink, fontSize: 44, fontFamily: "AsapBold", fontVariant: ["tabular-nums"], borderBottomWidth: 2, borderBottomColor: bad ? colors.expenseStrong : ink }}
        />
      </View>
      {bad && <Text accessibilityRole="alert" style={{ marginTop: 6, color: colors.expenseStrong, fontSize: 13, fontFamily: "Asap" }}>Importe inválido. Ejemplo: 25.50</Text>}
    </View>
  );
}

export function ReasonField({ value, onChange, label = "Motivo" }: { value: string; onChange: (v: string) => void; label?: string }) {
  return <Field label={label} value={value} onChangeText={onChange} placeholder="Escribe el motivo" autoCapitalize="sentences" maxLength={200} />;
}

// ───────────────────────── Vista previa genérica ─────────────────────────

const LABELS: Record<string, string> = {
  subscription: "Servicio", seat: "Plaza", contact: "Contacto", receipt: "Cobro", operation: "Operación", effectiveFrom: "Rige desde", effectiveOn: "Efectiva el", requestedOn: "Solicitada el",
  oldQuota: "Cuota actual", newQuota: "Cuota nueva", oldPrice: "Precio actual", newPrice: "Precio nuevo", mode: "Modo", amount: "Importe", adjustments: "Ajustes", adjustment: "Ajuste",
  dueDate: "Vence", pendingBefore: "Pendiente antes", pendingAfter: "Pendiente después", creditFreed: "Crédito liberado", totals: "Totales", cycle: "Ciclo", start: "Inicio", end: "Fin",
  startsOn: "Empieza el", untilDate: "Hasta", cycles: "Ciclos", kind: "Tipo", waivedCharges: "Cargos eximidos", waived: "Eximido", existingDebt: "Deuda anterior", debtChoiceRequired: "Hay que elegir qué hacer con la deuda",
  debtOptions: "Opciones", label: "Plaza", currentQuota: "Cuota actual", proposedQuota: "Cuota propuesta", locked: "Bloqueada por otro cambio", suggestedQuota: "Cuota sugerida", formula: "Fórmula",
  occupiedSeats: "Plazas ocupadas", cyclesAffected: "Ciclos afectados", seats: "Plazas", change: "Detalle del cambio", reasonCode: "Motivo del modo", usedDays: "Días usados", exitDaysLimit: "Días mínimos para terminar el ciclo",
  supplierPaid: "Proveedor pagado", currentCycle: "Ciclo en curso", currentCharge: "Cargo del ciclo en curso", netBefore: "Cargo antes", chargeAfter: "Cargo después", voidedCharges: "Cargos cancelados",
  refunds: "Devoluciones programadas", total: "Total", items: "Detalle", loan: "Préstamo", components: "Componentes", warnings: "Avisos", statusAfter: "Estado después", oldEnd: "Fin actual", newEnd: "Fin nuevo",
  futureCycles: "Ciclos siguientes", removedCycles: "Ciclos que se eliminan", amountsUnchanged: "Los importes no cambian", old: "Antes", new: "Después", seq: "Nº", rule: "Regla", status: "Estado", hasCharges: "Tiene cargos", note: "Nota", modeAfter: "Modo después",
  before: "Antes", after: "Después", effects: "Efectos", accounts: "Cuentas", name: "Nombre", balanceBefore: "Saldo antes", balanceAfter: "Saldo después", delta: "Diferencia",
  releasedAllocations: "Aplicaciones que se liberan", rebuiltAllocations: "Aplicaciones nuevas", remainder: "Sobrante", reservedTo: "Reservado para", willCreate: "Se creará", reversal: "Reversión", valid: "Válido",
  issues: "Observaciones", obligationsAfter: "Cómo queda lo adeudado", accountId: "Cuenta", accountName: "Cuenta", toAccountName: "Cuenta destino", date: "Fecha", receivedOn: "Fecha del cobro", description: "Descripción", principal: "Capital", concept: "Concepto",
  periodLabel: "Periodo", totalDebtBefore: "Deuda total antes", totalDebtAfter: "Deuda total después", executedAt: "Ejecutado", applied: "Aplicado", net: "Neto", exemption: "Exención",
  account: "Cuenta", asOf: "A la fecha", registeredBalance: "Saldo en EVA", realBalance: "Saldo real", difference: "Diferencia", review: "Movimientos recientes",
  count: "Cantidad", occurredOn: "Fecha", ruleName: "Regla", action: "Acción", categoryName: "Categoría", priority: "Prioridad",
  withdrawnCharges: "Cobros adelantados que se retiran (aún no pagados)", contactName: "Persona",
};
// Valores técnicos de la API → texto para leer.
const VALUES: Record<string, string> = {
  per_renewal: "En cada renovación", lump: "Todo junto, hoy", finish_cycle: "Termina el ciclo", immediate: "Baja inmediata",
  SUPPLIER_PAID: "El proveedor ya está pagado", NO_LIMIT_DEFINED: "Sin mínimo de días configurado", LIMIT_REACHED: "Superó el mínimo de días", EARLY_EXIT: "Salida temprana", FORCED_CYCLE_END: "Fin de ciclo por cambio a individual",
  shift_renewal: "Desplazar renovación", advance_renewal: "Adelantar renovación", change_interval: "Cambiar frecuencia", suspend: "Suspender", reactivate: "Reactivar",
  cycles: "Por ciclos", until_date: "Hasta una fecha", permanent: "Permanente", keep: "Mantener en el servicio", convert: "Convertir en préstamo",
  active: "Vigente", suspended: "Suspendido", personal: "Personal", shared: "Compartido", income: "Ingreso", expense: "Gasto", transfer: "Transferencia",
  matched: "El saldo coincide", difference: "Hay diferencia", assign: "Asignar categoría", suggest: "Sugerir categoría",
  REFUND_AND_DEBT: "Hay crédito a devolver y también deuda: puedes cancelar la devolución y aplicar ese crédito al préstamo",
};
const HIDE = new Set(["previewToken", "id", "ownerId"]);
const MONEY_RE = /^-?\d+\.\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isIdKey = (k: string) => HIDE.has(k) || /Ids?$/.test(k);

function Scalar({ k, v }: { k: string; v: unknown }) {
  const { colors } = useAppTheme();
  let text: string;
  if (typeof v === "boolean") text = v ? "Sí" : "No";
  else if (typeof v === "string" && MONEY_RE.test(v)) text = formatSoles(v);
  else if (typeof v === "string" && DATE_RE.test(v)) text = humanDate(v) + ` (${v})`;
  else if (v === null || v === undefined) text = "—";
  else text = typeof v === "string" && VALUES[v] ? VALUES[v] : String(v);
  const label = LABELS[k] ?? k;
  // Si el valor es largo (p. ej. una nota explicativa), se apila debajo de la etiqueta para no apretar la etiqueta.
  if (k === "note" || text.length > 36) {
    return (
      <View style={{ gap: 2, paddingVertical: 4 }}>
        <Text style={{ color: colors.textSecondary, fontFamily: "AsapSemiBold", fontSize: 12 }}>{label}</Text>
        <Text style={{ color: colors.text, fontFamily: "Asap", fontSize: 13, lineHeight: 18 }}>{text}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingVertical: 3 }}>
      <Text style={{ color: colors.textSecondary, fontFamily: "Asap", fontSize: 13, flexShrink: 0, maxWidth: "48%" }}>{label}</Text>
      <Text style={{ color: colors.text, fontFamily: "AsapBold", fontSize: 13, textAlign: "right", flex: 1, fontVariant: ["tabular-nums"] }}>{text}</Text>
    </View>
  );
}

function Node({ k, v, depth }: { k: string; v: unknown; depth: number }) {
  const { colors } = useAppTheme();
  if (isIdKey(k)) return null;
  if (Array.isArray(v)) {
    if (v.length === 0) return <Scalar k={k} v="ninguno" />;
    if (v.every((x) => typeof x !== "object" || x === null)) return <Scalar k={k} v={v.join(", ")} />;
    return (
      <View style={{ marginTop: 4 }}>
        <Text style={{ color: colors.text, fontFamily: "AsapBold", fontSize: 13 }}>{LABELS[k] ?? k}</Text>
        {v.map((x, i) => (
          <View key={i} style={{ marginTop: 6, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: `${colors.text}15` }}><Entries obj={x as Record<string, unknown>} depth={depth + 1} /></View>
        ))}
      </View>
    );
  }
  if (v !== null && typeof v === "object") {
    return (
      <View style={{ marginTop: 4 }}>
        <Text style={{ color: colors.text, fontFamily: "AsapBold", fontSize: 13 }}>{LABELS[k] ?? k}</Text>
        <View style={{ paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: `${colors.text}15` }}><Entries obj={v as Record<string, unknown>} depth={depth + 1} /></View>
      </View>
    );
  }
  return <Scalar k={k} v={v} />;
}
function Entries({ obj, depth }: { obj: Record<string, unknown>; depth: number }) {
  return <>{Object.entries(obj).map(([k, v]) => <Node key={k} k={k} v={v} depth={depth} />)}</>;
}

/** Muestra una vista previa de la API como lista de datos legibles (sin identificadores internos). */
export function PreviewView({ data, hide = [] }: { data: Preview; hide?: string[] }) {
  const filtered = Object.fromEntries(Object.entries(data).filter(([k]) => !hide.includes(k)));
  return <Card outlined><Entries obj={filtered} depth={0} /></Card>;
}

// ───────────────────────── Flujo vista previa → confirmar ─────────────────────────

/**
 * Operaciones con vista previa: 1) "Ver vista previa" pide el cálculo al servidor; 2) "Confirmar" aplica exactamente lo visto
 * con su `previewToken` y una clave de idempotencia. Cualquier cambio en el formulario invalida la vista previa.
 */
export function usePreviewFlow<R = unknown>(opts: { preview: () => Promise<Preview>; apply: (previewToken: string, key: string) => Promise<R>; requireToken?: boolean }) {
  const [data, setData] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const requireToken = opts.requireToken ?? true;
  const submit = useSubmit(async (key: string, token: string) => optsRef.current.apply(token, key));

  const run = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true); setError(null);
    try {
      const p = await optsRef.current.preview();
      if (mine === seq.current) setData(p);
    } catch (e) {
      if (mine === seq.current) { setData(null); setError(errorMessage(e)); }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);
  /** Llamar cuando cambia cualquier campo del formulario. */
  const invalidate = useCallback(() => { seq.current++; setData(null); setError(null); setLoading(false); submit.resetKey(); }, [submit]);
  const canConfirm = !!data && (!requireToken || !!data.previewToken);
  const confirm = useCallback(async (): Promise<R | undefined> => (canConfirm ? (submit.submit(data?.previewToken ?? "") as Promise<R | undefined>) : undefined), [canConfirm, data, submit]);
  return { data, error, loading, run, invalidate, confirm, applying: submit.busy, applyError: submit.error, canConfirm };
}

/** Pie estándar de un formulario con vista previa: dos botones. */
export function PreviewFooter({ flow, previewLabel = "Ver vista previa", confirmLabel = "Confirmar", onConfirm, disabled, confirmDisabled, danger }: {
  flow: ReturnType<typeof usePreviewFlow>; previewLabel?: string; confirmLabel?: string; onConfirm: () => void; disabled?: boolean; confirmDisabled?: boolean; danger?: boolean;
}) {
  return (
    <View style={{ gap: 8 }}>
      {flow.canConfirm
        ? <Button title={confirmLabel} onPress={onConfirm} busy={flow.applying} disabled={confirmDisabled} variant={danger ? "danger" : "primary"} />
        : <Button title={previewLabel} onPress={flow.run} busy={flow.loading} disabled={disabled} />}
      {flow.canConfirm && <Button title="Cambiar datos" variant="secondary" onPress={flow.invalidate} />}
    </View>
  );
}

/** Errores y vista previa de un flujo. */
export function FlowResult({ flow, hide }: { flow: ReturnType<typeof usePreviewFlow>; hide?: string[] }) {
  return (
    <>
      {flow.error && <Notice tone="err">{flow.error}</Notice>}
      {flow.data && <PreviewView data={flow.data} hide={hide} />}
      {flow.applyError && <Notice tone="err">{flow.applyError}</Notice>}
    </>
  );
}

/** Categorías activas (categoría → subcategoría) con ícono, color y orden personalizado. Con `kind` filtra ingreso/gasto. */
export function CategoryPicker({
  label = "Categoría",
  value,
  onChange,
  allowNone = true,
  inline,
  kind,
  noneLabel = "Sin categoría",
}: {
  label?: string;
  value: string | null;
  onChange: (id: string | null) => void;
  allowNone?: boolean;
  inline?: boolean;
  kind?: "income" | "expense";
  noneLabel?: string;
}) {
  const { colors } = useAppTheme();
  const cats = useAsync(() => api.categories("active"), [], { cached: true });
  const matchesKind = (cKind?: string) => !kind || !cKind || cKind === "both" || cKind === kind;
  const picked = value ? (cats.data ?? []).flatMap((c) => [c, ...(c.children ?? [])]).find((c) => c.id === value) : undefined;
  const mismatch = !!picked && !matchesKind(picked.kind);
  // Al pasar de gasto a ingreso (o al revés) se suelta la categoría que ya no sirve; lo que venía guardado solo se avisa.
  const lastKind = useRef(kind);
  useEffect(() => {
    if (lastKind.current === kind) return;
    lastKind.current = kind;
    if (mismatch) onChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  if (cats.loading && !cats.data) return <Loading />;
  if (cats.error) return <Notice tone="err">{cats.error}</Notice>;
  const opts: SelectOption<string>[] = [];
  for (const c of cats.data ?? []) {
    const kids = c.children ?? [];
    const selectedHere = c.id === value || kids.some((k) => k.id === value);
    if (!matchesKind(c.kind) && !selectedHere) continue;
    const pVis = resolveCategoryVisual(c, null, colors.primary, colors);
    opts.push({ id: c.id, label: c.name, icon: pVis.icon, color: pVis.color });
    for (const k of kids) {
      if (!matchesKind(k.kind) && k.id !== value) continue;
      const kVis = resolveCategoryVisual(k, c, colors.primary, colors);
      opts.push({ id: k.id, label: k.name, hint: c.name, icon: kVis.icon, color: kVis.color, indent: true });
    }
  }
  return (
    <>
      <SelectField
        label={label}
        value={value}
        onChange={(v) => onChange(v)}
        placeholder={noneLabel}
        clearLabel={allowNone ? noneLabel : undefined}
        onClear={allowNone ? () => onChange(null) : undefined}
        inline={inline}
        options={opts}
      />
      {mismatch && <Notice tone="warn">«{picked!.name}» es solo de {picked!.kind === "income" ? "ingresos" : "gastos"}: elige otra.</Notice>}
    </>
  );
}
