import React, { useEffect, useRef } from "react";
import { Animated, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../../hooks/useAppTheme";
import { useReduceMotion } from "../../hooks/useReduceMotion";
import { dismissSaved, useSavedNotice } from "../../utils/saved";

const VISIBLE_MS = 2600;

/** Confirmación breve tras registrar algo. Va encima de «Actualizando datos…», no tapa toques y se va sola. */
export default function SavedToast() {
  const notice = useSavedNotice();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const show = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notice) return;
    show.setValue(0);
    Animated.timing(show, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const t = setTimeout(() => {
      Animated.timing(show, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => { if (finished) dismissSaved(notice.id); });
    }, VISIBLE_MS);
    return () => clearTimeout(t);
  }, [notice, show]);

  if (!notice) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 24, right: 24, bottom: insets.bottom + 160, alignItems: "center" }}>
      <Animated.View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 14, backgroundColor: colors.elevated,
          opacity: show, transform: [{ translateY: reduce ? 0 : show.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <Ionicons name="checkmark-circle" size={18} color={colors.incomeStrong} />
        <Text numberOfLines={2} style={{ flexShrink: 1, color: colors.text, fontSize: 14, fontFamily: "AsapSemiBold" }}>{notice.text}</Text>
      </Animated.View>
    </View>
  );
}
