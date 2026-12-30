import { api } from "../../api/client";
import { checkModuleBlockers } from "../moduleBlockers";

jest.mock("../../api/client", () => ({ api: {} }));
const mocked = api as unknown as Record<string, jest.Mock>;
const ALL = { services: true, people: true, loans: true, plan: true };

beforeEach(() => {
  mocked.loans = jest.fn(async () => []);
  mocked.bankLoans = jest.fn(async () => []);
  mocked.receivables = jest.fn(async () => []);
});

describe("Apagar el módulo Préstamos", () => {
  it("con una cuenta por cobrar abierta no se puede, y dice a dónde ir", async () => {
    mocked.receivables = jest.fn(async () => [{ id: "r1", status: "open" }]);
    const out = await checkModuleBlockers(ALL, { ...ALL, loans: false });
    expect(out).toEqual([expect.objectContaining({ module: "Préstamos", reason: expect.stringContaining("1 cuenta por cobrar abierta"), route: "/people?tab=receivables" })]);
  });

  it("sin nada abierto se puede", async () => {
    expect(await checkModuleBlockers(ALL, { ...ALL, loans: false })).toEqual([]);
  });

  it("si no se pudo comprobar (sin red), falla en vez de darlo por bueno", async () => {
    mocked.receivables = jest.fn(async () => { throw new Error("sin red"); });
    await expect(checkModuleBlockers(ALL, { ...ALL, loans: false })).rejects.toThrow("sin red");
  });

  it("encender módulos no consulta nada", async () => {
    expect(await checkModuleBlockers({ ...ALL, loans: false }, ALL)).toEqual([]);
    expect(mocked.receivables).not.toHaveBeenCalled();
  });
});
