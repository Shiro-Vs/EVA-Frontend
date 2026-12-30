import { ApiError } from "./http";

// Antes de sacar dinero, el servidor avisa si la cuenta quedaría en negativo o si se usaría dinero apartado para metas (D-94, RN-GO04).
// Aquí vive ese diálogo para TODAS las salidas de dinero: se pregunta una vez y se reenvía lo mismo con la respuesta.

export interface NegativeBalance { accountId: string; accountName: string; balance: string; balanceAfter: string }
export interface ReserveUse { eaten: string; goals: Array<{ goalId: string; name: string; reserved: string }> }
export interface MoneyQuestion { negative: NegativeBalance | null; reserve: ReserveUse | null }
export interface MoneyAnswer { acceptNegativeBalance?: true; acceptReserveShortfall?: true; goalDeductions?: Array<{ goalId: string; amount: string }> }

type Asker = (q: MoneyQuestion) => Promise<MoneyAnswer | null>;
let asker: Asker | undefined;
/** La app registra cómo preguntar; devuelve `null` si la persona cancela. */
export const setMoneyAsker = (fn: Asker | undefined) => { asker = fn; };

function questionOf(e: unknown): MoneyQuestion | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === "NEGATIVE_BALANCE") return { negative: e.details as NegativeBalance, reserve: null };
  if (e.code === "GOAL_RESERVE_CONFLICT") {
    const d = e.details as ReserveUse & { negativeBalance?: NegativeBalance | null };
    return { negative: d.negativeBalance ?? null, reserve: { eaten: d.eaten, goals: d.goals } };
  }
  return null;
}

/**
 * Lo ya respondido, por si se pierde la conexión: reintentar el mismo envío (misma clave y datos) repite también la respuesta,
 * así el servidor lo reconoce y no lo registra dos veces.
 */
const answered = new Map<string, MoneyAnswer>();

/** Envía una salida de dinero; si el servidor pide confirmar algo, pregunta y reenvía. La clave sirve igual: un envío rechazado no la gasta. */
export async function sendWithMoneyDecision<T>(body: object, key: string, send: (body: object) => Promise<T>): Promise<T> {
  const id = `${key} ${JSON.stringify(body)}`;
  for (;;) {
    const answer = answered.get(id);
    try {
      const r = await send({ ...body, ...answer });
      answered.delete(id);
      return r;
    } catch (e) {
      const q = questionOf(e);
      if (!q || !asker) {
        // Rechazado con certeza: lo respondido ya no vale. Sin respuesta del servidor (0 o 5xx) pudo guardarse: se conserva.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401) answered.delete(id);
        throw e;
      }
      const a = await asker(q);
      if (!a) {
        answered.delete(id);
        throw new ApiError(422, "MONEY_DECISION_CANCELLED", "No se registró nada.");
      }
      // Una pregunta nueva sobre metas reemplaza la decisión anterior sobre metas.
      answered.set(id, { ...(q.reserve ? { ...(answer?.acceptNegativeBalance ? { acceptNegativeBalance: true as const } : {}) } : answer), ...a });
    }
  }
}
