import { api } from "../api/client";
import type { Profile } from "../api/types";

/** Zona horaria del teléfono (p. ej. «America/Lima»), o `null` si el sistema no la informa. */
export function deviceTimeZone(): string | null {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; }
}

/**
 * El servidor decide qué día es «hoy» con la zona del perfil: si el teléfono está en otra, se la avisa sin preguntar.
 * Recibe un perfil recién leído (usa su versión). Si no se puede, sigue con el que había y se intentará la próxima vez.
 */
export async function syncTimeZone(p: Profile): Promise<Profile> {
  const zone = deviceTimeZone();
  if (!zone || zone === p.timezone) return p;
  try { return await api.patchMe({ timezone: zone }, p.version); } catch { return p; }
}
