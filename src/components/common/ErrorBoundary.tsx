import React, { useContext, useEffect, useState } from "react";
import { ActivityIndicator, Appearance, Image, ScrollView, Text, TouchableOpacity, View, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { errorMessage } from "../../api/client";
import { Palettes, type ThemeColors } from "../../constants/Colors";
import { control, hitSlopFor, radius, screenPadding } from "../../constants/Layout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { sendErrorReport } from "../../utils/errorReport";

// Las mismas curvas de la tarjeta de cabecera, en grande: un abanico en una esquina (lienzo de 390 × 240).
const LINES = [
  { d: "M70 -10 C 128 120, 218 206, 400 232", o: 0.4 },
  { d: "M96 -10 C 148.8 109.1, 231 185.2, 400 203.4", o: 0.6 },
  { d: "M122 -10 C 169.6 98.2, 244 164.4, 400 174.8", o: 0.8 },
  { d: "M148 -10 C 190.4 87.2, 257 143.6, 400 146.2", o: 1 },
  { d: "M174 -10 C 211.2 76.3, 270 122.8, 400 117.6", o: 0.9 },
  { d: "M200 -10 C 232 65.4, 283 102, 400 89", o: 0.7 },
  { d: "M226 -10 C 252.8 54.5, 296 81.2, 400 60.4", o: 0.5 },
];
const LOGO_LIGHT_BG = require("../../../assets/LogoEVA_Fclaro.png");
const LOGO_DARK_BG = require("../../../assets/LogoEVA_Foscuro.png");

/** Fondo: el abanico arriba a la derecha y, girado, abajo a la izquierda. Muy tenue, para no competir con el texto. */
function BackgroundLines({ colors, dark }: { colors: ThemeColors; dark: boolean }) {
  const corner = (style: ViewStyle) => (
    <View style={[{ position: "absolute", width: "100%", maxWidth: 520, aspectRatio: 390 / 240 }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 390 240" fill="none">
        {LINES.map((l) => <Path key={l.d} d={l.d} stroke={colors.primary} strokeWidth={1} strokeOpacity={l.o * (dark ? 0.24 : 0.2)} />)}
      </Svg>
    </View>
  );
  return (
    <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden", pointerEvents: "none" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {corner({ top: 0, right: 0 })}
      {corner({ bottom: 0, left: 0, transform: [{ rotate: "180deg" }] })}
    </View>
  );
}

function Action({ title, onPress, colors, main }: { title: string; onPress: () => void; colors: ThemeColors; main?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button"
      style={{ minHeight: control.regular, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: main ? colors.primarySurface : `${colors.primary}14` }}>
      <Text style={{ color: main ? colors.onPrimary : colors.primary, fontSize: 15, fontFamily: "AsapBold" }}>{title}</Text>
    </TouchableOpacity>
  );
}

/** Aviso de que algo falló, con salida. No depende de ningún contexto: tiene que poder mostrarse aunque falle lo demás. */
export function ErrorView({ error, where, colors, dark, onRetry, onBack, bottomSpace = 0 }: {
  error: unknown; where: string; colors: ThemeColors; dark: boolean; onRetry: () => void; onBack?: () => void;
  /** Lo que tapa la barra de abajo en las pestañas. */
  bottomSpace?: number;
}) {
  const insets = useContext(SafeAreaInsetsContext); // null si falló antes de que exista
  const [report, setReport] = useState<"idle" | "busy" | "sent" | { failed: string }>("idle");
  const failed = typeof report === "object" ? report.failed : null;
  const sent = report === "sent";
  const send = async () => {
    setReport("busy");
    try { await sendErrorReport(error, where); setReport("sent"); } catch (e) { setReport({ failed: errorMessage(e) }); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <BackgroundLines colors={colors} dark={dark} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: screenPadding, paddingTop: 24 + (insets?.top ?? 0), paddingBottom: 24 + (insets?.bottom ?? 0) + bottomSpace }} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={{ width: "100%", maxWidth: 420, alignSelf: "center" }}>
          <Image source={dark ? LOGO_DARK_BG : LOGO_LIGHT_BG} resizeMode="contain" fadeDuration={0} accessible={false} style={{ width: 88, height: 88, alignSelf: "center" }} />
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 26, lineHeight: 32, letterSpacing: -0.3, fontFamily: "AsapBold", textAlign: "center", marginTop: 20 }}>Algo salió mal</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 15, lineHeight: 22, fontFamily: "Asap", textAlign: "center", marginTop: 6 }}>
            No pudimos mostrar esta pantalla.{"\n"}Lo que ya guardaste sigue intacto.
          </Text>
          <View style={{ gap: 10, marginTop: 24 }}>
            <Action title="Reintentar" main colors={colors} onPress={onRetry} />
            {onBack && <Action title="Volver" colors={colors} onPress={onBack} />}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24, padding: 14, borderRadius: radius.lg, backgroundColor: colors.card }}>
            <Ionicons name={sent ? "checkmark-circle" : "mail-outline"} size={22} color={sent ? colors.incomeStrong : colors.textSecondary} />
            <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
              <Text style={{ color: colors.text, fontSize: 14, fontFamily: "AsapSemiBold" }}>{sent ? "Reporte enviado" : "Ayúdanos a corregirlo"}</Text>
              <Text style={{ color: failed ? colors.expenseStrong : colors.textSecondary, fontSize: 12.5, lineHeight: 17, fontFamily: "Asap", marginTop: 1 }}>
                {sent ? "Gracias. Lo revisaremos." : failed ?? "Envía el error técnico con tu nombre y tu correo."}
              </Text>
            </View>
            {!sent && (
              <TouchableOpacity onPress={send} disabled={report === "busy"} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Enviar reporte del error" hitSlop={hitSlopFor(control.small)}
                style={{ minWidth: 68, minHeight: control.small, borderRadius: radius.tile, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, backgroundColor: `${colors.primary}1A` }}>
                {report === "busy" ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={{ color: colors.primary, fontSize: 13.5, fontFamily: "AsapBold" }}>Enviar</Text>}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

class Boundary extends React.Component<{ children: React.ReactNode; fallback: (error: unknown, retry: () => void) => React.ReactNode }, { failed: { error: unknown } | null }> {
  state: { failed: { error: unknown } | null } = { failed: null };
  static getDerivedStateFromError(error: unknown) { return { failed: { error } }; }
  render() {
    const { failed } = this.state;
    return failed ? this.props.fallback(failed.error, () => this.setState({ failed: null })) : this.props.children;
  }
}

/** Alto de la barra flotante de pestañas con el «+» y su margen. */
const TAB_BAR_SPACE = 104;

function ScreenError({ error, retry, canLeave }: { error: unknown; retry: () => void; canLeave: boolean }) {
  const { colors, isDark } = useAppTheme();
  const router = useRouter();
  const where = usePathname();
  return <ErrorView error={error} where={where} colors={colors} dark={isDark} onRetry={retry} onBack={canLeave && router.canGoBack() ? () => router.back() : undefined} bottomSpace={canLeave ? 0 : TAB_BAR_SPACE} />;
}

/** Envuelve cada pantalla del navegador: si una falla, solo se cae esa y el resto de la app sigue. */
export const guardScreen = ({ children }: { children: React.ReactNode }) => (
  <Boundary fallback={(error, retry) => <ScreenError error={error} retry={retry} canLeave />}>{children}</Boundary>
);
/** Igual, para las pestañas: ahí se sale con la barra de abajo. */
export const guardTab = ({ children }: { children: React.ReactNode }) => (
  <Boundary fallback={(error, retry) => <ScreenError error={error} retry={retry} canLeave={false} />}>{children}</Boundary>
);

/** Último recurso, si falla lo que envuelve a toda la app (sesión, tema…). */
export function RootErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { SplashScreen.hideAsync().catch(() => {}); }, []); // si no, se quedaría en la pantalla de carga
  const dark = Appearance.getColorScheme() === "dark";
  return <ErrorView error={error} where="inicio de la app" colors={Palettes.slate[dark ? "dark" : "light"]} dark={dark} onRetry={() => { void retry(); }} />;
}
