import React, { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../hooks/useAppTheme";
import BottomSheet from "../common/BottomSheet";

export interface SelectOption<T extends string = string> {
  id: T;
  label: string;
  hint?: string;
  icon?: string;
  color?: string;
  indent?: boolean;
}

export interface SelectQuickAdd<T extends string = string> {
  label: string;
  placeholder?: string;
  submitLabel?: string;
  onCreate: (text: string) => Promise<T | null>;
}

/** Campo de selección: muestra lo elegido y abre una hoja con la lista (o se despliega en línea con `inline`, ideal dentro de modales). */
export function SelectField<T extends string>({ label, value, options, onChange, placeholder = "Elegir…", clearLabel, onClear, inline, quickAdd, more }: {
  label?: string; value: T | null; options: Array<SelectOption<T>>; onChange: (v: T) => void; placeholder?: string;
  /** Si se indica, la lista incluye una primera fila (p. ej. «Ninguna») que llama a `onClear`. */
  clearLabel?: string; onClear?: () => void;
  /** Renderiza la lista desplegable en línea en vez de abrir un BottomSheet (evita modales anidados). */
  inline?: boolean;
  /** Acción rápida dentro de la lista para crear una opción nueva (ej. «Agregar persona») sin salir del formulario. */
  quickAdd?: SelectQuickAdd<T>;
  /** La lista llega por tandas: botón al final para traer la siguiente sin cerrar la hoja. */
  more?: { label: string; busy: boolean; error?: string | null; onPress: () => void };
}) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const current = options.find((o) => o.id === value) ?? null;
  const searchable = options.length > 8;
  const shown = useMemo(() => (q.trim() ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())) : options), [options, q]);
  const close = () => { setOpen(false); setQ(""); setAdding(false); setNewText(""); setAddError(null); };
  const pick = (fn: () => void) => { fn(); close(); };

  const startQuickAdd = () => {
    setAdding(true);
    setAddError(null);
    if (q.trim() && !newText.trim()) setNewText(q.trim());
  };

  const submitQuickAdd = async () => {
    if (!quickAdd || !newText.trim() || addBusy) return;
    setAddBusy(true);
    setAddError(null);
    try {
      const createdId = await quickAdd.onCreate(newText.trim());
      if (createdId) {
        onChange(createdId);
        close();
      }
    } catch (e) {
      setAddError(e instanceof Error ? e.message : "No se pudo crear.");
    } finally {
      setAddBusy(false);
    }
  };

  const listContent = (
    <>
      {searchable && !adding && (
        <View style={{ marginHorizontal: inline ? 0 : 8, marginBottom: 6, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 14, backgroundColor: inline ? colors.background : colors.card }}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Buscar…" placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.text, fontFamily: "Asap", fontSize: 14 }} />
        </View>
      )}
      {quickAdd && (
        adding ? (
          <View style={{ marginHorizontal: inline ? 0 : 4, marginBottom: 8, padding: 12, borderRadius: 16, backgroundColor: inline ? colors.background : colors.card, borderWidth: 1, borderColor: colors.primary, gap: 10 }}>
            <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "AsapSemiBold" }}>
              {quickAdd.label}
            </Text>
            <TextInput
              value={newText}
              onChangeText={(t) => { setNewText(t); setAddError(null); }}
              placeholder={quickAdd.placeholder ?? "Nombre"}
              placeholderTextColor={colors.muted}
              autoCapitalize="words"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => void submitQuickAdd()}
              style={{
                minHeight: 42,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                backgroundColor: colors.elevated,
                paddingHorizontal: 12,
                color: colors.text,
                fontFamily: "AsapMedium",
                fontSize: 15,
              }}
            />
            {addError ? <Text style={{ color: colors.expenseStrong, fontFamily: "AsapMedium", fontSize: 12.5 }}>{addError}</Text> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity
                onPress={() => { setAdding(false); setNewText(""); setAddError(null); }}
                disabled={addBusy}
                activeOpacity={0.75}
                style={{ flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}
              >
                <Text style={{ color: colors.textSecondary, fontFamily: "AsapSemiBold", fontSize: 14 }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void submitQuickAdd()}
                disabled={addBusy || !newText.trim()}
                activeOpacity={0.8}
                style={{ flex: 1, minHeight: 40, borderRadius: 12, backgroundColor: colors.primarySurface, opacity: addBusy || !newText.trim() ? 0.5 : 1, alignItems: "center", justifyContent: "center" }}
              >
                {addBusy ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={{ color: colors.onPrimary, fontFamily: "AsapBold", fontSize: 14 }}>{quickAdd.submitLabel ?? "Agregar"}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            onPress={startQuickAdd}
            activeOpacity={0.75}
            accessibilityRole="button"
            style={{
              minHeight: 46,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingHorizontal: 10,
              marginBottom: 4,
              borderRadius: 14,
              backgroundColor: `${colors.primary}12`,
            }}
          >
            <Ionicons name="person-add-outline" size={19} color={colors.primary} />
            <Text numberOfLines={1} style={{ flex: 1, color: colors.primary, fontSize: 15, fontFamily: "AsapBold" }}>
              {quickAdd.label}
            </Text>
            <Ionicons name="add" size={18} color={colors.primary} />
          </TouchableOpacity>
        )
      )}
      {clearLabel && onClear && <Row label={clearLabel} selected={value === null} onPress={() => pick(onClear)} muted />}
      {shown.map((o) => <Row key={o.id} label={o.label} hint={o.hint} icon={o.icon} color={o.color} indent={o.indent} selected={o.id === value} onPress={() => pick(() => onChange(o.id))} />)}
      {shown.length === 0 && !adding && <Text style={{ color: colors.textSecondary, fontFamily: "Asap", padding: 16, textAlign: "center" }}>Sin resultados.</Text>}
      {more && !adding && (
        <>
          {more.error ? <Text accessibilityRole="alert" style={{ color: colors.expenseStrong, fontFamily: "Asap", fontSize: 12.5, textAlign: "center", paddingTop: 8 }}>{more.error}</Text> : null}
          <TouchableOpacity onPress={more.onPress} disabled={more.busy} activeOpacity={0.75} accessibilityRole="button" style={{ minHeight: 46, alignItems: "center", justifyContent: "center" }}>
            {more.busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={{ color: colors.primary, fontFamily: "AsapBold", fontSize: 14 }}>{more.label}</Text>}
          </TouchableOpacity>
        </>
      )}
    </>
  );

  return (
    <View style={{ marginBottom: 4 }}>
      {label ? <Text style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "AsapSemiBold", marginBottom: 6 }}>{label}</Text> : null}
      <TouchableOpacity onPress={() => (inline ? setOpen((v) => !v) : setOpen(true))} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`${label ?? "Elegir"}: ${current?.label ?? "sin elegir"}`}
        style={{ minHeight: 44, borderRadius: 16, borderWidth: 1, borderColor: open && inline ? colors.primary : current ? colors.borderStrong : colors.border, backgroundColor: colors.card, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
        {current?.icon ? <Ionicons name={current.icon as never} size={18} color={current.color ?? colors.primary} /> : null}
        <Text numberOfLines={1} style={{ flex: 1, color: current ? colors.text : colors.muted, fontSize: 15, fontFamily: current ? "AsapSemiBold" : "Asap" }}>{current ? current.label : placeholder}</Text>
        {current?.hint ? <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap", maxWidth: "40%" }}>{current.hint}</Text> : null}
        <Ionicons name={open && inline ? "chevron-up" : "chevron-down"} size={18} color={colors.textSecondary} />
      </TouchableOpacity>

      {inline ? (
        open ? (
          <View style={{ marginTop: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, padding: 8, maxHeight: 260 }}>
            <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {listContent}
            </ScrollView>
          </View>
        ) : null
      ) : (
        <BottomSheet visible={open} onClose={close} title={label ?? "Elegir"} maxHeight={0.75}>
          {listContent}
        </BottomSheet>
      )}
    </View>
  );
}

function Row({ label, hint, icon, color, indent, selected, onPress, muted }: { label: string; hint?: string; icon?: string; color?: string; indent?: boolean; selected: boolean; onPress: () => void; muted?: boolean }) {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="radio" accessibilityState={{ selected }}
      style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: indent ? 28 : 10, paddingRight: 10, borderRadius: 14, backgroundColor: selected ? `${colors.primary}14` : "transparent" }}>
      {icon ? <Ionicons name={icon as never} size={indent ? 17 : 20} color={color ?? colors.primary} /> : null}
      <Text numberOfLines={1} style={{ flex: 1, color: muted ? colors.textSecondary : colors.text, fontSize: indent ? 14 : 15, fontFamily: selected ? "AsapBold" : indent ? "AsapMedium" : "AsapSemiBold" }}>{label}</Text>
      {hint ? <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap", maxWidth: "40%" }}>{hint}</Text> : null}
      {selected ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
    </TouchableOpacity>
  );
}
