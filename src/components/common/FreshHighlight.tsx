import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Dimensions, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAppTheme } from "../../hooks/useAppTheme";
import { isFresh, takeFresh } from "../../utils/saved";

const BOTTOM_BAR = 90; // lo que tapa la barra de navegación flotante

/**
 * Fondo que ilumina un momento el movimiento recién registrado. Va como primer hijo de la fila.
 * Espera a que la fila esté a la vista: en Inicio la lista queda más abajo y se gastaría sin que nadie lo vea.
 */
export default function FreshHighlight({ operationId }: { operationId: string }) {
  const { colors } = useAppTheme();
  const [on, setOn] = useState(false);
  const box = useRef<View>(null);
  const glow = useRef(new Animated.Value(1)).current;

  useFocusEffect(useCallback(() => {
    if (!isFresh(operationId)) return;
    const t = setInterval(() => {
      if (!isFresh(operationId)) { clearInterval(t); return; }
      box.current?.measureInWindow((_x, y, _w, h) => {
        const visible = h > 0 && y >= 0 && y + h <= Dimensions.get("window").height - BOTTOM_BAR;
        if (visible && takeFresh(operationId)) setOn(true);
      });
    }, 250);
    return () => clearInterval(t);
  }, [operationId]));

  useEffect(() => {
    if (!on) return;
    glow.setValue(1);
    const a = Animated.timing(glow, { toValue: 0, delay: 1100, duration: 900, useNativeDriver: true });
    a.start(({ finished }) => { if (finished) setOn(false); });
    return () => a.stop();
  }, [on, glow]);

  if (!on && !isFresh(operationId)) return null;
  return (
    <View ref={box} collapsable={false} pointerEvents="none" style={{ position: "absolute", top: 3, bottom: 3, left: -10, right: -10 }}>
      {on && <Animated.View style={{ flex: 1, borderRadius: 12, backgroundColor: `${colors.primary}2E`, opacity: glow }} />}
    </View>
  );
}
