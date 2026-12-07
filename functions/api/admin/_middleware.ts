/**
 * Middleware de /api/admin/*: exige sesión (cookie `dv_sesion`, o bypass local con ADMIN_LOCAL=1 en
 * localhost/127.0.0.1), y defiende de CSRF. Login y logout pasan sin sesión (con chequeo de Origin).
 * La lógica vive en `packages/api` (probada con tests).
 */
import { errorApi, protegerAdmin, type EntornoAcceso } from "../../../packages/api/src/index";

interface Contexto {
  request: Request;
  env: EntornoAcceso;
  data: Record<string, unknown>;
  next(): Promise<Response>;
}

export async function onRequest(context: Contexto): Promise<Response> {
  try {
    const acceso = await protegerAdmin(context.request, context.env);
    if (!acceso.ok) return acceso.respuesta;
    if (acceso.usuario) context.data.usuario = acceso.usuario;
    return await context.next();
  } catch {
    return errorApi(500, "Error interno");
  }
}
