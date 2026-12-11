/**
 * /api/ext/* — API de la extensión de Chrome (login con token Bearer, existe, guardar en el borrador).
 * NO pasa por el middleware del panel (que es solo de /api/admin/*): se autentica sola con el token; la lógica vive en `packages/api`.
 */
import { manejarExt, type EntornoExt } from "../../../packages/api/src/index";

interface Contexto {
  request: Request;
  env: EntornoExt;
}

export const onRequest = (context: Contexto): Promise<Response> => manejarExt(context.request, context.env);
