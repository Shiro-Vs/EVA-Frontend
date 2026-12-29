import AsyncStorage from "@react-native-async-storage/async-storage";
import { _cacheReset, cacheClear, cacheRead, cacheWrite } from "../cache";
import { connectivity } from "../connectivity";
import { fromCache, request, session } from "../http";

jest.mock("@react-native-async-storage/async-storage", () => {
  const mem = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => mem.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => { mem.set(k, v); }),
      removeItem: jest.fn(async (k: string) => { mem.delete(k); }),
      multiRemove: jest.fn(async (ks: string[]) => { ks.forEach((k) => mem.delete(k)); }),
      getAllKeys: jest.fn(async () => [...mem.keys()]),
      clear: jest.fn(async () => { mem.clear(); }),
    },
  };
});
jest.mock("../storage", () => {
  const mem: Record<string, string> = {};
  return {
    KEYS: { token: "eva.token", apiUrl: "eva.api_url" },
    storage: {
      get: jest.fn(async (k: string) => mem[k] ?? null),
      set: jest.fn(async (k: string, v: string) => { mem[k] = v; }),
      remove: jest.fn(async (k: string) => { delete mem[k]; }),
    },
  };
});

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body), headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
});
const fetchMock = jest.fn();
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  session._reset(); _cacheReset(); connectivity._reset();
  await AsyncStorage.clear();
  fetchMock.mockReset();
  (global as unknown as { fetch: unknown }).fetch = fetchMock;
  await session.setBaseUrl("http://api.test/v1");
  await session.setToken("tok-a");
});

describe("Sin conexión solo se consulta (RN-OF01…OF05)", () => {
  it("una lectura correcta se guarda y, sin red, se sirve de la caché con su fecha", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { balance: "173.00" }, { etag: '"4"' }));
    await request("GET", "/accounts/1");
    await flush();
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    const r = await request<{ balance: string }>("GET", "/accounts/1");
    expect(r.data).toEqual({ balance: "173.00" });
    expect(r.version).toBe(4);
    expect(r.cachedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(connectivity.get()).toMatchObject({ offline: true, dataAt: r.cachedAt });
  });

  it("al volver la conexión la siguiente lectura quita el aviso", async () => {
    connectivity.setOffline("2026-10-25T10:00:00.000Z");
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await request("GET", "/me");
    expect(connectivity.get().offline).toBe(false);
  });

  it("la caché distingue la consulta (query) de cada lectura", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { items: ["a"] }));
    await request("GET", "/operations", { query: { accountId: "1" } });
    await flush();
    fetchMock.mockRejectedValueOnce(new TypeError("x"));
    await expect(request("GET", "/operations", { query: { accountId: "2" } })).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });

  it("una lectura que nunca se guardó falla con un mensaje claro", async () => {
    fetchMock.mockRejectedValue(new TypeError("x"));
    await expect(request("GET", "/contacts")).rejects.toMatchObject({ status: 0, code: "NETWORK_ERROR", message: expect.stringContaining("todavía no estaba guardada") });
  });

  it("una escritura sin red NUNCA se finge confirmada ni sale de la caché", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: "x" }));
    await request("GET", "/operations/1");
    await flush();
    fetchMock.mockRejectedValue(new TypeError("x"));
    const err = await request("POST", "/operations", { body: { amount: "1.00" }, idempotencyKey: "k-12345678" }).catch((e) => e);
    expect(err).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
    expect(err.message).toContain("no se duplicará");
    expect(connectivity.get().offline).toBe(false); // un POST fallido no muestra datos viejos como si fueran actuales
    expect(await cacheRead("/operations")).toBeNull();
  });

  it("un error del servidor (4xx/5xx) no se confunde con falta de conexión ni se cachea", async () => {
    fetchMock.mockResolvedValue(reply(500, { error: { code: "INTERNAL_ERROR", message: "x" } }));
    await expect(request("GET", "/me")).rejects.toMatchObject({ status: 500 });
    expect(await cacheRead("/me")).toBeNull();
    expect(connectivity.get().offline).toBe(false);
  });

  it("cerrar sesión o entrar otro usuario borra la caché (RN-OF04)", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { n: 1 }));
    await request("GET", "/me");
    await flush();
    expect(await cacheRead("/me")).not.toBeNull();
    await session.setToken("tok-a"); // mismo usuario: se conserva
    expect(await cacheRead("/me")).not.toBeNull();
    await session.setToken("tok-b"); // otro usuario
    expect(await cacheRead("/me")).toBeNull();
    fetchMock.mockResolvedValueOnce(reply(200, { n: 2 }));
    await request("GET", "/me");
    await flush();
    await session.setToken(null); // cierre de sesión
    expect(await cacheRead("/me")).toBeNull();
  });

  it("no guarda respuestas enormes y acota la cantidad de lecturas guardadas", async () => {
    await cacheWrite("/grande", { at: "2026-10-25T00:00:00.000Z", data: "x".repeat(450_000) });
    expect(await cacheRead("/grande")).toBeNull();
    for (let i = 0; i < 160; i++) await cacheWrite(`/r${i}`, { at: "2026-10-25T00:00:00.000Z", data: i });
    expect(await cacheRead("/r0")).toBeNull(); // las más viejas se descartan
    expect(await cacheRead("/r159")).toEqual({ at: "2026-10-25T00:00:00.000Z", data: 159 });
    await cacheClear();
    expect(await cacheRead("/r159")).toBeNull();
  });

  it("conserva la fecha más antigua de lo que se está mostrando", () => {
    connectivity.setOffline("2026-10-25T12:00:00.000Z");
    connectivity.setOffline("2026-10-25T09:00:00.000Z");
    connectivity.setOffline("2026-10-25T11:00:00.000Z");
    expect(connectivity.get().dataAt).toBe("2026-10-25T09:00:00.000Z");
  });
});

