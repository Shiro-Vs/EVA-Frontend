import React from "react";
import { Text, TextInput } from "react-native";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import { api } from "../../api/client";
import { RuleEditScreen, RuleNewScreen } from "../e3/rules";

const mockBack = jest.fn();
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack, canGoBack: () => true, replace: jest.fn() }), useLocalSearchParams: () => ({ id: "r1" }), useFocusEffect: () => {} }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: jest.requireActual("react-native").View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("../../hooks/useAppTheme", () => {
  const { Palettes } = jest.requireActual("../../constants/Colors");
  return { useAppTheme: () => ({ colors: Palettes.slate.light, fonts: { family: {} }, isDark: false }) };
});
jest.mock("../../context/ModulesContext", () => ({ useModules: () => ({ modules: {} }) }));
jest.mock("../../context/DialogContext", () => ({ useDialog: () => ({}) }));
jest.mock("../../api/client", () => ({ errorMessage: (e: Error) => e.message, api: {} }));
jest.mock("../../api/http", () => ({ ...jest.requireActual("../../api/http"), fromCache: jest.fn(async () => null) }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocked = api as unknown as Record<string, jest.Mock>;
type Node = { type: unknown; props: Record<string, any>; findAll(f: (n: Node) => boolean): Node[] };
let tree: { root: Node; unmount(): void };
const texts = () => tree.root.findAll((n) => n.type === Text).map((n) => [n.props.children].flat(9).join(""));
const input = (value: string) => tree.root.findAll((n) => n.type === TextInput && n.props.value === value)[0]!;
const type = (from: string, to: string) => act(async () => { input(from).props.onChangeText(to); });
const button = (title: string) => tree.root.findAll((n) => n.props.title === title && typeof n.props.onPress === "function")[0]!;
const rule = { id: "r1", name: "Netflix", priority: 10, status: "active", accountId: "a1", direction: "expense", amountMin: "20.00", amountMax: null, textContains: "netflix", action: "assign", category: { id: "c1", name: "Ocio" }, version: 3 };

beforeEach(() => {
  mockBack.mockClear();
  mocked.rules = jest.fn(async () => [rule]);
  mocked.accounts = jest.fn(async () => [{ id: "a1", name: "Cuenta vieja", type: "cash", status: "archived", balance: "0.00" }]);
  mocked.categories = jest.fn(async () => [{ id: "c1", name: "Ocio", kind: "expense", children: [] }]);
  mocked.patchRule = jest.fn(async () => rule);
  mocked.createRule = jest.fn(async () => rule);
});
afterEach(async () => { await act(async () => tree.unmount()); });

describe("editar una regla", () => {
  it("abre con sus datos, conserva la cuenta archivada y quita la condición que se borra", async () => {
    await act(async () => { tree = create(<RuleEditScreen />); });
    expect(texts()).toEqual(expect.arrayContaining(["Cuenta vieja", "Ocio"]));
    await type("Netflix", "Streaming");
    await type("20.00", "");
    await act(async () => { await button("Guardar cambios").props.onPress(); });
    expect(mocked.patchRule).toHaveBeenCalledWith("r1", { name: "Streaming", priority: 10, action: "assign", categoryId: "c1", direction: "expense", accountId: "a1", textContains: "netflix", amountMin: null, amountMax: null }, 3);
    expect(mockBack).toHaveBeenCalled();
  });

  it("no deja guardar un importe mal escrito ni un mínimo mayor que el máximo", async () => {
    await act(async () => { tree = create(<RuleEditScreen />); });
    await type("20.00", "abc");
    expect(button("Guardar cambios").props.disabled).toBe(true);
    await type("abc", "20.00");
    await act(async () => { tree.root.findAll((n) => n.type === TextInput && n.props.value === "")[0]!.props.onChangeText("5"); });
    expect(button("Guardar cambios").props.disabled).toBe(true);
    expect(texts()).toContain("El importe mínimo no puede superar al máximo.");
  });

  it("una regla que ya no existe se avisa, no se abre vacía", async () => {
    mocked.rules = jest.fn(async () => []);
    await act(async () => { tree = create(<RuleEditScreen />); });
    expect(texts()).toContain("No se encontró la regla.");
  });

  it("la de alta sigue pidiendo nombre, categoría y una condición", async () => {
    await act(async () => { tree = create(<RuleNewScreen />); });
    expect(button("Crear regla").props.disabled).toBe(true);
    expect(texts()).toContain("Agrega al menos una condición.");
  });
});
