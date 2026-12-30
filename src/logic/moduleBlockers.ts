// Qué impide apagar un módulo: lo que quedaría escondido con dinero pendiente. Si no se puede comprobar, falla (nunca se da por bueno).
import { api } from "../api/client";
import type { ModulesPreferences } from "../api/types";
import { cmpMoney, formatSoles } from "../utils/money";

export interface BlockerItem {
  module: string;
  reason: string;
  actionLabel: string;
  route: string;
}

/** Valida de forma estricta qué módulos tienen datos activos antes de permitir ocultarlos. */
export async function checkModuleBlockers(current: ModulesPreferences, next: ModulesPreferences): Promise<BlockerItem[]> {
  const turningOff = {
    services: current.services && !next.services,
    people: current.people && !next.people,
    loans: current.loans && !next.loans,
    plan: current.plan && !next.plan,
  };
  if (!turningOff.services && !turningOff.people && !turningOff.loans && !turningOff.plan) return [];

  const [subs, summary, loans, receivables, bankLoans, budgets, goals, recurring] = await Promise.all([
    turningOff.services || turningOff.people ? api.subscriptions() : Promise.resolve([]),
    turningOff.people ? api.summary() : Promise.resolve(null),
    turningOff.people || turningOff.loans ? api.loans() : Promise.resolve([]),
    turningOff.loans ? api.receivables({ status: "open" }) : Promise.resolve([]),
    turningOff.loans ? api.bankLoans("active") : Promise.resolve([]),
    turningOff.plan ? api.budgets(undefined, "active") : Promise.resolve([]),
    turningOff.plan ? api.goals("active") : Promise.resolve([]),
    turningOff.plan ? api.recurringTemplates("active") : Promise.resolve([]),
  ]);

  const blockers: BlockerItem[] = [];

  if (turningOff.people) {
    const sharedActive = subs.filter((s) => s.mode === "shared" && s.status !== "archived");
    if (sharedActive.length > 0) {
      blockers.push({
        module: "Personas",
        reason: `Tienes ${sharedActive.length} ${sharedActive.length === 1 ? "servicio compartido activo" : "servicios compartidos activos"}. Pásalos a individual o archívalos primero.`,
        actionLabel: "Ir a Servicios",
        route: "/planning",
      });
    }
    if (summary && cmpMoney(summary.receivable.pending, "0.00") > 0) {
      blockers.push({
        module: "Personas",
        reason: `Todavía tienes ${formatSoles(summary.receivable.pending)} por cobrar a personas.`,
        actionLabel: "Ir a Personas",
        route: "/contacts",
      });
    }
    const openPersonLoans = loans.filter((l) => l.status === "open" && l.contactId);
    if (openPersonLoans.length > 0) {
      blockers.push({
        module: "Personas",
        reason: `Tienes ${openPersonLoans.length} ${openPersonLoans.length === 1 ? "préstamo abierto" : "préstamos abiertos"} con personas.`,
        actionLabel: "Ir a Préstamos",
        route: "/loans",
      });
    }
  }

  if (turningOff.services) {
    const activeSubs = subs.filter((s) => s.status !== "archived");
    if (activeSubs.length > 0) {
      blockers.push({
        module: "Servicios",
        reason: `Tienes ${activeSubs.length} ${activeSubs.length === 1 ? "servicio activo" : "servicios activos"}. Archívalos o elimínalos primero.`,
        actionLabel: "Ir a Servicios",
        route: "/planning",
      });
    }
  }

  if (turningOff.loans) {
    const openLoans = loans.filter((l) => l.status === "open");
    if (openLoans.length > 0) {
      blockers.push({
        module: "Préstamos",
        reason: `Tienes ${openLoans.length} ${openLoans.length === 1 ? "préstamo abierto" : "préstamos abiertos"} entre personas.`,
        actionLabel: "Ir a Préstamos",
        route: "/loans",
      });
    }
    const openReceivables = receivables.filter((r) => r.status === "open");
    if (openReceivables.length > 0) {
      blockers.push({
        module: "Préstamos",
        reason: `Tienes ${openReceivables.length} ${openReceivables.length === 1 ? "cuenta por cobrar abierta" : "cuentas por cobrar abiertas"}. Cóbralas o anúlalas primero.`,
        actionLabel: "Ir a Por cobrar",
        route: "/people?tab=receivables",
      });
    }
    const activeBank = bankLoans.filter((b) => b.status === "active");
    if (activeBank.length > 0) {
      blockers.push({
        module: "Préstamos",
        reason: `Tienes ${activeBank.length} ${activeBank.length === 1 ? "préstamo bancario activo" : "préstamos bancarios activos"}.`,
        actionLabel: "Ir a Bancarios",
        route: "/bank-loans",
      });
    }
  }

  if (turningOff.plan) {
    const parts: string[] = [];
    if (budgets.length > 0) parts.push(`${budgets.length} ${budgets.length === 1 ? "presupuesto" : "presupuestos"}`);
    if (goals.length > 0) parts.push(`${goals.length} ${goals.length === 1 ? "meta" : "metas"}`);
    if (recurring.length > 0) parts.push(`${recurring.length} ${recurring.length === 1 ? "recurrente" : "recurrentes"}`);
    if (parts.length > 0) {
      blockers.push({
        module: "Planificación",
        reason: `Tienes activos: ${parts.join(", ")}. Archívalos o ciérralos antes de desactivar Plan.`,
        actionLabel: "Ir a Plan",
        route: "/plan",
      });
    }
  }

  return blockers;
}
