import React from "react";
import * as Haptics from "expo-haptics";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import FillBar from "../../components/common/FillBar";
import { notifySaved, operationIdOf, takeFresh } from "../saved";

jest.mock("expo-haptics", () => ({ notificationAsync: jest.fn(async () => {}), NotificationFeedbackType: { Success: "success" } }));
jest.mock("../../hooks/useAppTheme", () => ({ useAppTheme: () => ({ colors: { border: "#000" } }) }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const haptic = Haptics.notificationAsync as jest.Mock;

describe("movimiento recién registrado", () => {
  afterEach(() => jest.restoreAllMocks());
  it("se resalta una sola vez y solo el que corresponde", () => {
    notifySaved("Gasto registrado", "op1");
    expect(takeFresh("op2")).toBe(false);
    expect(takeFresh("op1")).toBe(true);
    expect(takeFresh("op1")).toBe(false);
  });
  it("no se resalta si ya pasó un minuto", () => {
    notifySaved("Gasto registrado", "op1");
    const later = Date.now() + 61_000;
    jest.spyOn(Date, "now").mockReturnValue(later);
    expect(takeFresh("op1")).toBe(false);
  });
  it("encuentra el movimiento en las respuestas de pagos y cobros", () => {
    expect(operationIdOf({ receipt: { operationId: "a" } })).toBe("a");
    expect(operationIdOf({ operationId: "b" })).toBe("b");
    expect(operationIdOf({ paymentId: "c" })).toBeNull();
    expect(operationIdOf(undefined)).toBeNull();
  });
});

describe("meta cumplida", () => {
  const run = () => act(async () => { jest.advanceTimersByTime(2000); });
  beforeEach(() => { jest.useFakeTimers(); haptic.mockClear(); });
  afterEach(() => jest.useRealTimers());
  const bar = (id: string, pct: number, achieved: boolean) => <FillBar id={id} pct={pct} achieved={achieved} color="#fff" />;

  it("celebra una vez al pasar de pendiente a cumplida, también si otra pantalla muestra la misma meta", async () => {
    let a: any, b: any;
    await act(async () => { a = create(bar("g1", 80, false)); });
    await run();
    expect(haptic).not.toHaveBeenCalled();
    await act(async () => { b = create(bar("g1", 100, true)); });
    await run();
    expect(haptic).toHaveBeenCalledTimes(1);
    await act(async () => { a.update(bar("g1", 100, true)); });
    await run();
    expect(haptic).toHaveBeenCalledTimes(1);
    await act(async () => { a.unmount(); b.unmount(); });
  });
  it("no celebra una meta que ya estaba cumplida al abrir la app", async () => {
    let t: any;
    await act(async () => { t = create(bar("g2", 100, true)); });
    await run();
    expect(haptic).not.toHaveBeenCalled();
    await act(async () => { t.unmount(); });
  });
});
