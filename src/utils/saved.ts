import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

export interface SavedNotice { id: number; text: string }

const FRESH_MS = 60_000; // pasado este tiempo, el movimiento ya no se resalta
let notice: SavedNotice | null = null;
let seq = 0;
let fresh: { operationId: string; at: number } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function successHaptic() {
  if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Busca el movimiento creado en la respuesta del servidor, que lo devuelve en sitios distintos según el tipo de registro. */
export function operationIdOf(r: unknown): string | null {
  const o = r as { operationId?: unknown; receipt?: { operationId?: unknown }; payment?: { operationId?: unknown } } | null | undefined;
  const id = o?.operationId ?? o?.receipt?.operationId ?? o?.payment?.operationId;
  return typeof id === "string" ? id : null;
}

/** Avisar que algo quedó registrado. Llamar SOLO cuando el servidor ya confirmó. */
export function notifySaved(text: string, operationId?: string | null) {
  notice = { id: ++seq, text };
  fresh = operationId ? { operationId, at: Date.now() } : null;
  successHaptic();
  emit();
}

export function dismissSaved(id: number) {
  if (notice?.id === id) { notice = null; emit(); }
}

export const isFresh = (operationId: string) => fresh?.operationId === operationId && Date.now() - fresh.at < FRESH_MS;

/** Devuelve true una sola vez para el movimiento recién registrado: así solo se resalta en la primera lista donde se ve. */
export function takeFresh(operationId: string): boolean {
  if (!isFresh(operationId)) return false;
  fresh = null;
  return true;
}

export const useSavedNotice = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => notice, () => notice);
