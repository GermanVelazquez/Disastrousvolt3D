/** Lógica pura del login del panel (sin DOM): mensajes, validación y cuándo mandar al usuario al login. */

export const RUTA_LOGIN = "/admin/login";
export const DESTINO_TRAS_LOGIN = "/admin";

export type TipoLogin = "credenciales" | "bloqueado" | "no-configurado" | "red" | "otro";

/** Mensaje para mostrar según el estado HTTP del login. No repite texto del servidor en 401/429 (no se filtra nada). */
export function mensajeLogin(status: number, body: unknown): { tipo: TipoLogin; mensaje: string } {
  if (status === 401) return { tipo: "credenciales", mensaje: "Usuario o contraseña incorrectos" };
  if (status === 429) return { tipo: "bloqueado", mensaje: "Demasiados intentos fallidos. Esperá 15 minutos y probá de nuevo." };
  if (status === 503) {
    return {
      tipo: "no-configurado",
      mensaje: "El panel todavía no está configurado: faltan el usuario, la contraseña o la clave de sesión en Cloudflare. Revisá el README.",
    };
  }
  if (status === 0) return { tipo: "red", mensaje: "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo." };
  void body;
  return { tipo: "otro", mensaje: `Algo salió mal (error ${status}). Intentá de nuevo.` };
}

/** Errores por campo (vacío = todo bien). El usuario se recorta; la contraseña no. */
export function validarFormLogin(usuario: string, clave: string): { usuario?: string; clave?: string } {
  const e: { usuario?: string; clave?: string } = {};
  if (!usuario.trim()) e.usuario = "Escribí tu usuario.";
  if (!clave) e.clave = "Escribí tu contraseña.";
  return e;
}

/**
 * ¿Hay que mandar al login? Cualquier 401 de la API del panel (sesión vencida o ausente), salvo el 401 del propio
 * login (credenciales malas) y estando ya en el login (evita bucles).
 */
export function rutaLogin(status: number, rutaApi: string, pathnameActual: string): string | null {
  if (status !== 401) return null;
  if (rutaApi.split("?")[0] === "/api/admin/login") return null;
  if (pathnameActual.replace(/\/+$/, "") === RUTA_LOGIN) return null;
  return RUTA_LOGIN;
}
