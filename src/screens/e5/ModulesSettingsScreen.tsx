import React, { useState } from "react";
import { ActivityIndicator, Switch, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { ModulesPreferences } from "../../api/types";
import BottomSheet from "../../components/common/BottomSheet";
import { Button, Card, Notice, Screen, Txt } from "../../components/v1/ui";
import { MODULE_PRESETS, useModules, type ModulePresetId } from "../../context/ModulesContext";
import { useDialog } from "../../context/DialogContext";
import { useAppTheme } from "../../hooks/useAppTheme";
import { checkModuleBlockers, type BlockerItem } from "../../logic/moduleBlockers";

export function ModulesSettingsScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const dialog = useDialog();
  const { modules, preset, updateModules } = useModules();
  const [checking, setChecking] = useState(false);
  const [blockers, setBlockers] = useState<BlockerItem[] | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const tryApply = async (next: ModulesPreferences, label?: string) => {
    setSavedMsg(null);
    setChecking(true);
    try {
      const issues = await checkModuleBlockers(modules, next);
      if (issues.length > 0) {
        setBlockers(issues);
        return;
      }
      await updateModules(next);
      setSavedMsg(label ? `Perfil «${label}» aplicado.` : "Módulos actualizados.");
    } catch (e) {
      await dialog.fail(e, "No se pudieron cambiar los módulos");
    } finally {
      setChecking(false);
    }
  };

  const toggleOne = (key: keyof ModulesPreferences, value: boolean) => {
    void tryApply({ ...modules, [key]: value });
  };

  const rows: Array<{
    key: keyof ModulesPreferences;
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    desc: string;
  }> = [
    {
      key: "services",
      icon: "receipt-outline",
      title: "Servicios y suscripciones",
      desc: modules.people ? "Suscripciones propias y compartidas con ciclos" : "Tus suscripciones personales (Netflix, iCloud, etc.)",
    },
    {
      key: "people",
      icon: "people-outline",
      title: "Personas y cobros",
      desc: "Contactos, servicios compartidos, cobros y devoluciones",
    },
    {
      key: "loans",
      icon: "swap-horizontal-outline",
      title: "Préstamos",
      desc: modules.people ? "Préstamos entre personas y préstamos bancarios" : "Préstamos bancarios y cuotas",
    },
    {
      key: "plan",
      icon: "flag-outline",
      title: "Planificación (Plan)",
      desc: "Presupuestos, metas de ahorro y movimientos recurrentes",
    },
  ];

  return (
    <Screen title="Módulos de EVA" subtitle="Elige qué apartados quieres ver en tu app">
      {/* Perfiles rápidos */}
      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "AsapBold" }}>
          Perfiles rápidos
        </Text>
        <View style={{ gap: 8 }}>
          {(["essential", "personal", "full"] as Array<Exclude<ModulePresetId, "custom">>).map((id) => {
            const p = MODULE_PRESETS[id];
            const on = preset === id;
            return (
              <TouchableOpacity
                key={id}
                disabled={checking}
                onPress={() => void tryApply(p.modules, p.label)}
                activeOpacity={0.78}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: on ? `${colors.primary}16` : colors.card,
                  borderWidth: 1,
                  borderColor: on ? colors.primary : colors.border,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: on ? colors.primary : colors.text, fontSize: 15, fontFamily: "AsapBold" }}>{p.label}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "Asap" }}>{p.desc}</Text>
                </View>
                <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={21} color={on ? colors.primary : colors.muted} />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Interruptores individuales */}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginLeft: 4 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "AsapBold" }}>
            Personalizar a mano
          </Text>
          {checking && <ActivityIndicator size="small" color={colors.primary} />}
        </View>
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {rows.map((r, i) => (
            <View
              key={r.key}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 12,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: colors.border,
              }}
            >
              <Ionicons name={r.icon} size={21} color={modules[r.key] ? colors.primary : colors.muted} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ color: colors.text, fontSize: 14.5, fontFamily: "AsapBold" }}>{r.title}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>{r.desc}</Text>
              </View>
              <Switch
                value={modules[r.key]}
                disabled={checking}
                onValueChange={(v) => toggleOne(r.key, v)}
                accessibilityLabel={r.title}
              />
            </View>
          ))}
        </Card>
      </View>

      <Txt size={12} muted style={{ marginHorizontal: 4 }}>
        Inicio y Dinero (cuentas, ingresos, gastos, tarjetas y resumen del mes) siempre están disponibles. Para evitar descuadres, solo puedes desactivar un módulo cuando no tiene elementos activos ni saldos pendientes.
      </Txt>

      {savedMsg && <Notice tone="ok">{savedMsg}</Notice>}

      <BottomSheet
        visible={!!blockers}
        onClose={() => setBlockers(null)}
        title="Antes de desactivar"
        maxHeight={0.75}
      >
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <Notice tone="warn">
            No podemos desactivar este apartado todavía porque tiene elementos activos o pendientes:
          </Notice>
          {(blockers ?? []).map((b, idx) => (
            <View
              key={idx}
              style={{
                gap: 8,
                padding: 12,
                borderRadius: 16,
                backgroundColor: `${colors.text}07`,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.warningStrong} style={{ marginTop: 1 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: colors.text, fontSize: 13.5, fontFamily: "AsapBold" }}>{b.module}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: "Asap", lineHeight: 18 }}>{b.reason}</Text>
                </View>
              </View>
              <Button
                title={b.actionLabel}
                variant="secondary"
                size="compact"
                icon="arrow-forward-outline"
                onPress={() => {
                  setBlockers(null);
                  setTimeout(() => router.push(b.route as never), 120);
                }}
              />
            </View>
          ))}
          <Button title="Entendido" variant="outline" onPress={() => setBlockers(null)} />
        </View>
      </BottomSheet>
    </Screen>
  );
}
