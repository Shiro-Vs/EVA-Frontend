import React from "react";
import { Text, TextInput } from "react-native";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import { api } from "../../api/client";
import { fromCache } from "../../api/http";
import MoneyDecisionDialog from "../../components/common/MoneyDecisionDialog";
import type { MoneyAnswer, MoneyQuestion } from "../../api/moneyDecision";
import { AccountPicker, CategoryPicker } from "../../components/v1/forms";
import { shiftIsoDays, todayLocalIso } from "../../utils/dates";
import { saveAndShare } from "../../utils/files";
import { OperationNewScreen } from "../e2/money";
import { ReceivableDetailScreen } from "../e3/receivables";
import { OriginalFile, originalName } from "../e4/OriginalFile";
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
jest.mock("../../context/DialogContext", () => ({ useDialog: () => ({}) }));
jest.mock("../../notifications/scheduler", () => ({ syncReminders: jest.fn(async () => {}) }));
jest.mock("../../utils/files", () => ({ ...jest.requireActual("../../utils/files"), saveAndShare: jest.fn(async () => {}) }));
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

describe("Aviso de saldo negativo y dinero de metas", () => {
  const negative = { accountId: "a1", accountName: "Efectivo", balance: "10.00", balanceAfter: "-40.00" };
  const goal = (n: string, reserved: string) => ({ goalId: n, name: n, reserved });
  let answer: MoneyAnswer | null | undefined;
  const open = async (question: MoneyQuestion) => { answer = undefined; await act(async () => { tree = create(<MoneyDecisionDialog question={question} onAnswer={(a) => { answer = a; }} />); }); };
  const confirmDisabled = () => tree.root.findAll((n) => n.props.title === "Registrar igual")[0]!.props.disabled;

  it("saldo negativo: dice cuánto hay y en cuánto queda; aceptar o cancelar", async () => {
    await open({ negative, reserve: null });
    expect(texts().join("|")).toContain("«Efectivo» tiene S/\u00A010.00 y quedaría en -S/\u00A040.00.");
    await tap("Registrar igual");
    expect(answer).toEqual({ acceptNegativeBalance: true });
    await tap("Cancelar");
    expect(answer).toBeNull();
  });

  it("una meta: no deja confirmar hasta elegir, y descuenta justo lo usado", async () => {
    await open({ negative: null, reserve: { eaten: "20.00", goals: [goal("Viaje", "30.00")] } });
    expect(confirmDisabled()).toBe(true);
    await tap("Descontarlo de la meta");
    await tap("Registrar igual");
    expect(answer).toEqual({ goalDeductions: [{ goalId: "Viaje", amount: "20.00" }] });
  });

  it("no tocar lo apartado, con la cuenta además en negativo", async () => {
    await open({ negative, reserve: { eaten: "20.00", goals: [goal("Viaje", "30.00")] } });
    await tap("No tocar lo apartado");
    await tap("Registrar igual");
    expect(answer).toEqual({ acceptNegativeBalance: true, acceptReserveShortfall: true });
  });

  it("varias metas: propone un reparto editable y exige cubrir lo usado", async () => {
    await open({ negative: null, reserve: { eaten: "50.00", goals: [goal("Viaje", "30.00"), goal("Laptop", "40.00")] } });
    await tap("Descontarlo de las metas");
    const fields = () => tree.root.findAll((n) => n.type === TextInput);
    expect(fields().map((f) => f.props.value)).toEqual(["30.00", "20.00"]);
    await act(async () => { fields()[0]!.props.onChangeText("5"); });
    expect(confirmDisabled()).toBe(true);
    await act(async () => { fields()[1]!.props.onChangeText("41"); });
    expect(texts()).toContain("Una meta no tiene tanto apartado en esta cuenta.");
    await act(async () => { fields()[0]!.props.onChangeText("10"); fields()[1]!.props.onChangeText("40"); });
    await tap("Registrar igual");
    expect(answer).toEqual({ goalDeductions: [{ goalId: "Viaje", amount: "10.00" }, { goalId: "Laptop", amount: "40.00" }] });
  });
});

