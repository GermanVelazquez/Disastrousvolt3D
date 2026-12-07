/** Lógica pura de "Mi cuenta" (sin DOM): validación del formulario y mensajes según el estado HTTP. */
import { errorClaveNueva, errorUsuarioNuevo, normalizarUsuarioCuenta, type CuentaCambio } from "@dv/schema";

export interface FormCuenta {
  claveActual: string;
  usuarioNuevo: string;
  claveNueva: string;
  claveNueva2: string;
}
export type ErroresCuenta = Partial<Record<keyof FormCuenta | "general", string>>;

/**
 * Errores por campo (vacío = todo bien) y el cuerpo a enviar si no hay ninguno. El usuario nuevo se recorta y pasa a NFC;
 * si queda igual al actual no se envía. Las contraseñas no se recortan.
 */
export function validarFormCuenta(f: FormCuenta, usuarioActual: string): { errores: ErroresCuenta; cuerpo: CuentaCambio | null } {
  const errores: ErroresCuenta = {};
  if (!f.claveActual) errores.claveActual = "Escribí tu contraseña actual.";

  const usuario = normalizarUsuarioCuenta(f.usuarioNuevo);
  const cambiaUsuario = usuario !== "" && usuario !== normalizarUsuarioCuenta(usuarioActual);
  if (cambiaUsuario) {
    const e = errorUsuarioNuevo(usuario);
    if (e) errores.usuarioNuevo = e;
  }

  const cambiaClave = f.claveNueva !== "";
  if (cambiaClave) {
    const e = errorClaveNueva(f.claveNueva);
    if (e) errores.claveNueva = e;
    else if (f.claveNueva2 !== f.claveNueva) errores.claveNueva2 = "Las contraseñas nuevas no coinciden.";
  } else if (f.claveNueva2 !== "") {
    errores.claveNueva = "Escribí la contraseña nueva.";
  }

  if (!cambiaUsuario && !cambiaClave && f.claveNueva2 === "") errores.general = "Escribí una contraseña nueva o un usuario nuevo para cambiar.";
  if (Object.keys(errores).length > 0) return { errores, cuerpo: null };

  const cuerpo: CuentaCambio = { claveActual: f.claveActual };
  if (cambiaUsuario) cuerpo.usuarioNuevo = usuario;
  if (cambiaClave) cuerpo.claveNueva = f.claveNueva;
  return { errores, cuerpo };
}

export type TipoCuenta = "sesion" | "clave-actual" | "bloqueado" | "validacion" | "conflicto" | "no-configurado" | "red" | "otro";

/** Mensaje en castellano según la respuesta de POST /api/admin/cuenta. No repite texto del servidor en 401/429 ni muestra contraseñas. */
export function mensajeCuenta(status: number, body: unknown): { tipo: TipoCuenta; mensaje: string } {
  const o = body && typeof body === "object" ? (body as { error?: unknown; detalles?: unknown }) : {};
  const error = typeof o.error === "string" ? o.error : "";
  if (status === 0) return { tipo: "red", mensaje: "No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo." };
  if (status === 401) {
    // 401 "No autorizado" = la sesión no vale (venció o cambió la cuenta); cualquier otro 401 es la contraseña actual.
    return error === "No autorizado"
      ? { tipo: "sesion", mensaje: "Tu sesión venció. Ingresá de nuevo." }
      : { tipo: "clave-actual", mensaje: "La contraseña actual no es correcta." };
  }
  if (status === 429) return { tipo: "bloqueado", mensaje: "Demasiados intentos fallidos. Esperá 15 minutos y probá de nuevo." };
  if (status === 400) {
    const detalles = Array.isArray(o.detalles) ? o.detalles.filter((d): d is string => typeof d === "string") : [];
    return { tipo: "validacion", mensaje: detalles.join(" ") || error || "Hay datos que no son válidos." };
  }
  if (status === 409) return { tipo: "conflicto", mensaje: "La cuenta cambió mientras tanto. Ingresá de nuevo e intentá otra vez." };
  if (status === 503) return { tipo: "no-configurado", mensaje: "El panel todavía no está configurado: faltan el usuario, la contraseña o la clave de sesión en Cloudflare. Revisá el README." };
  return { tipo: "otro", mensaje: `Algo salió mal (error ${status}). Intentá de nuevo.` };
}
