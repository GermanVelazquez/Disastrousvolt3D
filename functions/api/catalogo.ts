/**
 * GET /api/catalogo — catálogo publicable leído de D1 (solo productos activos). Envoltorio fino:
 * la lógica vive en `packages/db`.
 */
import { leerCatalogo, type D1Like } from "../../packages/db/src/index";

interface Contexto {
  env: { DB: D1Like };
}

export async function onRequestGet(context: Contexto): Promise<Response> {
  try {
    const catalogo = await leerCatalogo(context.env.DB);
    return new Response(JSON.stringify(catalogo), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
    });
  } catch {
    return new Response(JSON.stringify({ error: "No se pudo leer el catálogo" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
