import React, { useContext, useEffect, useState } from "react";
import { ActivityIndicator, Appearance, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import Svg, { G, Path } from "react-native-svg";
import { errorMessage } from "../../api/client";
import { Palettes, type ThemeColors } from "../../constants/Colors";
import { control, hitSlopFor, radius, screenPadding } from "../../constants/Layout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { sendErrorReport } from "../../utils/errorReport";

/** Las líneas curvas de EVA; la del centro está partida. Coordenadas en un lienzo de 390 × 300. */
const LINES = [
  { d: "M-20 176 C 120 188, 180 40, 420 38", o: 0.14 },
  { d: "M-20 191 C 120 201, 180 51, 420 46", o: 0.24 },
  { d: "M-20 206 C 120 214, 180 62, 420 54", o: 0.36 },
  { d: "M-20 221 C 120 227, 180 73, 420 62", o: 0.5 },
  { d: "M-20 251 C 120 253, 180 95, 420 78", o: 0.5 },
  { d: "M-20 266 C 120 266, 180 106, 420 86", o: 0.36 },
  { d: "M-20 281 C 120 279, 180 117, 420 94", o: 0.24 },
  { d: "M-20 296 C 120 292, 180 128, 420 102", o: 0.14 },
];
const BROKEN_LEFT = "M-20 236 C 45.8 237.9, 93.9 204.4, 151.4 167";
const BROKEN_RIGHT = "M181.7 147.6 C 240.5 111.4, 312 76.3, 420 70";

function BrokenLine({ colors }: { colors: ThemeColors }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice" fill="none">
      {LINES.map((l) => <Path key={l.d} d={l.d} stroke={colors.primary} strokeWidth={1.25} strokeOpacity={l.o} />)}
      <Path d={BROKEN_LEFT} stroke={colors.primary} strokeWidth={4} strokeLinecap="round" />
      {/* El otro tramo, caído y girado desde el corte. */}
      <G transform="translate(2 10) rotate(17 181.7 147.6)">
        <Path d={BROKEN_RIGHT} stroke={colors.primary} strokeWidth={4} strokeLinecap="round" />
      </G>
    </Svg>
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
export function ErrorView({ error, where, colors, onRetry, onBack, bottomSpace = 0 }: {
  error: unknown; where: string; colors: ThemeColors; onRetry: () => void; onBack?: () => void;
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
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ flexGrow: 1 }} bounces={false} showsVerticalScrollIndicator={false}>
      <View style={{ flex: 1, minHeight: 200 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <BrokenLine colors={colors} />
      </View>
      <View style={{ width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: screenPadding, paddingTop: 8, paddingBottom: 24 + (insets?.bottom ?? 0) + bottomSpace }}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, fontFamily: "AsapBold" }}>Algo salió mal</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 15, lineHeight: 22, fontFamily: "Asap", marginTop: 6 }}>
          No pudimos mostrar esta pantalla. Lo que ya guardaste sigue intacto.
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
  const { colors } = useAppTheme();
  const router = useRouter();
  const where = usePathname();
  return <ErrorView error={error} where={where} colors={colors} onRetry={retry} onBack={canLeave && router.canGoBack() ? () => router.back() : undefined} bottomSpace={canLeave ? 0 : TAB_BAR_SPACE} />;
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
  return <ErrorView error={error} where="inicio de la app" colors={Palettes.slate[Appearance.getColorScheme() === "dark" ? "dark" : "light"]} onRetry={() => { void retry(); }} />;
}
