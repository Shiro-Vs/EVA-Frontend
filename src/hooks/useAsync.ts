import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../api/client";
import { useConnectivity } from "../api/connectivity";
import { fromCache, newKey } from "../api/http";
import { updating } from "../api/updating";

const RECONNECT_COOLDOWN_MS = 10_000;

/**
 * Carga datos al montar y cuando cambian las dependencias; permite recargar a mano. Solo cuenta la ÚLTIMA carga pedida: una
 * respuesta atrasada (p. ej. la del mes anterior) se descarta.
 * Con `cached` muestra al instante lo último guardado y lo reemplaza al llegar lo nuevo. Es para pantallas de consulta y listas
 * de opciones; no usarlo donde se edita con versión (If-Match) ni en cargas que encadenan peticiones.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], { cached = false }: { cached?: boolean } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false); // lo que se ve es lo guardado; lo nuevo aún no llega
  const seq = useRef(0); // número de la carga vigente; al desmontar o cambiar de dependencias, las anteriores dejan de valer
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const lastLoad = useRef(0);
  const hasData = useRef(false);
  const reload = useCallback(async () => {
    const mine = ++seq.current;
    lastLoad.current = Date.now();
    // Solo la primera carga muestra «cargando»; al recargar con datos ya en pantalla se refresca en silencio (evita el parpadeo).
    if (!hasData.current) setLoading(true);
    try {
      const r = await fnRef.current();
      if (mine === seq.current) { hasData.current = true; setData(r); setStale(false); setError(null); }
    } catch (e) {
      if (mine === seq.current) setError(errorMessage(e));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  // Al volver la conexión, lo que se mostraba desde la caché se refresca solo.
  const { offline } = useConnectivity();
  const wasOffline = useRef(false);
  useEffect(() => {
    // Con enfriamiento: si un endpoint falla y otro acierta, la conexión «parpadea» y sin esto todo se recargaría en bucle.
    if (wasOffline.current && !offline && Date.now() - lastLoad.current > RECONNECT_COOLDOWN_MS) void reload();
    wasOffline.current = offline;
  }, [offline, reload]);

  useEffect(() => {
    setError(null);
    let settled = false;
    let stopUpdating: (() => void) | undefined;
    void reload().finally(() => { settled = true; stopUpdating?.(); });
    const mine = seq.current;
    if (cached) {
      void fromCache(fnRef.current).then((hit) => {
        if (!hit || settled || mine !== seq.current) return; // ya llegó lo nuevo o se pidió otra cosa
        hasData.current = true;
        setData(hit.data);
        setStale(true);
        setLoading(false);
        stopUpdating = updating.start();
      });
    }
    return () => { seq.current++; stopUpdating?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, stale, reload, setData };
}

/**
 * Envío con efectos financieros. La clave de idempotencia se crea UNA vez por intento del usuario y se reutiliza si el
 * mismo intento se reenvía (doble toque, pérdida de conexión). Tras un éxito se renueva para la siguiente acción.
 */
export function useSubmit<A extends unknown[], R>(fn: (key: string, ...args: A) => Promise<R>) {
  const keyRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async (...args: A): Promise<R | undefined> => {
    if (busyRef.current) return undefined; // un solo envío a la vez (doble toque)
    busyRef.current = true;
    setBusy(true);
    setError(null);
    if (!keyRef.current) keyRef.current = newKey();
    try {
      const r = await fn(keyRef.current, ...args);
      keyRef.current = null; // éxito: la próxima acción es otra
      return r;
    } catch (e) {
      setError(errorMessage(e)); // se conserva la clave: reintentar es seguro
      return undefined;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [fn]);

  /** Cambiar los datos del formulario es una acción distinta: nueva clave. */
  const resetKey = useCallback(() => { keyRef.current = null; }, []);
  return { submit, busy, error, setError, resetKey };
}
