/**
 * POST /api/cotizar — Cloudflare Pages Function. Envoltorio fino: la lógica vive en `packages/envios`.
 * Recibe un `CotizarPedido` (JSON) y responde un `CotizarRespuesta` (JSON), siempre con `no-store`.
 */
import type { Catalog } from "../../packages/schema/src/index";
import { cotizar, type EnvEnvios } from "../../packages/envios/src/index";
import catalogJson from "../../data/catalog.json";

interface Contexto {
  request: Request;
  env: EnvEnvios;
}

const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (cuerpo: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...HEADERS, ...extra } });

export async function onRequestPost(context: Contexto): Promise<Response> {
  let cuerpo: unknown = null;
  try {
    cuerpo = await context.request.json();
  } catch {
    // JSON ilegible: `cotizar` lo informa como pedido-invalido.
  }
  const respuesta = await cotizar(cuerpo, context.env, catalogJson as unknown as Catalog, fetch);
  return json(respuesta);
}

/** Cualquier otro método: 405. */
export async function onRequest(): Promise<Response> {
  return json({ error: "Método no permitido" }, 405, { Allow: "POST" });
}
