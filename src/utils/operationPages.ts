import { api } from "../api/client";
import type { OperationItem } from "../api/types";

export type OperationQuery = Record<string, string | number | undefined>;
export interface OperationPage { items: OperationItem[]; nextCursor: string | null }

/** Une dos tandas sin repetir: si entre una y otra se registró algo, la siguiente puede traer de nuevo la última fila. */
export function mergeOperations(a: OperationItem[], b: OperationItem[]): OperationItem[] {
  const seen = new Set(a.map((o) => o.id));
  return [...a, ...b.filter((o) => !seen.has(o.id))];
}

/** Pide `pages` tandas seguidas de movimientos (o todas las que haya) y las une. */
export async function collectOperations(query: OperationQuery, limit: number, pages = Infinity): Promise<OperationPage> {
  let out: OperationPage = { items: [], nextCursor: null };
  for (let n = 0; n < pages; n++) {
    const r = await api.operations({ ...query, limit, cursor: out.nextCursor ?? undefined });
    out = { items: mergeOperations(out.items, r.items), nextCursor: r.nextCursor };
    if (!r.nextCursor) break;
  }
  return out;
}
