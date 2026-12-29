import React from "react";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import { fromCache } from "../../api/http";
import { updating } from "../../api/updating";
import { useAsync } from "../useAsync";

jest.mock("../../api/client", () => ({ errorMessage: (e: Error) => e.message }));
jest.mock("../../api/http", () => ({ newKey: () => "k", fromCache: jest.fn(async () => null) }));
const fromCacheMock = fromCache as unknown as jest.Mock;
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const deferred = <T,>() => {
  let resolve!: (v: T) => void, reject!: (e: Error) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
type Result = ReturnType<typeof useAsync<string>>;
let last: Result;
function Probe({ fn, dep, cached }: { fn: () => Promise<string>; dep: string; cached?: boolean }) {
  last = useAsync(fn, [dep], { cached });
  return null;
}
const el = (fn: () => Promise<string>, dep: string, cached?: boolean) => React.createElement(Probe, { fn, dep, cached });
let tree: { update(e: React.ReactElement): void; unmount(): void };
const mount = (e: React.ReactElement) => act(async () => { tree = create(e); });

beforeEach(() => { fromCacheMock.mockReset(); fromCacheMock.mockResolvedValue(null); });
afterEach(async () => { await act(async () => tree.unmount()); expect(updating.get()).toBe(false); });

describe("useAsync: solo vale la última carga", () => {
  it("una respuesta atrasada del mes anterior no reemplaza a la del mes elegido", async () => {
    const oct = deferred<string>(), nov = deferred<string>();
    await mount(el(() => oct.promise, "oct"));
    await act(async () => tree.update(el(() => nov.promise, "nov")));
    await act(async () => nov.resolve("noviembre"));
    await act(async () => oct.resolve("octubre"));
    expect(last.data).toBe("noviembre");
    expect(last.loading).toBe(false);
  });

  it("el error atrasado de una carga anterior tampoco se muestra", async () => {
    const oct = deferred<string>();
    await mount(el(() => oct.promise, "oct"));
    await act(async () => tree.update(el(async () => "noviembre", "nov")));
    await act(async () => oct.reject(new Error("falló octubre")));
    expect(last).toMatchObject({ data: "noviembre", error: null });
  });

  it("dos recargas seguidas: gana la segunda aunque la primera llegue después", async () => {
    const a = deferred<string>(), b = deferred<string>();
    const fn = jest.fn().mockResolvedValueOnce("inicial").mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    await mount(el(fn, "x"));
    await act(async () => { void last.reload(); void last.reload(); });
    await act(async () => b.resolve("segunda"));
    await act(async () => a.resolve("primera"));
    expect(last.data).toBe("segunda");
  });
});

describe("useAsync con lo guardado", () => {
  it("muestra lo guardado al instante, avisa que se actualiza y luego lo reemplaza", async () => {
    const net = deferred<string>();
    fromCacheMock.mockResolvedValue({ data: "guardado" });
    await mount(el(() => net.promise, "x", true));
    expect(last).toMatchObject({ data: "guardado", loading: false });
    expect(updating.get()).toBe(true);
    await act(async () => net.resolve("nuevo"));
    expect(last.data).toBe("nuevo");
    expect(updating.get()).toBe(false);
  });

  it("si lo nuevo llega antes, lo guardado no lo pisa", async () => {
    const saved = deferred<{ data: string }>();
    fromCacheMock.mockReturnValue(saved.promise);
    await mount(el(async () => "nuevo", "x", true));
    await act(async () => saved.resolve({ data: "guardado" }));
    expect(last.data).toBe("nuevo");
  });

  it("si la actualización falla, conserva lo guardado y expone el error", async () => {
    const net = deferred<string>();
    fromCacheMock.mockResolvedValue({ data: "guardado" });
    await mount(el(() => net.promise, "x", true));
    await act(async () => net.reject(new Error("500")));
    expect(last).toMatchObject({ data: "guardado", error: "500", loading: false });
  });

  it("al salir de la pantalla a mitad de carga, el aviso se apaga", async () => {
    fromCacheMock.mockResolvedValue({ data: "guardado" });
    await mount(el(() => new Promise(() => {}), "x", true));
    expect(updating.get()).toBe(true);
    await act(async () => tree.update(React.createElement(React.Fragment)));
    expect(updating.get()).toBe(false);
  });

  it("sin pedirlo, no se usa lo guardado", async () => {
    await mount(el(async () => "nuevo", "x"));
    expect(fromCacheMock).not.toHaveBeenCalled();
  });
});
