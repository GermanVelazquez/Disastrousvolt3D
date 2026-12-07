/** /api/admin/* — envoltorio fino: el middleware ya verificó el acceso; el router vive en `packages/api`. */
import { manejarAdmin, type EntornoAdmin } from "../../../packages/api/src/index";

interface Contexto {
  request: Request;
  env: EntornoAdmin;
  data: { usuario?: string };
}

export async function onRequest(context: Contexto): Promise<Response> {
  // Sin el usuario que fija el middleware solo se atienden login y logout (el router lo exige).
  return manejarAdmin(context.request, { env: context.env, usuario: context.data.usuario });
}
