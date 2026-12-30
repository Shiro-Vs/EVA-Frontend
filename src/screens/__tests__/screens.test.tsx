import React from "react";
import { Text, TextInput } from "react-native";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import { api } from "../../api/client";
import { fromCache } from "../../api/http";
import { AccountPicker } from "../../components/v1/forms";
import { shiftIsoDays, todayLocalIso } from "../../utils/dates";
import { OperationNewScreen } from "../e2/money";
import { MonthlyReportScreen } from "../e5/reports";

jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("../../hooks/useAppTheme", () => {
  const deep: unknown = new Proxy({}, { get: (_t, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#123456" : k === "family" ? {} : typeof k === "string" && ["alert", "sections", "warning", "danger", "info", "success", "fonts", "ok", "err", "warn", "home", "money", "plan", "people"].includes(k) ? deep : "#123456") });
  return { useAppTheme: () => ({ colors: deep, fonts: { family: {} }, isDark: false }) };
});
jest.mock("../../context/ModulesContext", () => ({ useModules: () => ({ modules: { services: true, people: true, loans: true, plan: true } }) }));
jest.mock("../../api/client", () => ({ errorMessage: (e: Error) => e.message, api: {} }));
jest.mock("../../api/http", () => ({ ...jest.requireActual("../../api/http"), fromCache: jest.fn(async () => null) }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocked = api as unknown as Record<string, jest.Mock>;
type Node = { props: Record<string, any>; type: unknown; findAll(f: (n: Node) => boolean): Node[] };
let tree: { root: Node; unmount(): void };
const texts = () => tree.root.findAll((n) => n.type === Text).map((n) => [n.props.children].flat(9).filter((c) => typeof c === "string" || typeof c === "number").join(""));
const tap = async (label: string) => {
  const hit = tree.root.findAll((n) => typeof n.props.onPress === "function" && (n.props.accessibilityLabel === label || n.props.title === label
    || n.findAll((x) => x.type === Text && [x.props.children].flat().join("") === label).length > 0)).at(-1);
  if (!hit) throw new Error(`No está «${label}» en: ${texts().join(" | ")}`);
  await act(async () => { hit.props.onPress(); });
};
afterEach(async () => { await act(async () => tree.unmount()); });

describe("Nuevo movimiento", () => {
  beforeEach(async () => {
    mocked.accounts = jest.fn(async () => [{ id: "a1", name: "Efectivo", type: "cash", status: "active", isDefault: true, balance: "10.00" }]);
    mocked.contacts = jest.fn(async () => [{ id: "c1", name: "Ana", status: "active" }]);
    mocked.categories = jest.fn(async () => []);
    mocked.preferences = jest.fn(async () => ({}));
    mocked.createOperation = jest.fn(async () => ({ id: "op1" }));
    await act(async () => { tree = create(<OperationNewScreen />); });
  });
  const amount = async (v: string) => { await act(async () => { tree.root.findAll((n) => n.type === TextInput)[0]!.props.onChangeText(v); }); };

  it("el importe es el primer campo y basta con él: la cuenta viene propuesta y la fecha es hoy", async () => {
    expect(tree.root.findAll((n) => n.type === TextInput)[0]!.props.accessibilityLabel).toBe("Importe en soles");
    await amount("25,5");
    await tap("Registrar");
    expect(mocked.createOperation).toHaveBeenCalledTimes(1);
    expect(mocked.createOperation!.mock.calls[0][0]).toEqual({ kind: "expense", accountId: "a1", amount: "25.50" });
  });

  it("«Ayer» manda la fecha de ayer y «Hoy» la quita", async () => {
    await amount("10");
    await tap("Ayer");
    await tap("Registrar");
    expect(mocked.createOperation!.mock.calls[0][0].date).toBe(shiftIsoDays(todayLocalIso(), -1));
    await tap("Hoy");
    await tap("Registrar");
    expect(mocked.createOperation!.mock.calls[1][0]).not.toHaveProperty("date");
  });

  it("la persona queda escondida hasta pedirla", async () => {
    expect(texts()).not.toContain("Persona (opcional)");
    await tap("Vincular a una persona");
    expect(texts().join("|")).toContain("Persona (opcional)");
  });
});

describe("Resumen mensual", () => {
  it("nunca muestra el resumen de un mes bajo el título de otro", async () => {
    const pending: Array<{ month: string; resolve: (v: unknown) => void }> = [];
    mocked.accounts = jest.fn(async () => []);
    mocked.monthly = jest.fn(({ month }: { month: string }) => new Promise((resolve) => pending.push({ month, resolve })));
    const empty = (month: string) => ({ period: { month }, counts: { movements: 0 }, savedVersions: [{ id: month, version: month, generatedAt: "2026-01-01T00:00:00Z" }] });
    await act(async () => { tree = create(<MonthlyReportScreen />); });
    // Cada carga consulta también lo guardado, así que se responde por mes y no por orden de llamada.
    const answer = (month: string) => act(async () => { pending.filter((p) => p.month === month).forEach((p) => p.resolve(empty(month))); });
    const months = () => [...new Set(pending.map((p) => p.month))];
    await answer(months()[0]!);
    expect(texts()).toContain("Sin movimientos");
    await tap("Mes anterior");
    expect(texts()).not.toContain("Sin movimientos"); // cargando, no lo del mes que ya no está elegido
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === "Cargando").length).toBeGreaterThan(0);
    await tap("Mes anterior");
    const [, previous, chosen] = months();
    await answer(chosen!);
    await answer(previous!);
    expect(texts().join("|")).toContain(chosen);
    expect(texts().join("|")).not.toContain(previous);
  });
});

describe("Selector de cuenta con la lista guardada", () => {
  const acc = (id: string, isDefault = false) => ({ id, name: id, type: "cash", status: "active", isDefault, balance: "1.00" });
  let arrive: (v: unknown) => void;
  let value: string | null;
  const mount = async (initial: string | null, saved: unknown[]) => {
    value = initial;
    mocked.accounts = jest.fn(() => new Promise((r) => { arrive = r; }));
    (fromCache as unknown as jest.Mock).mockResolvedValueOnce({ data: saved });
    const Host = () => { const [v, set] = React.useState<string | null>(initial); value = v; return <AccountPicker value={v} onChange={set} />; };
    await act(async () => { tree = create(<Host />); });
  };

  it("no cambia una cuenta recién creada que la lista guardada todavía no tiene", async () => {
    await mount("nueva", [acc("vieja", true)]);
    expect(value).toBe("nueva");
    await act(async () => arrive([acc("vieja", true), acc("nueva")]));
    expect(value).toBe("nueva");
  });

  it("si la propuesta salió de la lista guardada, se corrige con la predeterminada actual", async () => {
    await mount(null, [acc("a", true), acc("b")]);
    expect(value).toBe("a");
    await act(async () => arrive([acc("a"), acc("b", true)]));
    expect(value).toBe("b");
  });

  it("lo que eligió la persona no se toca al llegar la lista nueva", async () => {
    await mount("b", [acc("a", true), acc("b")]);
    await act(async () => arrive([acc("a", true), acc("b")]));
    expect(value).toBe("b");
  });
});
