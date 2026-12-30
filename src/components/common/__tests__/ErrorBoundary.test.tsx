import React from "react";
import { Text } from "react-native";
// @ts-expect-error el paquete no trae tipos
import { act, create } from "react-test-renderer";
import { api } from "../../../api/client";
import { errorReportText } from "../../../utils/errorReport";
import { guardScreen, guardTab, RootErrorBoundary } from "../ErrorBoundary";

const mockBack = jest.fn();
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockBack, canGoBack: () => true }), usePathname: () => "/rules/1" }));
jest.mock("expo-splash-screen", () => ({ hideAsync: jest.fn(async () => {}) }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaInsetsContext: jest.requireActual("react").createContext(null) }));
jest.mock("expo-updates", () => ({ updateId: "act-1" }));
jest.mock("../../../hooks/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("../../../api/client", () => ({ errorMessage: (e: Error) => e.message, api: {} }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sendSuggestion = jest.fn();
(api as unknown as Record<string, unknown>).sendSuggestion = sendSuggestion;
type Node = { type: unknown; props: Record<string, any>; findAll(f: (n: Node) => boolean): Node[] };
let tree: { root: Node; unmount(): void };
const texts = () => tree.root.findAll((n) => n.type === Text).map((n) => String(n.props.children));
const tap = (label: string) => act(async () => {
  tree.root.findAll((n) => typeof n.props?.onPress === "function" && n.findAll((x) => x.type === Text && x.props?.children === label).length > 0).at(-1)!.props.onPress();
});
let broken: boolean;
const Fragile = () => { if (broken) throw new Error("dato inesperado"); return <Text>contenido</Text>; };
const mount = (e: React.ReactElement) => act(async () => { tree = create(e); });

beforeEach(() => { broken = true; mockBack.mockClear(); sendSuggestion.mockReset(); sendSuggestion.mockResolvedValue({}); jest.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(async () => { await act(async () => tree.unmount()); jest.restoreAllMocks(); });

describe("pantalla de error", () => {
  it("solo cae la pantalla que falla y Reintentar la recupera", async () => {
    await mount(<>{guardScreen({ children: <Fragile /> })}{guardScreen({ children: <Text>otra pantalla</Text> })}</>);
    expect(texts()).toEqual(expect.arrayContaining(["Algo salió mal", "otra pantalla"]));
    broken = false;
    await tap("Reintentar");
    expect(texts()).toEqual(["contenido", "otra pantalla"]);
  });

  it("deja volver atrás en una pantalla, pero no en una pestaña (ahí está la barra)", async () => {
    await mount(guardScreen({ children: <Fragile /> }));
    await tap("Volver");
    expect(mockBack).toHaveBeenCalled();
    await act(async () => tree.unmount());
    await mount(guardTab({ children: <Fragile /> }));
    expect(texts()).not.toContain("Volver");
  });

  it("no envía nada por su cuenta; al pedirlo manda pantalla y error, y si falla lo dice", async () => {
    await mount(guardScreen({ children: <Fragile /> }));
    expect(sendSuggestion).not.toHaveBeenCalled();
    sendSuggestion.mockRejectedValueOnce(new Error("Sin conexión"));
    await tap("Enviar");
    expect(texts()).toContain("Sin conexión");
    await tap("Enviar");
    expect(texts()).toContain("Reporte enviado");
    const sent = sendSuggestion.mock.calls[1][0];
    expect(sent.kind).toBe("problem");
    expect(sent.message).toContain("/rules/1");
    expect(sent.message).toContain("dato inesperado");
    expect(sent.message).toContain("act-1");
  });

  it("el último recurso se muestra sin ningún contexto de la app", async () => {
    const retry = jest.fn(async () => {});
    await mount(<RootErrorBoundary error={new Error("sesión rota")} retry={retry} />);
    expect(texts()).toContain("Algo salió mal");
    await tap("Reintentar");
    expect(retry).toHaveBeenCalled();
  });

  it("el reporte nunca pasa del máximo que acepta el servidor", () => {
    const e = new Error("x".repeat(5000)); e.stack = Array(50).fill("at algo".repeat(40)).join("\n");
    expect(errorReportText(e, "/", null).length).toBeLessThanOrEqual(2000);
    expect(errorReportText("texto suelto", "/", null)).toContain("texto suelto");
  });
});
