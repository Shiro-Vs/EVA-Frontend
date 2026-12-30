import React, { useState } from "react";
import { TouchableOpacity, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { api, type RuleBody } from "../../api/client";
import type { Rule } from "../../api/types";
import { CategoryPicker, Choice, MoneyField, OptionalAccountPicker } from "../../components/v1/forms";
import { Button, Card, Empty, ErrorBox, Field, Notice, Screen, Txt } from "../../components/v1/ui";
import { SkeletonList, SkeletonScreen } from "../../components/common/Skeleton";
import { useAsync, useSubmit } from "../../hooks/useAsync";
import { useDone } from "../../hooks/useDone";
import { useFocusReload } from "../../hooks/useFocusReload";
import { cmpMoney, normalizeMoneyInput } from "../../utils/money";

/** Reglas de clasificación: lista, alta y edición con las condiciones que acepta el backend. */
export function RulesScreen() {
  const router = useRouter();
  const rules = useAsync(() => api.rules(), []);
  const accounts = useAsync(() => api.accounts().catch(() => []), [], { cached: true });
  useFocusReload(rules.reload);
  const act = useSubmit(async (_k: string, id: string, a: "archive" | "restore") => (a === "archive" ? api.archiveRule(id) : api.restoreRule(id)));
  const conditions = (r: Rule) => [
    r.direction === "income" ? "ingreso" : r.direction === "expense" ? "gasto" : null,
    r.textContains ? `contiene «${r.textContains}»` : null,
    r.amountMin ? `desde S/ ${r.amountMin}` : null,
    r.amountMax ? `hasta S/ ${r.amountMax}` : null,
    r.accountId ? `en ${(accounts.data ?? []).find((a) => a.id === r.accountId)?.name ?? "una cuenta"}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <Screen title="Reglas" subtitle="Tus reglas mandan; gana la de menor prioridad. Toca una para editarla." footer={<Button title="Nueva regla" icon="add" onPress={() => router.push("/rules/new" as never)} />}>
      {rules.loading && !rules.data ? <SkeletonList /> : rules.error ? <ErrorBox message={rules.error} onRetry={rules.reload} /> : (rules.data ?? []).length === 0 ? (
        <Empty icon="funnel-outline" title="Sin reglas" text="Una regla asigna o sugiere una categoría según cuenta, dirección, importe o texto." />
      ) : (rules.data ?? []).map((r) => (
        <Card key={r.id} row style={{ opacity: r.status === "archived" ? 0.6 : 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity onPress={() => router.push(`/rules/${r.id}` as never)} activeOpacity={0.7} accessibilityRole="button" accessibilityHint="Abre la regla para editarla" style={{ flex: 1 }}>
              <Txt bold>{r.name}</Txt>
              <Txt size={12} muted>Prioridad {r.priority} · {r.action === "assign" ? "asigna" : "sugiere"} «{r.category.name}»</Txt>
              <Txt size={12} muted>{conditions(r)}</Txt>
            </TouchableOpacity>
            <Button title={r.status === "active" ? "Archivar" : "Restaurar"} variant="secondary" size="small" onPress={async () => { if (await act.submit(r.id, r.status === "active" ? "archive" : "restore")) void rules.reload(); }} />
          </View>
        </Card>
      ))}
      {act.error && <Notice tone="err">{act.error}</Notice>}
    </Screen>
  );
}

export function RuleNewScreen() {
  return <RuleForm />;
}

export function RuleEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const rules = useAsync(() => api.rules(), []);
  const rule = rules.data?.find((r) => r.id === id);
  if (rules.loading && !rules.data) return <Screen title="Editar regla"><SkeletonScreen /></Screen>;
  if (!rule) return <Screen title="Editar regla"><ErrorBox message={rules.error ?? "No se encontró la regla."} onRetry={rules.reload} /></Screen>;
  return <RuleForm rule={rule} />;
}

function RuleForm({ rule }: { rule?: Rule }) {
  const done = useDone();
  const [name, setName] = useState(rule?.name ?? "");
  const [priority, setPriority] = useState(String(rule?.priority ?? 100));
  const [direction, setDirection] = useState<"any" | "income" | "expense">(rule?.direction ?? "any");
  const [accountId, setAccountId] = useState<string | null>(rule?.accountId ?? null);
  const [text, setText] = useState(rule?.textContains ?? "");
  const [min, setMin] = useState(rule?.amountMin ?? "");
  const [max, setMax] = useState(rule?.amountMax ?? "");
  const [action, setAction] = useState<"assign" | "suggest">(rule?.action ?? "assign");
  const [categoryId, setCategoryId] = useState<string | null>(rule?.category.id ?? null);

  const amountMin = normalizeMoneyInput(min), amountMax = normalizeMoneyInput(max);
  const badAmount = (min.trim() !== "" && !amountMin) || (max.trim() !== "" && !amountMax);
  const badRange = !!amountMin && !!amountMax && cmpMoney(amountMin, amountMax) > 0;
  const hasCondition = direction !== "any" || !!accountId || !!text.trim() || !!amountMin || !!amountMax;
  // Las condiciones van siempre, también vacías (null): al editar, así se quita la que se borró.
  const save = useSubmit(async () => {
    const body: RuleBody = {
      name: name.trim(), priority: Number.parseInt(priority, 10) || 0, action, categoryId: categoryId!,
      direction: direction === "any" ? null : direction, accountId, textContains: text.trim() || null, amountMin: amountMin ?? null, amountMax: amountMax ?? null,
    };
    return rule ? api.patchRule(rule.id, body, rule.version) : api.createRule(body);
  });
  return (
    <Screen title={rule ? "Editar regla" : "Nueva regla"} footer={
      <Button title={rule ? "Guardar cambios" : "Crear regla"} busy={save.busy} disabled={!name.trim() || !categoryId || !hasCondition || badAmount || badRange} onPress={async () => { if (await save.submit()) done("/rules"); }} />
    }>
      {rule && <Notice tone="info">El cambio vale desde ahora: lo que ya clasificaste no se toca.</Notice>}
      <Card>
        <Field label="Nombre" value={name} onChangeText={setName} placeholder="Netflix" autoCapitalize="sentences" />
        <Field label="Prioridad (menor número gana)" value={priority} onChangeText={setPriority} keyboardType="number-pad" />
        <Txt size={12} muted style={{ marginBottom: 8 }}>CONDICIONES (al menos una)</Txt>
        <Choice label="Dirección" value={direction} onChange={setDirection} options={[{ id: "any", label: "Cualquiera" }, { id: "expense", label: "Gasto" }, { id: "income", label: "Ingreso" }]} />
        <Field label="El texto contiene" value={text} onChangeText={setText} placeholder="netflix" />
        <MoneyField label="Importe mínimo" value={min} optional onChange={setMin} />
        <MoneyField label="Importe máximo" value={max} optional onChange={setMax} />
        <OptionalAccountPicker label="Cuenta" value={accountId} onChange={setAccountId} noneLabel="Cualquiera" />
      </Card>
      <Card>
        <Choice label="Acción" value={action} onChange={setAction} options={[{ id: "assign", label: "Asignar la categoría" }, { id: "suggest", label: "Solo sugerirla" }]} />
        <CategoryPicker label="Categoría" kind={direction === "any" ? undefined : direction} value={categoryId} onChange={setCategoryId} allowNone={false} />
      </Card>
      {!hasCondition && <Notice tone="warn">Agrega al menos una condición.</Notice>}
      {badRange && <Notice tone="warn">El importe mínimo no puede superar al máximo.</Notice>}
      {save.error && <Notice tone="err">{save.error}</Notice>}
    </Screen>
  );
}
