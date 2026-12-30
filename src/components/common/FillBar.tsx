import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useReduceMotion } from "../../hooks/useReduceMotion";
import { successHaptic } from "../../utils/saved";

// Último valor mostrado de cada barra: la primera vez crece desde cero; después solo se mueve lo que cambió.
const last = new Map<string, { pct: number; achieved: boolean }>();

/** Barra de progreso. Con `achieved`, celebra una sola vez cuando la meta pasa de pendiente a cumplida mientras se usa la app. */
export default function FillBar({ id, pct, color, height = 6, achieved = false }: { id: string; pct: number; color: string; height?: number; achieved?: boolean }) {
  const { colors } = useAppTheme();
  const reduce = useReduceMotion();
  const to = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const fill = useRef(new Animated.Value(reduce ? to : last.get(id)?.pct ?? 0)).current;
  const shine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const before = last.get(id);
    last.set(id, { pct: to, achieved });
    const celebrate = !!before && !before.achieved && achieved;
    const shineOnce = () => {
      if (!celebrate) return;
      successHaptic();
      if (!reduce) Animated.sequence([
        Animated.timing(shine, { toValue: 1, duration: 220, useNativeDriver: false }),
        Animated.timing(shine, { toValue: 0, duration: 520, useNativeDriver: false }),
      ]).start();
    };
    if (reduce) { fill.setValue(to); shineOnce(); return; }
    const a = Animated.timing(fill, { toValue: to, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start(({ finished }) => { if (finished) shineOnce(); });
    return () => a.stop();
  }, [id, to, achieved, reduce, fill, shine]);

  return (
    <View style={{ height, borderRadius: height / 2, overflow: "hidden", backgroundColor: colors.border }}>
      <Animated.View style={{ height: "100%", width: fill.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"] }), backgroundColor: color }}>
        <Animated.View style={{ flex: 1, backgroundColor: "#FFFFFF", opacity: shine.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75] }) }} />
      </Animated.View>
    </View>
  );
}
