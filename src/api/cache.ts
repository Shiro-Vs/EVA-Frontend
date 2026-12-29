import AsyncStorage from "@react-native-async-storage/async-storage";

// Caché de consulta (09 §5): guarda la última respuesta de cada lectura para poder VER los datos sin conexión.
// Nunca guarda escrituras ni inventa confirmaciones (RN-OF01, RN-OF05) y se borra al cerrar sesión (RN-OF04).

const PREFIX = "eva.cache:";
const INDEX = "eva.cache.index";
const LAST_WRITE = "eva.cache.lastWrite";
const MAX_ENTRIES = 150;
const MAX_BYTES = 400_000; // una respuesta más grande no se guarda

export interface CacheEntry { at: string; version?: number; data: unknown }

let index: string[] | null = null;
let indexLoad: Promise<string[]> | null = null;
/** Cambia con cada borrado: una respuesta pedida por la sesión anterior ya no puede guardarse ni leerse en la nueva. */
let generation = 0;
let clearing: Promise<void> | null = null;

export const cacheGeneration = () => generation;

async function loadIndex(): Promise<string[]> {
  if (index) return index;
  // Una sola lectura compartida: con varias a la vez, cada una pisaría la lista de la otra.
  indexLoad ??= AsyncStorage.getItem(INDEX).then((raw) => JSON.parse(raw ?? "[]") as string[]).catch(() => [] as string[]).then((loaded) => { index ??= loaded; indexLoad = null; return index; });
  return indexLoad;
}

/** Guarda la lectura. Si el almacenamiento falla, la app sigue funcionando sin caché. `gen`: sesión que pidió el dato. */
export async function cacheWrite(key: string, entry: CacheEntry, gen = generation): Promise<void> {
  try {
    const raw = JSON.stringify(entry);
    if (raw.length > MAX_BYTES) return;
    if (clearing) await clearing;
    const idx = await loadIndex();
    if (gen !== generation) return;
    const next = [...idx.filter((k) => k !== key), key];
    const drop = next.length > MAX_ENTRIES ? next.splice(0, next.length - MAX_ENTRIES) : [];
    index = next;
    await AsyncStorage.setItem(PREFIX + key, raw);
    if (gen !== generation) { await AsyncStorage.removeItem(PREFIX + key); return; } // se cerró la sesión mientras se guardaba
    await AsyncStorage.setItem(INDEX, JSON.stringify(next));
    if (drop.length) await AsyncStorage.multiRemove(drop.map((k) => PREFIX + k));
  } catch { /* sin caché */ }
}

export async function cacheRead(key: string): Promise<CacheEntry | null> {
  try {
    if (clearing) await clearing;
    const gen = generation;
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (gen !== generation) return null;
    return raw ? (JSON.parse(raw) as CacheEntry) : null;
  } catch { return null; }
}

/** Borra todo lo guardado: al cerrar sesión o al entrar otro usuario (RN-OF04). */
export function cacheClear(): Promise<void> {
  generation++;
  index = [];
  lastWrite = "";
  const run = (async () => {
    try {
      // Por prefijo y no por la lista: así tampoco queda nada que la lista hubiera perdido.
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k === INDEX || k === LAST_WRITE || k.startsWith(PREFIX));
      if (keys.length) await AsyncStorage.multiRemove(keys);
    } catch { /* nada que borrar */ }
  })();
  clearing = run;
  return run.finally(() => { if (clearing === run) clearing = null; });
}

/** Momento del último cambio enviado por la persona ("" = ninguno; null = aún sin leer del teléfono). */
let lastWrite: string | null = null;

/** Se registró o editó algo: lo guardado antes ya no se enseña como actual (parecería que el cambio se perdió). */
export async function cacheMarkWrite(): Promise<void> {
  lastWrite = new Date().toISOString();
  try { await AsyncStorage.setItem(LAST_WRITE, lastWrite); } catch { /* vale lo que hay en memoria */ }
}

/** Como `cacheRead`, pero solo si el dato es posterior al último cambio. Sin conexión se sigue usando `cacheRead`. */
export async function cacheReadCurrent(key: string): Promise<CacheEntry | null> {
  const hit = await cacheRead(key);
  if (lastWrite === null) {
    const stored = await AsyncStorage.getItem(LAST_WRITE).catch(() => null);
    lastWrite ??= stored ?? "";
  }
  return hit && hit.at > lastWrite ? hit : null;
}

export const _cacheReset = () => { index = null; lastWrite = null; indexLoad = null; clearing = null; };
