/** POST /api/admin/login y /api/admin/logout. El bloqueo por IP vive en D1 (`login_intentos`, `@dv/db`). */
import { BLOQUEO_LOGIN_MS, leerBloqueo, limpiarFallos, MAX_FALLOS_LOGIN, registrarFallo, type D1Like } from "@dv/db";
import { LoginSchema } from "@dv/schema";
import {
  cookieSesion, crearToken, DURACION_SESION_S, panelConfigurado, type EntornoAcceso,
} from "./auth";
import { igualesConstante, verificarClave } from "./clave";
import { detallesZod, ErrorHttp, errorApi, json, leerJson } from "./http";

const enc = new TextEncoder();
const MSJ_BLOQUEO = "Demasiados intentos. Probá de nuevo en 15 minutos.";

export type EntornoLogin = EntornoAcceso & { DB: D1Like };

const ipDe = (request: Request) => (request.headers.get("CF-Connecting-IP") ?? "").trim().slice(0, 64) || "desconocida";

function bloqueado(hasta: number, ahora: number): Response {
  return errorApi(429, MSJ_BLOQUEO, undefined, { "Retry-After": String(Math.max(1, Math.ceil((hasta - ahora) / 1000))) });
}

export async function manejarLogin(request: Request, env: EntornoLogin, ahora: number = Date.now()): Promise<Response> {
  if (request.method.toUpperCase() !== "POST") return errorApi(405, "Método no permitido", undefined, { Allow: "POST" });
  if (!panelConfigurado(env)) return errorApi(503, "panel sin configurar");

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
  const hasta = await leerBloqueo(env.DB, ip, ahora);
  if (hasta) return bloqueado(hasta, ahora);

  // El intento se reserva ANTES de evaluar la clave (incremento atómico en D1): así una ráfaga en paralelo
  // no puede probar más de MAX_FALLOS_LOGIN claves. Si la clave es correcta, la reserva se borra abajo.
  const reserva = await registrarFallo(env.DB, ip, ahora);
  if (reserva.fallos > MAX_FALLOS_LOGIN) return bloqueado(reserva.bloqueadoHasta || ahora + BLOQUEO_LOGIN_MS, ahora);

  // Siempre se hace la derivación PBKDF2 y ambas comparaciones, para que usuario o clave erróneos tarden y respondan igual.
  const claveOk = await verificarClave(datos.clave, env.ADMIN_CLAVE_HASH!);
  const usuarioOk = igualesConstante(enc.encode(datos.usuario), enc.encode(env.ADMIN_USUARIO!));
  if (!(claveOk && usuarioOk)) {
    return reserva.bloqueadoHasta ? bloqueado(reserva.bloqueadoHasta, ahora) : errorApi(401, "Usuario o contraseña incorrectos");
  }

  await limpiarFallos(env.DB, ip);
  const token = await crearToken(env.ADMIN_USUARIO!, env.SESION_SECRETO!, ahora);
  return json({ usuario: env.ADMIN_USUARIO! }, 200, { "Set-Cookie": cookieSesion(request, token, DURACION_SESION_S) });
}

export function manejarLogout(request: Request): Response {
  if (request.method.toUpperCase() !== "POST") return errorApi(405, "Método no permitido", undefined, { Allow: "POST" });
  return json({ ok: true }, 200, { "Set-Cookie": cookieSesion(request, "", 0) });
}