describe("Selector de categoría según gasto o ingreso", () => {
  const mount = async (initial: string | null, kind: "income" | "expense") => {
    mocked.categories = jest.fn(async () => [{ id: "sueldo", name: "Sueldo", kind: "income", children: [] }, { id: "comida", name: "Comida", kind: "expense", children: [] }, { id: "otros", name: "Otros", kind: "both", children: [] }]);
    const seen: { value: string | null; set?: (k: "income" | "expense") => void } = { value: initial };
    const Host = () => {
      const [v, setV] = React.useState(initial);
      const [k, setK] = React.useState(kind);
      seen.value = v; seen.set = setK;
      return <CategoryPicker value={v} onChange={setV} kind={k} />;
    };
    await act(async () => { tree = create(<Host />); });
    return seen;
  };

  it("al cambiar de gasto a ingreso suelta la que ya no sirve y conserva la que sirve para ambos", async () => {
    const a = await mount("comida", "expense");
    await act(async () => { a.set!("income"); });
    expect(a.value).toBeNull();
    await act(async () => tree.unmount());
    const b = await mount("otros", "expense");
    await act(async () => { b.set!("income"); });
    expect(b.value).toBe("otros");
  });

  it("una categoría guardada que no corresponde no se borra sola: se avisa", async () => {
    const a = await mount("sueldo", "expense");
    expect(a.value).toBe("sueldo");
    expect(texts().join("|")).toContain("«Sueldo» es solo de ingresos: elige otra.");
  });
});

describe("Fecha de cobro de una cuenta por cobrar", () => {
  const base = { id: "r1", concept: "Logo", counterpartyName: "Ana", status: "open", amount: "120.00", paid: "0.00", pending: "120.00", earnedOn: "2026-05-10", dueDate: null as string | null, remindDaysBefore: null as number | null, payments: [] };
  const mount = async (over: Partial<typeof base> = {}) => {
    mocked.accounts = jest.fn(async () => []);
    mocked.receivable = jest.fn(async () => ({ ...base, ...over }));
    mocked.updateReceivable = jest.fn(async () => ({}));
    await act(async () => { tree = create(<ReceivableDetailScreen />); });
  };
  const setDate = async (v: string) => { await act(async () => { tree.root.findAll((n) => n.props.label === "Fecha de cobro" && typeof n.props.onChange === "function")[0]!.props.onChange(v); }); };

  it("se puede poner después de creada, con aviso un día antes", async () => {
    await mount();
    expect(texts()).toContain("Sin fecha");
    await tap("Poner fecha de cobro");
    await setDate("2026-06-01");
    await tap("Guardar");
    expect(mocked.updateReceivable!.mock.calls[0]).toEqual([undefined, { dueDate: "2026-06-01", remindDaysBefore: 1 }]);
  });

  it("no deja una fecha anterior a la registrada", async () => {
    await mount();
    await tap("Poner fecha de cobro");
    await setDate("2026-05-09");
    expect(texts()).toContain("No puede ser anterior a la fecha registrada.");
    expect(tree.root.findAll((n) => n.props.title === "Guardar")[0]!.props.disabled).toBe(true);
  });

  it("quitar la fecha quita también el aviso, y un fallo al guardar se ve", async () => {
    await mount({ dueDate: "2026-06-01", remindDaysBefore: 3 });
    mocked.updateReceivable = jest.fn(async () => { throw new Error("Sin conexión"); });
    await tap("Cambiar fecha o aviso");
    await setDate("");
    await tap("Guardar");
    expect(mocked.updateReceivable!.mock.calls[0][1]).toEqual({ dueDate: null, remindDaysBefore: null });
    expect(texts()).toContain("Sin conexión");
  });
});

describe("Ver el comprobante original", () => {
  const bytes = new Uint8Array([1, 2, 3]);
  beforeEach(() => { (saveAndShare as jest.Mock).mockClear(); mocked.documentFile = jest.fn(async () => ({ bytes, filename: null })); });

  it("la foto se abre dentro de la app", async () => {
    await act(async () => { tree = create(<OriginalFile doc={{ id: "d1", filename: "yape.jpg", mime: "image/jpeg" }} />); });
    await tap("Ver la foto original");
    expect(tree.root.findAll((n) => n.props.source?.uri === "data:image/jpeg;base64,AQID").length).toBeGreaterThan(0);
    expect(saveAndShare).not.toHaveBeenCalled();
  });

  it("el PDF se entrega con un nombre válido", async () => {
    await act(async () => { tree = create(<OriginalFile doc={{ id: "d1", filename: null, mime: "application/pdf" }} />); });
    await tap("Abrir el archivo original");
    expect(saveAndShare).toHaveBeenCalledWith(bytes, "comprobante.pdf", "application/pdf");
    expect(originalName({ filename: "a/b:c.pdf", mime: "application/pdf" })).toBe("a_b_c.pdf");
  });
});
