import { ApiError } from "../http";
import { sendWithMoneyDecision, setMoneyAsker, type MoneyQuestion } from "../moneyDecision";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));

const negative = { accountId: "a1", accountName: "Efectivo", balance: "10.00", balanceAfter: "-40.00" };
const goals = [{ goalId: "g1", name: "Viaje", reserved: "30.00" }];
const negativeError = () => new ApiError(422, "NEGATIVE_BALANCE", "x", negative);
const reserveError = (n: unknown = null) => new ApiError(422, "GOAL_RESERVE_CONFLICT", "x", { accountId: "a1", eaten: "20.00", goals, negativeBalance: n });
const body = { amount: "50.00" };
afterEach(() => setMoneyAsker(undefined));

/** Responde con cada paso en orden: un error se lanza, lo demás se devuelve. */
const server = (...steps: unknown[]) => jest.fn(async (_b: object) => { const s = steps.shift(); if (s instanceof Error) throw s; return s; });

describe("salidas de dinero que hay que confirmar", () => {
  it("si el servidor no avisa de nada, no se pregunta", async () => {
    const ask = jest.fn(); setMoneyAsker(ask);
    const send = server("ok");
    expect(await sendWithMoneyDecision(body, "k-1", send)).toBe("ok");
    expect(ask).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(body);
  });

  it("saldo negativo: pregunta con los datos de la cuenta y reenvía lo mismo aceptado", async () => {
    const ask = jest.fn(async (_q: MoneyQuestion) => ({ acceptNegativeBalance: true as const })); setMoneyAsker(ask);
    const send = server(negativeError(), "ok");
    expect(await sendWithMoneyDecision(body, "k-2", send)).toBe("ok");
    expect(ask).toHaveBeenCalledWith({ negative, reserve: null });
    expect(send.mock.calls[1]![0]).toEqual({ ...body, acceptNegativeBalance: true });
  });

  it("metas y saldo negativo a la vez: una sola pregunta", async () => {
    const answer = { acceptNegativeBalance: true as const, goalDeductions: [{ goalId: "g1", amount: "20.00" }] };
    const ask = jest.fn(async (_q: MoneyQuestion) => answer); setMoneyAsker(ask);
    const send = server(reserveError(negative), "ok");
    await sendWithMoneyDecision(body, "k-3", send);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0]).toEqual({ negative, reserve: { eaten: "20.00", goals } });
    expect(send.mock.calls[1]![0]).toEqual({ ...body, ...answer });
  });

  it("si se cancela, no se reenvía nada", async () => {
    setMoneyAsker(async () => null);
    const send = server(negativeError());
    await expect(sendWithMoneyDecision(body, "k-4", send)).rejects.toMatchObject({ code: "MONEY_DECISION_CANCELLED" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("si se pierde la conexión tras aceptar, reintentar manda exactamente lo mismo sin volver a preguntar", async () => {
    const ask = jest.fn(async () => ({ acceptNegativeBalance: true as const })); setMoneyAsker(ask);
    const send = server(negativeError(), new ApiError(0, "NETWORK_ERROR", "x"), "ok");
    await expect(sendWithMoneyDecision(body, "k-5", send)).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(await sendWithMoneyDecision(body, "k-5", send)).toBe("ok");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[2]![0]).toEqual(send.mock.calls[1]![0]);
  });

  it("lo aceptado no vale para otro importe ni después de un rechazo", async () => {
    const ask = jest.fn(async () => ({ acceptNegativeBalance: true as const })); setMoneyAsker(ask);
    const send = server(negativeError(), new ApiError(422, "ACCOUNT_ARCHIVED", "x"), "ok", "ok");
    await expect(sendWithMoneyDecision(body, "k-6", send)).rejects.toMatchObject({ code: "ACCOUNT_ARCHIVED" });
    await sendWithMoneyDecision(body, "k-6", send);
    await sendWithMoneyDecision({ amount: "90.00" }, "k-6", send);
    expect(send.mock.calls[2]![0]).toEqual(body);
    expect(send.mock.calls[3]![0]).toEqual({ amount: "90.00" });
  });
});
