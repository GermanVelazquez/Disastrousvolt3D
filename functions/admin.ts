/**
 * Pantalla /admin (índice): ruta propia además del middleware de `admin/`, para que /admin quede protegido
 * aunque el borde no lo cubra con `/admin/*`. Mismo guardia que el resto de las pantallas.
 */
import { errorApi, guardarPaginaAdmin, type EntornoAcceso } from "../packages/api/src/index";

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
