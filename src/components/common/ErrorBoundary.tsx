import React, { useEffect, useState } from "react";
import { ActivityIndicator, Appearance, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { errorMessage } from "../../api/client";
import { Palettes, type ThemeColors } from "../../constants/Colors";
import { useAppTheme } from "../../hooks/useAppTheme";
import { sendErrorReport } from "../../utils/errorReport";

/** Aviso de que algo falló, con salida. No usa ningún contexto: tiene que poder mostrarse aunque falle lo demás. */
export function ErrorView({ error, where, colors, onRetry, onBack }: { error: unknown; where: string; colors: ThemeColors; onRetry: () => void; onBack?: () => void }) {
  const [report, setReport] = useState<"idle" | "busy" | "sent" | { failed: string }>("idle");
  const send = async () => {
    setReport("busy");
    try { await sendErrorReport(error, where); setReport("sent"); } catch (e) { setReport({ failed: errorMessage(e) }); }
  };
  const Action = ({ title, onPress, main }: { title: string; onPress: () => void; main?: boolean }) => (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button"
      style={{ minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: main ? colors.primarySurface : `${colors.primary}10` }}>
      <Text style={{ color: main ? colors.onPrimary : colors.primary, fontSize: 15, fontFamily: "AsapBold" }}>{title}</Text>
    </TouchableOpacity>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", padding: 32 }}>
      <View style={{ width: "100%", maxWidth: 380, gap: 10 }}>
        <Ionicons name="construct-outline" size={40} color={colors.primary} style={{ alignSelf: "center", marginBottom: 4 }} />
        <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 20, fontFamily: "AsapBold", textAlign: "center" }}>Algo salió mal aquí</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 14, fontFamily: "Asap", textAlign: "center", lineHeight: 20, marginBottom: 10 }}>
          Esta pantalla tuvo un problema y no se pudo mostrar. Lo que ya habías guardado sigue ahí.
        </Text>
        <Action title="Reintentar" main onPress={onRetry} />
        {onBack && <Action title="Volver" onPress={onBack} />}
        {report === "sent" ? (
          <Text accessibilityRole="alert" style={{ color: colors.textSecondary, fontSize: 13, fontFamily: "Asap", textAlign: "center", marginTop: 6 }}>Reporte enviado. ¡Gracias!</Text>
        ) : report === "busy" ? <ActivityIndicator color={colors.primary} style={{ marginTop: 10 }} /> : (
          <>
            <TouchableOpacity onPress={send} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.primary, fontSize: 14, fontFamily: "AsapSemiBold" }}>Enviar reporte del error</Text>
            </TouchableOpacity>
            <Text style={{ color: typeof report === "object" ? colors.expenseStrong : colors.textSecondary, fontSize: 12, fontFamily: "Asap", textAlign: "center" }}>
              {typeof report === "object" ? report.failed : "Se envía el mensaje técnico del error, con tu nombre y tu correo."}
            </Text>
          </>
        )}
      </View>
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

function ScreenError({ error, retry, canLeave }: { error: unknown; retry: () => void; canLeave: boolean }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const where = usePathname();
  return <ErrorView error={error} where={where} colors={colors} onRetry={retry} onBack={canLeave && router.canGoBack() ? () => router.back() : undefined} />;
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
