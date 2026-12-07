/** Credenciales del panel (tabla de una sola fila `admin_cuenta`, migración 0004). */
import type { D1Like } from "./d1";
import { una } from "./d1";

export interface CuentaAdmin {
  usuario: string;
  /** `pbkdf2$<iteraciones>$<sal>$<hash>`; nunca la contraseña. */
  claveHash: string;
  /** Sube con cada cambio; las sesiones de otra versión se rechazan. */
  version: number;
  actualizado: string;
}

interface Fila {
  usuario: string;
  clave_hash: string;
  version: number;
  actualizado: string;
}

const deFila = (f: Fila): CuentaAdmin => ({ usuario: f.usuario, claveHash: f.clave_hash, version: f.version, actualizado: f.actualizado });

export async function leerCuenta(db: D1Like): Promise<CuentaAdmin | null> {
  const f = await una<Fila>(db, "SELECT usuario, clave_hash, version, actualizado FROM admin_cuenta WHERE id = 1");
  return f ? deFila(f) : null;
}

/** Crea la cuenta (version 1) o la reemplaza (version + 1). Un solo statement: atómico. */
export async function guardarCuenta(db: D1Like, datos: { usuario: string; claveHash: string }, ahora: number = Date.now()): Promise<CuentaAdmin> {
  await db
    .prepare(
      `INSERT INTO admin_cuenta (id, usuario, clave_hash, version, actualizado) VALUES (1, ?, ?, 1, ?)
       ON CONFLICT (id) DO UPDATE SET usuario = excluded.usuario, clave_hash = excluded.clave_hash,
         version = admin_cuenta.version + 1, actualizado = excluded.actualizado`,
    )
    .bind(datos.usuario, datos.claveHash, new Date(ahora).toISOString())
    .run();
  return (await leerCuenta(db))!;
}

/**
 * Cambia usuario y/o clave solo si la fila todavía está en `versionEsperada` (control de concurrencia).
 * Devuelve la cuenta nueva, o null si no hay fila o la versión ya cambió (no se toca nada).
 */
export async function actualizarCuenta(
  db: D1Like,
  versionEsperada: number,
  cambios: { usuario?: string; claveHash?: string },
  ahora: number = Date.now(),
): Promise<CuentaAdmin | null> {
  const r = await db
    .prepare(
      `UPDATE admin_cuenta SET usuario = COALESCE(?, usuario), clave_hash = COALESCE(?, clave_hash),
         version = version + 1, actualizado = ? WHERE id = 1 AND version = ?`,
    )
    .bind(cambios.usuario ?? null, cambios.claveHash ?? null, new Date(ahora).toISOString(), versionEsperada)
    .run();
  if (!r.meta?.changes) return null;
  return leerCuenta(db);
}
