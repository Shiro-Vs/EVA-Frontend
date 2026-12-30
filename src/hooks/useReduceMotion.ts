import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

// Opción «reducir movimiento» del teléfono: se consulta una vez para toda la app y se escucha si cambia.
let reduced = false;
let started = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => { if (v !== reduced) { reduced = v; listeners.forEach((l) => l()); } };

function start() {
  if (started) return;
  started = true;
  AccessibilityInfo.isReduceMotionEnabled?.()?.then(set).catch(() => {});
  AccessibilityInfo.addEventListener?.("reduceMotionChanged", set);
}
start();

export const useReduceMotion = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => reduced, () => reduced);
