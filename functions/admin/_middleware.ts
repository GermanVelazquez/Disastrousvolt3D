/**
 * Guardia de las pantallas del panel en el borde: /admin y /admin/* (HTML y payloads .txt de Next).
 * Sin sesión → 302 a /admin/login (HTML) o 401 (payloads). /admin/login es público.
 * Solo estas rutas invocan funciones: la tienda y /_next/static siguen siendo archivos estáticos.
 */
import { errorApi, guardarPaginaAdmin, type EntornoAcceso } from "../../packages/api/src/index";

interface Contexto {
  request: Request;
  env: EntornoAcceso;
  next(): Promise<Response>;
}

export async function onRequest(context: Contexto): Promise<Response> {
  try {
    return await guardarPaginaAdmin(context.request, context.env, () => context.next());
  } catch {
    return errorApi(500, "Error interno");
  }
}
