import React, { useCallback, useMemo, useState } from "react";
import { Image, Text, TextInput, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { api } from "../../api/client";
import BottomSheet from "../../components/common/BottomSheet";
import { Badge, Card, Empty, Screen, Txt } from "../../components/v1/ui";
import { PALETTE_INFO, Palettes } from "../../constants/Colors";
import { useAuth } from "../../context/AuthContext";
import { useDialog } from "../../context/DialogContext";
import { MODULE_PRESETS, useModules } from "../../context/ModulesContext";
import { useAppThemeContext } from "../../context/ThemeContext";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useAsync } from "../../hooks/useAsync";
import { useFocusReload } from "../../hooks/useFocusReload";
import { useLock } from "../../security/LockGate";
import { channelLabel } from "../../updates/aboutInfo";
import { SuggestionSheet } from "../../components/v1/SuggestionSheet";
import AppearanceCard from "./AppearanceCard";

type IconName = keyof typeof Ionicons.glyphMap;
type BadgeTone = "danger" | "warn" | "info" | "ok";

interface Item {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  keywords: string;
  badge?: { text: string; tone?: BadgeTone } | null;
  right?: React.ReactNode;
  onPress: () => void;
}

const MODE_OPTIONS: Array<{ id: "light" | "dark" | "system"; label: string; icon: IconName }> = [
  { id: "light", label: "Claro", icon: "sunny-outline" },
  { id: "dark", label: "Oscuro", icon: "moon-outline" },
  { id: "system", label: "Sistema", icon: "phone-portrait-outline" },
];

const MODE_LABEL = { light: "Claro", dark: "Oscuro", system: "Sistema" } as const;

function norm(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function SectionLabel({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return (
    <Text style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "AsapSemiBold", marginTop: 8 }}>
      {children}
    </Text>
  );
}

/** Fila dentro de una tarjeta agrupada, con ícono limpio sin fondo, estado opcional y divisor suave. */
function SettingRow({
  icon,
  title,
  text,
  ink,
  last,
  danger,
  badge,
  right,
  onPress,
}: {
  icon: IconName;
  title: string;
  text?: string;
  ink: string;
  last?: boolean;
  danger?: boolean;
  badge?: { text: string; tone?: BadgeTone } | null;
  right?: React.ReactNode;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ width: 26, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={21} color={ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: danger ? colors.expenseStrong : colors.text, fontSize: 15, fontFamily: "AsapSemiBold" }}>
          {title}
        </Text>
        {text ? (
          <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, fontFamily: "Asap" }}>
            {text}
          </Text>
        ) : null}
      </View>
      {right}
      {badge ? <Badge text={badge.text} tone={badge.tone} /> : null}
      {!danger && <Ionicons name="chevron-forward" size={17} color={colors.muted} />}
    </TouchableOpacity>
  );
}

