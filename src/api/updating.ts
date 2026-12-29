import { useSyncExternalStore } from "react";

// Cuántas cargas están mostrando datos guardados mientras llega lo nuevo: así la app puede avisarlo en vez de callarlo.
let count = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const updating = {
  get: () => count > 0,
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  /** Devuelve cómo terminarla; llamarlo más de una vez no descuenta de más. */
  start() {
    let open = true;
    count++; emit();
    return () => { if (!open) return; open = false; count--; emit(); };
  },
};

export const useUpdating = () => useSyncExternalStore(updating.subscribe, updating.get, updating.get);
