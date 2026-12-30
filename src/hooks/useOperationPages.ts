import { useRef, useState } from "react";
import { api, errorMessage } from "../api/client";
import { collectOperations, mergeOperations, type OperationQuery } from "../utils/operationPages";
import { useAsync } from "./useAsync";

/**
 * Movimientos por tandas, para que ninguna lista se corte sin avisar: `hasMore` dice si quedan y `loadMore` los trae.
 * Con `query` en null todavía no se pide nada (falta un dato de la pantalla). Al recargar se vuelve a pedir todo lo visto.
 */
export function useOperationPages(query: OperationQuery | null, limit = 50) {
  const key = JSON.stringify(query);
  const pages = useRef(1); // cuántas tandas se están viendo
  const list = useAsync(async () => (query ? { key, pages: pages.current, ...(await collectOperations(query, limit, pages.current)) } : null), [key]);
  const data = list.data?.key === key ? list.data : null; // lo de otra consulta no se muestra ni se continúa
  pages.current = data?.pages ?? 1;
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const loadMore = async () => {
    const base = data;
    if (!query || !base?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const r = await api.operations({ ...query, limit, cursor: base.nextCursor });
      // Si mientras tanto la lista se recargó o cambió de consulta, esta tanda ya no encaja.
      list.setData((now) => (now === base ? { key, pages: base.pages + 1, items: mergeOperations(base.items, r.items), nextCursor: r.nextCursor } : now));
    } catch (e) {
      setMoreError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  return { items: data?.items ?? [], ready: !!data, loading: list.loading, error: list.error, reload: list.reload, hasMore: !!data?.nextCursor, loadMore, loadingMore, moreError };
}

export type OperationPages = ReturnType<typeof useOperationPages>;
