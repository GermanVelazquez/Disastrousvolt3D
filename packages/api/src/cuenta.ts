/**
 * POST /api/admin/cuenta — cambiar usuario y/o contraseña desde el panel ("Mi cuenta").
 *
 * Requiere sesión (el router ya la exigió) y la contraseña actual: se verifica contra las credenciales vigentes
 * (fila de D1 o, si no hay fila, el respaldo ADMIN_USUARIO/ADMIN_CLAVE_HASH). Una clave actual incorrecta cuenta para el
 * bloqueo por IP (el intento se reserva antes de PBKDF2, igual que en el login). Si no hay fila se crea (version 1); si la hay se
 * actualiza con control de version (otra sesión ganó → 409). Subir la version invalida el resto de las sesiones; la respuesta
 * trae una cookie nueva para quien cambió. En el bypass local (ADMIN_LOCAL) funciona igual contra la base local.
 */
import { actualizarCuenta, guardarCuenta, limpiarFallos, type D1Like } from "@dv/db";
import { CuentaCambioSchema } from "@dv/schema";
import { cargarCuenta, cookieSesion, crearToken, DURACION_SESION_S, secretoValido, USUARIO_LOCAL, type EntornoAcceso } from "./auth";
import { hashearClave, verificarClave } from "./clave";
import { detallesZod, ErrorHttp, errorApi, json, leerJson } from "./http";
import { ipDe, reservarIntento, bloqueado } from "./login";

export type EntornoCuenta = EntornoAcceso & { DB: D1Like };

export async function manejarCuenta(request: Request, env: EntornoCuenta, usuarioSesion: string | undefined, ahora: number = Date.now()): Promise<Response> {
  if (request.method.toUpperCase() !== "POST") return errorApi(405, "Método no permitido", undefined, { Allow: "POST" });
  if (!usuarioSesion) return errorApi(401, "No autorizado");
  // En el bypass local no hace falta SESION_SECRETO (no hay cookie que emitir); en producción sí.
  const local = usuarioSesion === USUARIO_LOCAL;
  if (!local && !secretoValido(env)) return errorApi(503, "panel sin configurar");
  const actual = await cargarCuenta(env);
  if (!actual) return errorApi(503, "panel sin configurar");

  let datos;
  try {
    const r = CuentaCambioSchema.safeParse(await leerJson(request, 4096));
    if (!r.success) return errorApi(400, "Datos inválidos", detallesZod(r.error));
    datos = r.data;
  } catch (e) {
    if (e instanceof ErrorHttp) return errorApi(e.status, e.message, e.detalles);
    throw e;
  }
  const usuarioNuevo = datos.usuarioNuevo !== undefined && datos.usuarioNuevo !== actual.usuario ? datos.usuarioNuevo : undefined;
  if (usuarioNuevo === undefined && datos.claveNueva === undefined) return errorApi(400, "No hay nada para cambiar: escribí una contraseña nueva o un usuario nuevo.");

  const ip = ipDe(request);
  const intento = await reservarIntento(env.DB, ip, ahora);
  if ("respuesta" in intento) return intento.respuesta;
  if (!(await verificarClave(datos.claveActual, actual.claveHash))) {
    return intento.reserva.bloqueadoHasta ? bloqueado(intento.reserva.bloqueadoHasta, ahora) : errorApi(401, "La contraseña actual no es correcta");
  }

  const claveHash = datos.claveNueva !== undefined ? await hashearClave(datos.claveNueva) : undefined;
  const nueva =
    actual.origen === "base"
      ? await actualizarCuenta(env.DB, actual.version, { usuario: usuarioNuevo, claveHash }, ahora)
      : await guardarCuenta(env.DB, { usuario: usuarioNuevo ?? actual.usuario, claveHash: claveHash ?? actual.claveHash }, ahora);
  if (!nueva) return errorApi(409, "La cuenta cambió mientras tanto. Volvé a ingresar e intentá de nuevo.");

  await limpiarFallos(env.DB, ip);
  const cabeceras: Record<string, string> = {};
  if (secretoValido(env)) cabeceras["Set-Cookie"] = cookieSesion(request, await crearToken(nueva.usuario, env.SESION_SECRETO!, ahora, nueva.version), DURACION_SESION_S);
  return json({ usuario: nueva.usuario }, 200, cabeceras);
}