describe("Mostrar lo guardado al instante", () => {
  const ok = (body: unknown) => fetchMock.mockResolvedValueOnce(reply(200, body));

  it("responde con lo guardado sin tocar la red ni marcar «sin conexión»", async () => {
    ok({ items: [1] });
    await request("GET", "/accounts");
    await flush();
    fetchMock.mockClear();
    const hit = await fromCache(async () => (await request<{ items: number[] }>("GET", "/accounts")).data.items);
    expect(hit).toEqual({ data: [1] });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(connectivity.get().offline).toBe(false);
  });

  it("si no estaba guardado devuelve null, aunque la carga tape el error con un valor vacío", async () => {
    expect(await fromCache(() => request("GET", "/nada").catch(() => null))).toBeNull();
    expect(await fromCache(async () => "sin peticiones")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("una petición normal hecha a la vez sí va a la red", async () => {
    ok({ n: 1 });
    await request("GET", "/x");
    await flush();
    ok({ n: 2 });
    const probe = fromCache(() => request("GET", "/x"));
    expect((await request("GET", "/x")).data).toEqual({ n: 2 });
    expect((await probe)!.data).toMatchObject({ data: { n: 1 } });
  });

  it("una respuesta que llega después de cerrar sesión no queda guardada para el siguiente usuario", async () => {
    let answer!: (r: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => { answer = r; }));
    const late = request("GET", "/summary");
    await flush();
    await session.setToken(null);
    await session.setToken("tok-b");
    answer(reply(200, { balance: "de otra persona" }));
    await late;
    await flush();
    expect(await cacheRead("/summary")).toBeNull();
  });

  it("varias lecturas guardadas a la vez se borran todas al cerrar sesión", async () => {
    _cacheReset();
    await Promise.all(["/a", "/b", "/c"].map((k) => cacheWrite(k, { at: "2026-10-25T00:00:00.000Z", data: k })));
    await session.setToken(null);
    for (const k of ["/a", "/b", "/c"]) expect(await cacheRead(k)).toBeNull();
  });
});

describe("Tiempo máximo de espera", () => {
  const hang = () => fetchMock.mockReturnValueOnce(new Promise(() => {}));

  it("una lectura que no responde muestra lo guardado y dice que el servidor tarda", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { n: 1 }));
    await request("GET", "/me");
    await flush();
    hang();
    const r = await request("GET", "/me", { timeoutMs: 20 });
    expect(r.data).toEqual({ n: 1 });
    expect(connectivity.get()).toMatchObject({ offline: true, slow: true });
  });

  it("sin nada guardado, avisa en vez de esperar para siempre y cancela la petición", async () => {
    hang();
    await expect(request("GET", "/me", { timeoutMs: 20 })).rejects.toMatchObject({ code: "TIMEOUT" });
    expect((fetchMock.mock.calls[0] as [string, { signal: AbortSignal }])[1].signal.aborted).toBe(true);
  });

  it("al registrar no afirma que se guardó; solo promete no duplicar si hay clave", async () => {
    hang();
    const keyed = await request("POST", "/operations", { body: {}, idempotencyKey: "k-12345678", timeoutMs: 20 }).catch((e) => e);
    expect(keyed.message).toContain("no se duplicará");
    hang();
    const plain = await request("POST", "/contacts", { body: {}, timeoutMs: 20 }).catch((e) => e);
    expect(plain.message).toContain("Revisa si el cambio se guardó");
  });
});

describe("Tras registrar algo, lo guardado antes no se enseña como actual", () => {
  const read = () => request("GET", "/summary");
  const seed = async () => { fetchMock.mockResolvedValueOnce(reply(200, { n: 1 })); await read(); await flush(); await new Promise((r) => setTimeout(r, 3)); };
  const write = (path = "/operations") => request("POST", path, { body: {}, idempotencyKey: "k-12345678", timeoutMs: 20 });

  it("un movimiento registrado invalida lo anterior, también tras cerrar y abrir la app", async () => {
    await seed();
    expect(await fromCache(read)).not.toBeNull();
    fetchMock.mockResolvedValueOnce(reply(201, {}));
    await write();
    expect(await fromCache(read)).toBeNull();
    _cacheReset(); // como si la app se abriera de nuevo
    expect(await fromCache(read)).toBeNull();
  });

  it("si el envío no respondió, también: pudo haberse guardado", async () => {
    await seed();
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    await write().catch(() => {});
    expect(await fromCache(read)).toBeNull();
  });

  it("una lectura pedida antes del registro y recibida después nace atrasada", async () => {
    let answer!: (r: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => { answer = r; }));
    const early = read();
    await new Promise((r) => setTimeout(r, 3));
    fetchMock.mockResolvedValueOnce(reply(201, {}));
    await write();
    answer(reply(200, { n: "anterior" }));
    await early;
    await flush();
    expect(await fromCache(read)).toBeNull();
  });

  it("sin conexión se sigue pudiendo consultar, y las vistas previas no invalidan nada", async () => {
    await seed();
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await write("/loans/preview");
    expect(await fromCache(read)).not.toBeNull();
    fetchMock.mockResolvedValueOnce(reply(201, {}));
    await write();
    fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
    expect((await read()).data).toEqual({ n: 1 });
  });
});
