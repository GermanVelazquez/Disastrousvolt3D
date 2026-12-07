/** POST /api/admin/login y /api/admin/logout. El bloqueo por IP vive en D1 (`login_intentos`, `@dv/db`). */
import { BLOQUEO_LOGIN_MS, leerBloqueo, limpiarFallos, MAX_FALLOS_LOGIN, registrarFallo, type D1Like } from "@dv/db";
import { LoginSchema } from "@dv/schema";
import {
  cargarCuenta, cookieSesion, crearToken, DURACION_SESION_S, secretoValido, type EntornoAcceso,
} from "./auth";
import { igualesConstante, normalizarUsuario, verificarClave } from "./clave";
import { detallesZod, ErrorHttp, errorApi, json, leerJson } from "./http";

const enc = new TextEncoder();
const MSJ_BLOQUEO = "Demasiados intentos. Probá de nuevo en 15 minutos.";

export type EntornoLogin = EntornoAcceso & { DB: D1Like };

export const ipDe = (request: Request) => (request.headers.get("CF-Connecting-IP") ?? "").trim().slice(0, 64) || "desconocida";

export function bloqueado(hasta: number, ahora: number): Response {
  return errorApi(429, MSJ_BLOQUEO, undefined, { "Retry-After": String(Math.max(1, Math.ceil((hasta - ahora) / 1000))) });
}

/**
 * Reserva un intento de clave para la IP ANTES de evaluar PBKDF2 (incremento atómico en D1): así una ráfaga en paralelo
 * no puede probar más de MAX_FALLOS_LOGIN claves. Devuelve la respuesta 429 si la IP ya está bloqueada o se pasó del límite;
 * si no, la reserva (el llamador borra el historial con `limpiarFallos` si la clave era correcta).
 * Lo comparten el login y el cambio de cuenta (mismo contador por IP).
 */
export async function reservarIntento(db: D1Like, ip: string, ahora: number): Promise<{ respuesta: Response } | { reserva: { fallos: number; bloqueadoHasta: number } }> {
  const hasta = await leerBloqueo(db, ip, ahora);
  if (hasta) return { respuesta: bloqueado(hasta, ahora) };
  const reserva = await registrarFallo(db, ip, ahora);
  if (reserva.fallos > MAX_FALLOS_LOGIN) return { respuesta: bloqueado(reserva.bloqueadoHasta || ahora + BLOQUEO_LOGIN_MS, ahora) };
  return { reserva };
}

export async function manejarLogin(request: Request, env: EntornoLogin, ahora: number = Date.now()): Promise<Response> {
  if (request.method.toUpperCase() !== "POST") return errorApi(405, "Método no permitido", undefined, { Allow: "POST" });
  const cuenta = secretoValido(env) ? await cargarCuenta(env) : null;
  if (!cuenta) return errorApi(503, "panel sin configurar");

  let datos;
  try {
    const r = LoginSchema.safeParse(await leerJson(request, 4096));
    if (!r.success) return errorApi(400, "Datos inválidos", detallesZod(r.error));
    datos = r.data;
  } catch (e) {
    if (e instanceof ErrorHttp) return errorApi(e.status, e.message, e.detalles);
    throw e;
  }

  const ip = ipDe(request);
  const intento = await reservarIntento(env.DB, ip, ahora);
  if ("respuesta" in intento) return intento.respuesta;
  const { reserva } = intento;

  // Siempre se hace la derivación PBKDF2 y ambas comparaciones, para que usuario o clave erróneos tarden y respondan igual.
  const claveOk = await verificarClave(datos.clave, cuenta.claveHash);
  const usuarioOk = igualesConstante(enc.encode(normalizarUsuario(datos.usuario)), enc.encode(cuenta.usuario));
  if (!(claveOk && usuarioOk)) {
    return reserva.bloqueadoHasta ? bloqueado(reserva.bloqueadoHasta, ahora) : errorApi(401, "Usuario o contraseña incorrectos");
  }

  await limpiarFallos(env.DB, ip);
  const token = await crearToken(cuenta.usuario, env.SESION_SECRETO!, ahora, cuenta.version);
  return json({ usuario: cuenta.usuario }, 200, { "Set-Cookie": cookieSesion(request, token, DURACION_SESION_S) });
}

export function manejarLogout(request: Request): Response {
  if (request.method.toUpperCase() !== "POST") return errorApi(405, "Método no permitido", undefined, { Allow: "POST" });
  return json({ ok: true }, 200, { "Set-Cookie": cookieSesion(request, "", 0) });
}
