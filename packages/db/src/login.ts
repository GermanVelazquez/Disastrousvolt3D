/** Bloqueo del login por IP: 5 fallos → 15 minutos. Todo el tiempo en ms epoch (el llamador pasa `ahora`). */
import type { D1Like } from "./d1";
import { una } from "./d1";

export const MAX_FALLOS_LOGIN = 5;
export const BLOQUEO_LOGIN_MS = 15 * 60 * 1000;
/** Fallos separados por más de esto no se acumulan. */
const VENTANA_MS = BLOQUEO_LOGIN_MS;
/** Filas sin actividad hace más de un día se borran al registrar un fallo. */
const CADUCIDAD_MS = 24 * 60 * 60 * 1000;

/** Instante (ms) hasta el que la IP está bloqueada, o 0 si puede intentar. */
export async function leerBloqueo(db: D1Like, ip: string, ahora: number): Promise<number> {
  const fila = await una<{ bloqueado_hasta: number }>(db, "SELECT bloqueado_hasta FROM login_intentos WHERE ip = ?", ip);
  return fila && fila.bloqueado_hasta > ahora ? fila.bloqueado_hasta : 0;
}

/** Cuenta un fallo (atómico) y, al llegar al máximo, bloquea. */
export async function registrarFallo(db: D1Like, ip: string, ahora: number): Promise<{ fallos: number; bloqueadoHasta: number }> {
  await db.prepare("DELETE FROM login_intentos WHERE ultimo < ?").bind(ahora - CADUCIDAD_MS).run();
  await db
    .prepare(
      `INSERT INTO login_intentos (ip, fallos, ultimo, bloqueado_hasta) VALUES (?, 1, ?, 0)
       ON CONFLICT (ip) DO UPDATE SET
         fallos = CASE WHEN ultimo <= ? THEN 1 ELSE fallos + 1 END,
         bloqueado_hasta = CASE WHEN ultimo <= ? THEN 0 ELSE bloqueado_hasta END,
         ultimo = ?`,
    )
    .bind(ip, ahora, ahora - VENTANA_MS, ahora - VENTANA_MS, ahora)
    .run();
  await db
    .prepare("UPDATE login_intentos SET bloqueado_hasta = ? WHERE ip = ? AND fallos >= ? AND bloqueado_hasta <= ?")
    .bind(ahora + BLOQUEO_LOGIN_MS, ip, MAX_FALLOS_LOGIN, ahora)
    .run();
  const f = await una<{ fallos: number; bloqueado_hasta: number }>(db, "SELECT fallos, bloqueado_hasta FROM login_intentos WHERE ip = ?", ip);
  return { fallos: f?.fallos ?? 1, bloqueadoHasta: f && f.bloqueado_hasta > ahora ? f.bloqueado_hasta : 0 };
}

/** Login correcto: borra el historial de fallos de la IP. */
export async function limpiarFallos(db: D1Like, ip: string): Promise<void> {
  await db.prepare("DELETE FROM login_intentos WHERE ip = ?").bind(ip).run();
}
