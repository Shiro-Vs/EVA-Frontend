import React, { useEffect, useRef } from "react";
import { Animated, View, type DimensionValue } from "react-native";
import { radius } from "../../constants/Layout";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useReduceMotion } from "../../hooks/useReduceMotion";

/** Contenedor de siluetas: aparece suave (si la carga es inmediata no se nota) y respira despacio solo mientras se espera. */
function Shell({ children }: { children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const appear = Animated.timing(o, { toValue: 1, duration: 260, delay: 90, useNativeDriver: true });
    const breathe = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0.55, duration: 800, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 800, useNativeDriver: true }),
    ]));
    appear.start(({ finished }) => { if (finished && !reduce) breathe.start(); });
    return () => { appear.stop(); breathe.stop(); };
  }, [o, reduce]);
  return <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando" style={{ gap: 12, opacity: o }}>{children}</Animated.View>;
}

function Block({ w, h, r = 6 }: { w: DimensionValue; h: number; r?: number }) {
  const { colors } = useAppTheme();
  return <View style={{ width: w, height: h, borderRadius: r, backgroundColor: `${colors.text}1F` }} />;
}

function Rows({ rows }: { rows: number }) {
  const { colors } = useAppTheme();
  return (
    <View>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
          <Block w={22} h={22} r={11} />
          <View style={{ flex: 1, gap: 6 }}>
            <Block w={i % 2 ? "48%" : "62%"} h={12} />
            <Block w={i % 2 ? "66%" : "44%"} h={9} />
          </View>
          <Block w={58} h={12} />
        </View>
      ))}
    </View>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  const { colors } = useAppTheme();
  return <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: 18, gap: 12 }}>{children}</View>;
}

/** Lista de filas mientras carga. */
export const SkeletonList = ({ rows = 5 }: { rows?: number }) => <Shell><Rows rows={rows} /></Shell>;

/** Tarjetas apiladas con barra (presupuestos y metas) mientras cargan. */
export const SkeletonCards = ({ cards = 4 }: { cards?: number }) => (
  <Shell>{Array.from({ length: cards }, (_, i) => <Panel key={i}><Block w="46%" h={13} /><Block w="100%" h={6} /><Block w="64%" h={9} /></Panel>)}</Shell>
);

/** Pantalla con tarjeta de resumen y lista debajo mientras carga. */
export const SkeletonScreen = ({ rows = 5 }: { rows?: number }) => (
  <Shell><Panel><Block w="38%" h={10} /><Block w="58%" h={28} /><Block w="74%" h={10} /></Panel><Rows rows={rows} /></Shell>
);
