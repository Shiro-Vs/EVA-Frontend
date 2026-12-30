import React from "react";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import { api } from "../../api/client";
import type { OperationQuery } from "../../utils/operationPages";
import { useOperationPages, type OperationPages } from "../useOperationPages";

jest.mock("../../api/client", () => ({ errorMessage: (e: Error) => e.message, api: {} }));
jest.mock("../../api/http", () => ({ newKey: () => "k", fromCache: jest.fn(async () => null) }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let rows: string[];
const operations = jest.fn(async (q: OperationQuery) => {
  const from = Number(q.cursor ?? 0), to = from + Number(q.limit);
  return { items: rows.slice(from, to).map((id) => ({ id })), nextCursor: rows.length > to ? String(to) : null };
});
(api as unknown as Record<string, unknown>).operations = operations;

let last: OperationPages;
function Probe({ query }: { query: OperationQuery | null }) { last = useOperationPages(query, 2); return null; }
let tree: { update(e: React.ReactElement): void; unmount(): void };
const show = (query: OperationQuery | null) => act(async () => {
  if (tree) tree.update(React.createElement(Probe, { query })); else tree = create(React.createElement(Probe, { query }));
});
const ids = () => last.items.map((o) => o.id);

beforeEach(() => { rows = ["e", "d", "c", "b", "a"]; operations.mockClear(); });
afterEach(async () => { await act(async () => tree.unmount()); tree = undefined as never; });

describe("useOperationPages", () => {
  it("espera a tener consulta y sigue hasta el final sin cortar la lista", async () => {
    await show(null);
    expect(operations).not.toHaveBeenCalled();
    expect(last).toMatchObject({ ready: false, hasMore: false });
    await show({ kind: "transfer" });
    expect(ids()).toEqual(["e", "d"]);
    await act(async () => { await last.loadMore(); });
    await act(async () => { await last.loadMore(); });
    expect(ids()).toEqual(["e", "d", "c", "b", "a"]);
    expect(last.hasMore).toBe(false);
  });

  it("si entre tandas se registró otro, no repite filas; al recargar conserva todo lo que ya se veía", async () => {
    await show({});
    rows = ["f", ...rows];
    await act(async () => { await last.loadMore(); });
    expect(ids()).toEqual(["e", "d", "c"]);
    await act(async () => { await last.reload(); });
    expect(ids()).toEqual(["f", "e", "d", "c"]);
    expect(last.hasMore).toBe(true);
  });

  it("si falla una tanda, avisa y deja reintentar sin perder la lista", async () => {
    await show({});
    operations.mockRejectedValueOnce(new Error("sin conexión"));
    await act(async () => { await last.loadMore(); });
    expect(last.moreError).toBe("sin conexión");
    expect(ids()).toEqual(["e", "d"]);
    await act(async () => { await last.loadMore(); });
    expect(last.moreError).toBeNull();
    expect(ids()).toEqual(["e", "d", "c", "b"]);
  });

  it("al cambiar de consulta empieza de nuevo desde la primera tanda", async () => {
    await show({ kind: "transfer" });
    await act(async () => { await last.loadMore(); });
    await show({ kind: "expense" });
    expect(ids()).toEqual(["e", "d"]);
    expect(operations.mock.calls.at(-1)![0]).toEqual({ kind: "expense", limit: 2, cursor: undefined });
  });
});
