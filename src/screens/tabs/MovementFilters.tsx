import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CategoryPicker, Choice, DateField, OptionalAccountPicker } from "../../components/v1/forms";
import { Card, Notice } from "../../components/v1/ui";
import { useAppTheme } from "../../hooks/useAppTheme";
import { dateFilterProblem, PERIODS, type DateFilter } from "../../utils/movementFilters";

export interface MovementFilterValues { accountId: string | null; categoryId: string | null; dates: DateFilter }

/** Panel de filtros de la lista de movimientos: cuenta, categoría y fecha. Se aplican al instante. */
export function MovementFilterPanel({ value, onChange, kind, showAccount }: { value: MovementFilterValues; onChange: (patch: Partial<MovementFilterValues>) => void; kind?: string; showAccount: boolean }) {
  const { dates } = value;
  const problem = dateFilterProblem(dates);
  return (
    <Card>
      {showAccount && <OptionalAccountPicker label="Cuenta" noneLabel="Todas" value={value.accountId} onChange={(accountId) => onChange({ accountId })} />}
      {/* Las transferencias no llevan categoría. */}
      {kind !== "transfer" && (
        <CategoryPicker label="Categoría" noneLabel="Todas" kind={kind === "income" || kind === "expense" ? kind : undefined} value={value.categoryId} onChange={(categoryId) => onChange({ categoryId })} />
      )}
      <Choice label="Fecha" value={dates.period} onChange={(period) => onChange({ dates: { ...dates, period } })} options={PERIODS} />
      {dates.period === "custom" && (
        <>
          <DateField label="Desde" optional value={dates.from} onChange={(from) => onChange({ dates: { ...dates, from } })} />
          <DateField label="Hasta" optional value={dates.to} onChange={(to) => onChange({ dates: { ...dates, to } })} />
          {problem && <Notice tone="warn">{problem}</Notice>}
        </>
      )}
    </Card>
  );
}

/** Filtros puestos, a la vista aunque el panel esté cerrado; cada uno se quita con un toque. */
export function ActiveFilters({ items, onClear }: { items: Array<{ key: string; label: string; onRemove: () => void }>; onClear: () => void }) {
  const { colors } = useAppTheme();
  if (items.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
      {items.map((f) => (
        <TouchableOpacity key={f.key} onPress={f.onRemove} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Quitar filtro: ${f.label}`} hitSlop={{ top: 6, bottom: 6 }}
          style={{ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 32, maxWidth: "100%", paddingLeft: 11, paddingRight: 8, borderRadius: 10, backgroundColor: `${colors.primary}18` }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, color: colors.primary, fontSize: 13, fontFamily: "AsapSemiBold" }}>{f.label}</Text>
          <Ionicons name="close" size={14} color={colors.primary} />
        </TouchableOpacity>
      ))}
      {items.length > 1 && (
        <TouchableOpacity onPress={onClear} activeOpacity={0.75} accessibilityRole="button" hitSlop={{ top: 6, bottom: 6 }} style={{ minHeight: 32, justifyContent: "center", paddingHorizontal: 6 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "AsapSemiBold" }}>Limpiar filtros</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