/** Pestaña Más: perfil, herramientas y configuración agrupada en tarjetas con estado en vivo. */
export default function MoreScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { profile, logout } = useAuth();
  const dialog = useDialog();
  const lock = useLock();
  const { palette, themePreference, setTheme } = useAppThemeContext();
  const { modules, preset } = useModules();
  const { isUpdatePending, currentlyRunning } = Updates.useUpdates();
  const presetLabel = preset === "custom" ? "Personalizado" : MODULE_PRESETS[preset].label;

  const [look, setLook] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [query, setQuery] = useState("");

  // Estados vivos ligeros (se refrescan al volver a la pestaña; fallan en silencio si no hay red).
  const pendingProposals = useAsync(() => api.proposals("pending").then((xs) => xs.length).catch(() => 0), []);
  const prefs = useAsync(() => api.preferences().catch(() => null), []);
  const reloadMeta = useCallback(() => {
    void pendingProposals.reload();
    void prefs.reload();
  }, [pendingProposals.reload, prefs.reload]);
  useFocusReload(reloadMeta);

  const pendingCount = pendingProposals.data ?? 0;
  const notif = prefs.data?.notifications;
  const notifBadge: { text: string; tone?: BadgeTone } | null = notif
    ? (notif.enabled ? { text: notif.time, tone: "ok" } : { text: "Apagados" })
    : null;
  const lockBadge: { text: string; tone?: BadgeTone } = lock.enabled
    ? { text: "Activo", tone: "ok" }
    : { text: "Inactivo" };

  const name = profile?.displayName ?? "Mi cuenta";
  const appVersion = Constants.expoConfig?.version ?? "1.0.2";
  const channel = channelLabel(currentlyRunning.channel ?? Updates.channel, Updates.isEnabled);
  const aboutText = isUpdatePending ? "Hay una actualización lista para aplicar" : `Versión ${appVersion} · ${channel}`;

  const activeSample = Palettes[palette][isDark ? "dark" : "light"];
  const swatchColors = [activeSample.primarySurface, activeSample.fab, activeSample.accent, activeSample.card];

  const swatchPreview = (
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: 2 }}>
      {swatchColors.map((hex, idx) => (
        <View
          key={idx}
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: hex,
            borderWidth: 1.5,
            borderColor: colors.card,
            marginLeft: idx === 0 ? 0 : -4,
          }}
        />
      ))}
    </View>
  );

  const go = (to: string) => router.push(to as never);

  const groups = useMemo<Array<{ title: string; items: Item[] }>>(() => [
    {
      title: "Personalización",
      items: [
        {
          id: "appearance",
          icon: "color-palette-outline",
          title: "Paleta y colores",
          text: `${PALETTE_INFO[palette].label} · ${MODE_LABEL[themePreference]}`,
          keywords: "apariencia tema paleta color claro oscuro modo",
          right: swatchPreview,
          onPress: () => setLook(true),
        },
        {
          id: "modules",
          icon: "layers-outline",
          title: "Módulos de EVA",
          text: "Elige qué apartados quieres activar",
          keywords: "modulos apartados servicios personas prestamos plan personalizar ocultar",
          badge: { text: presetLabel, tone: "info" },
          onPress: () => go("/settings/modules"),
        },
        {
          id: "dashboard",
          icon: "apps-outline",
          title: "Qué mostrar en Inicio",
          text: "Cobros, pagos, renovaciones y presupuestos",
          keywords: "inicio dashboard tarjetas panel presupuestos cobros renovaciones",
          onPress: () => go("/settings/dashboard"),
        },
      ],
    },
    {
      title: "Automatización y avisos",
      items: [
        {
          id: "notifications",
          icon: "notifications-outline",
          title: "Avisos y recordatorios",
          text: "Qué avisar, a qué hora y silencio",
          keywords: "notificaciones avisos recordatorios alarmas",
          badge: notifBadge,
          onPress: () => go("/settings/notifications"),
        },
        {
          id: "rules",
          icon: "pricetags-outline",
          title: "Reglas de clasificación",
          text: "Asignan o sugieren la categoría",
          keywords: "reglas clasificacion categorias automatico",
          onPress: () => go("/rules"),
        },
        {
          id: "sender-rules",
          icon: "funnel-outline",
          title: "Reglas por remitente",
          text: "Para correos recibidos en Captura",
          keywords: "captura reglas remitente correo automatico",
          onPress: () => go("/capture/rules"),
        },
        {
          id: "general",
          icon: "options-outline",
          title: "Bloqueo y captura",
          text: "Tiempo de bloqueo, propuestas y duplicados",
          keywords: "general bloqueo automatico captura duplicados lote",
          onPress: () => go("/settings/general"),
        },
        ...(modules.people ? [{
          id: "refunds",
          icon: "return-down-back-outline" as IconName,
          title: "Devoluciones",
          text: "Dinero que debes devolver",
          keywords: "reembolsos devoluciones cobros",
          onPress: () => go("/refunds"),
        }] : []),
      ],
    },
    {
      title: "Seguridad y cuenta",
      items: [
        {
          id: "lock",
          icon: "lock-closed-outline",
          title: "PIN y huella",
          text: "Proteger EVA en este teléfono",
          keywords: "seguridad pin huella biometria bloqueo",
          badge: lockBadge,
          onPress: () => go("/settings/lock"),
        },
        {
          id: "backups",
          icon: "cloud-done-outline",
          title: "Respaldos",
          text: "Copias de seguridad y restaurar",
          keywords: "backup respaldo copia restaurar nube",
          onPress: () => go("/settings/backups"),
        },
        {
          id: "password",
          icon: "key-outline",
          title: "Cambiar contraseña",
          text: "Elige una contraseña nueva",
          keywords: "clave password contraseña cuenta acceso",
          onPress: () => go("/settings/password"),
        },
        {
          id: "billing",
          icon: "cash-outline",
          title: "Ajustes de cobro",
          text: "Días gratis y límite en bajas",
          keywords: "servicios suscripciones cobros dias gratis bajas",
          onPress: () => go("/settings/billing"),
        },
        {
          id: "account",
          icon: "shield-checkmark-outline",
          title: "Cuenta y privacidad",
          text: "Eliminar mi cuenta y mis datos",
          keywords: "privacidad eliminar borrar cuenta datos",
          onPress: () => go("/settings/account"),
        },
      ],
    },
    {
      title: "Soporte y app",
      items: [
        {
          id: "suggestions",
          icon: "chatbubble-ellipses-outline",
          title: "Sugerencias",
          text: "Cuéntame qué mejorar o qué falla",
          keywords: "ayuda soporte feedback error problema idea whatsapp correo",
          onPress: () => setSuggest(true),
        },
        {
          id: "about",
          icon: "information-circle-outline",
          title: "Acerca de EVA",
          text: aboutText,
          keywords: "version actualizacion ota servidor informacion app",
          badge: isUpdatePending ? { text: "Nueva", tone: "info" } : null,
          onPress: () => go("/settings/about"),
        },
      ],
    },
  ], [palette, themePreference, notifBadge, lockBadge, aboutText, isUpdatePending, isDark, modules.people, presetLabel]);

  // Todas las entradas (herramientas + perfil + ajustes) para el buscador rápido.
  const allSearchable = useMemo<Item[]>(() => {
    const tools: Item[] = [
      { id: "profile", icon: "person-outline", title: "Editar perfil", text: "Nombre, correo y foto", keywords: "perfil avatar foto nombre correo", onPress: () => go("/settings/profile") },
      { id: "ai", icon: "chatbubble-ellipses-outline", title: "Análisis con IA", text: "Pregunta sobre tus gastos", keywords: "ia inteligencia gemini preguntar gastos", onPress: () => go("/analysis") },
      { id: "chats", icon: "chatbubbles-outline", title: "Conversaciones guardadas", text: "Tus conversaciones con la IA", keywords: "ia chats historial conversaciones", onPress: () => go("/analysis/chats") },
      { id: "capture", icon: "scan-outline", title: "Bandeja de captura", text: "Comprobantes y correos por revisar", keywords: "captura yape plin comprobantes correo foto pdf", badge: pendingCount > 0 ? { text: `${pendingCount} pend.`, tone: "danger" } : null, onPress: () => go("/capture") },
      { id: "reports", icon: "bar-chart-outline", title: "Resumen mensual", text: "Flujo, resultado y PDF", keywords: "reporte informe mensual flujo pdf", onPress: () => go("/reports") },
      { id: "export", icon: "download-outline", title: "Exportar", text: "CSV, Excel y PDF", keywords: "exportar descargar csv excel pdf datos", onPress: () => go("/export") },
      { id: "categories", icon: "pricetags-outline", title: "Categorías", text: "Categorías, subcategorías y auto-clasificación", keywords: "categorias subcategorias etiquetas organizar gastos ingresos automatico ia", onPress: () => go("/categories") },
    ];
    return [...tools, ...groups.flatMap((g) => g.items)];
  }, [groups, pendingCount]);

  const qNorm = norm(query.trim());
  const filtered = useMemo(
    () => (qNorm ? allSearchable.filter((it) => norm(`${it.title} ${it.text} ${it.keywords}`).includes(qNorm)) : []),
    [allSearchable, qNorm],
  );


  const confirmLogout = async () => {
    const ok = await dialog.confirm({
      title: "¿Cerrar sesión?",
      message: "Tendrás que volver a iniciar sesión para ver tus datos.",
      confirmLabel: "Cerrar sesión",
      cancelLabel: "Quedarme",
      danger: true,
    });
    if (ok) await logout();
  };

  return (
    <Screen title="Más" back={false}>
      {/* Buscador rápido */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
          paddingHorizontal: 14,
          borderRadius: 16,
          backgroundColor: colors.card,
        }}
      >
        <Ionicons name="search-outline" size={18} color={qNorm ? colors.primary : colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar herramienta o ajuste…"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={{ flex: 1, color: colors.text, fontSize: 14, fontFamily: "Asap", paddingVertical: 8 }}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery("")} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda">
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </TouchableOpacity>
        )}
      </View>

      {qNorm ? (
        filtered.length === 0 ? (
          <Empty icon="search-outline" title="Sin resultados" text={`No encontramos nada con «${query.trim()}».`} />
        ) : (
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {filtered.map((it, idx) => (
              <SettingRow
                key={it.id}
                icon={it.icon}
                title={it.title}
                text={it.text}
                ink={colors.textSecondary}
                badge={it.badge}
                right={it.right}
                last={idx === filtered.length - 1}
                onPress={it.onPress}
              />
            ))}
          </Card>
        )
      ) : (
        <>
          {/* Tarjeta de perfil protagonista */}
          <TouchableOpacity onPress={() => go("/settings/profile")} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Editar perfil">
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16 }}>
              {profile?.avatarUrl ? (
                <Image
                  source={{ uri: profile.avatarUrl }}
                  style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.elevated }}
                />
              ) : (
                <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySurface }}>
                  <Text style={{ color: colors.onPrimary, fontSize: 23, fontFamily: "AsapBold" }}>
                    {name.trim().charAt(0).toUpperCase() || "E"}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Txt bold size={18} numberOfLines={1}>{name}</Txt>
                <Txt size={13} muted numberOfLines={1}>{profile?.email ?? "Toca para completar tu perfil"}</Txt>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text style={{ color: colors.primary, fontSize: 13, fontFamily: "AsapSemiBold" }}>Editar</Text>
              </View>
            </Card>
          </TouchableOpacity>

          {/* Herramientas: las mismas filas que el resto de la pantalla */}
          <View style={{ gap: 6 }}>
            <SectionLabel>Herramientas</SectionLabel>
            <Card style={{ paddingVertical: 4, gap: 0 }}>
              <SettingRow icon="chatbubble-ellipses-outline" title="Análisis con IA" text="Pregunta sobre tus gastos" ink={colors.textSecondary} onPress={() => go("/analysis")} />
              <SettingRow
                icon="scan-outline"
                title="Captura"
                text={pendingCount > 0 ? `${pendingCount} por revisar` : "Comprobantes y correos"}
                ink={colors.textSecondary}
                badge={pendingCount > 0 ? { text: String(pendingCount), tone: "danger" } : null}
                onPress={() => go("/capture")}
              />
              <SettingRow icon="bar-chart-outline" title="Resumen mensual" text="Flujo, resultado y PDF" ink={colors.textSecondary} onPress={() => go("/reports")} />
              <SettingRow icon="download-outline" title="Exportar" text="CSV, Excel y PDF" ink={colors.textSecondary} onPress={() => go("/export")} />
              <SettingRow icon="pricetags-outline" title="Categorías" text="Organiza y clasifica solo" ink={colors.textSecondary} onPress={() => go("/categories")} />
              <SettingRow icon="chatbubbles-outline" title="Historial IA" text="Conversaciones guardadas" ink={colors.textSecondary} last onPress={() => go("/analysis/chats")} />
            </Card>
          </View>

          {/* Configuración agrupada en 4 tarjetas limpias */}
          {groups.map((g) => (
            <View key={g.title} style={{ gap: 6 }}>
              <SectionLabel>{g.title}</SectionLabel>
              <Card style={{ paddingVertical: 4, gap: 0 }}>
                {g.items.map((it, idx) => {
                  const isAppearance = it.id === "appearance";
                  return (
                    <React.Fragment key={it.id}>
                      <SettingRow
                        icon={it.icon}
                        title={it.title}
                        text={it.text}
                        ink={colors.textSecondary}
                        badge={it.badge}
                        right={it.right}
                        last={!isAppearance && idx === g.items.length - 1}
                        onPress={it.onPress}
                      />
                      {/* Selector rápido de modo Claro / Oscuro / Sistema en 1 toque */}
                      {isAppearance && (
                        <View
                          style={{
                            flexDirection: "row",
                            gap: 6,
                            paddingVertical: 10,
                            borderBottomWidth: idx === g.items.length - 1 ? 0 : 1,
                            borderBottomColor: colors.border,
                          }}
                        >
                          {MODE_OPTIONS.map((m) => {
                            const on = themePreference === m.id;
                            return (
                              <TouchableOpacity
                                key={m.id}
                                onPress={() => setTheme(m.id)}
                                activeOpacity={0.8}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: on }}
                                style={{
                                  flex: 1,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: 5,
                                  height: 36,
                                  borderRadius: 12,
                                  backgroundColor: on ? colors.primarySurface : `${colors.text}0A`,
                                }}
                              >
                                <Ionicons name={m.icon} size={14} color={on ? colors.onPrimary : colors.textSecondary} />
                                <Text style={{ color: on ? colors.onPrimary : colors.text, fontSize: 12.5, fontFamily: "AsapBold" }}>
                                  {m.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </React.Fragment>
                  );
                })}
              </Card>
            </View>
          ))}

          {/* Cerrar sesión separado */}
          <Card style={{ paddingVertical: 2, gap: 0, marginTop: 4 }}>
            <SettingRow
              icon="log-out-outline"
              title="Cerrar sesión"
              ink={colors.expenseStrong}
              danger
              last
              onPress={confirmLogout}
            />
          </Card>

          <TouchableOpacity onPress={() => go("/settings/about")} activeOpacity={0.7} accessibilityRole="button" style={{ alignItems: "center", paddingTop: 2, paddingBottom: 4 }}>
            <Txt size={11} muted>EVA v{appVersion} · {channel}</Txt>
          </TouchableOpacity>
        </>
      )}

      <SuggestionSheet visible={suggest} onClose={() => setSuggest(false)} />

      <BottomSheet visible={look} onClose={() => setLook(false)} title="Apariencia" maxHeight={0.8}>
        <AppearanceCard bare />
      </BottomSheet>
    </Screen>
  );
}
