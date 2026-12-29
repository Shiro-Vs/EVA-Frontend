import React, { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConnectivity } from "../../api/connectivity";
import { useUpdating } from "../../api/updating";
import { useAppTheme } from "../../hooks/useAppTheme";

const DELAY_MS = 500; // si lo nuevo llega enseguida, no hace falta avisar

/** Aviso flotante: lo que se ve es lo último guardado y se está actualizando. No tapa toques ni mueve el contenido. */
export default function UpdatingPill() {
  const active = useUpdating();
  const { offline } = useConnectivity();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!active) { setVisible(false); return; }
    const t = setTimeout(() => setVisible(true), DELAY_MS);
    return () => clearTimeout(t);
  }, [active]);

  if (!visible || offline) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 116, alignItems: "center" }}>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.border }}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={{ color: colors.text, fontSize: 13, fontFamily: "AsapMedium" }}>Actualizando datos…</Text>
      </View>
    </View>
  );
}
