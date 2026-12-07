/** Payload RSC de Next para /admin (`/admin.txt`): mismo guardia que las pantallas (401 sin sesión). */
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
