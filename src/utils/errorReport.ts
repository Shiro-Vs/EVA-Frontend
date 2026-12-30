import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { api } from "../api/client";

const MAX = 2000; // tope del servidor

/** Mensaje técnico para el desarrollador: qué pantalla, qué error y dónde. No incluye datos de la pantalla. */
export function errorReportText(error: unknown, where: string, updateId: string | null): string {
  const e = error instanceof Error ? error : new Error(String(error));
  const stack = (e.stack ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 14).join("\n");
  return [`[Error automático] Pantalla: ${where}`, `${e.name}: ${e.message}`.slice(0, 500), `Actualización: ${updateId ?? "la del APK"}`, "", stack].join("\n").slice(0, MAX);
}

/** Lo envía por el mismo canal que las sugerencias: llega por correo al desarrollador con la cuenta de quien reporta. */
export function sendErrorReport(error: unknown, where: string) {
  return api.sendSuggestion({ kind: "problem", message: errorReportText(error, where, Updates.updateId ?? null), appVersion: Constants.expoConfig?.version, platform: `${Platform.OS} ${Platform.Version}` });
}
