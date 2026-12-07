import { ErrorRepo } from "@dv/db";
import type { ErrorApi } from "@dv/schema";
import { ZodError } from "zod";

const CABECERAS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

export const json = (cuerpo: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CABECERAS, ...extra } });

export const sinContenido = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export function errorApi(status: number, error: string, detalles?: string[], extra: Record<string, string> = {}): Response {
  const cuerpo: ErrorApi = detalles && detalles.length ? { error, detalles } : { error };
  return json(cuerpo, status, extra);
}

/** Error pensado para el cliente (el mensaje se muestra tal cual). */
export class ErrorHttp extends Error {
  constructor(
    public readonly status: number,
    mensaje: string,
    public readonly detalles?: string[],
  ) {
    super(mensaje);
  }
}

const STATUS_REPO = { validacion: 400, "no-existe": 404, conflicto: 409 } as const;

/** Traduce cualquier error a una respuesta `ErrorApi`. Nunca expone SQL, rutas ni stack traces. */
export function respuestaDeError(e: unknown): Response {
  if (e instanceof ErrorHttp) return errorApi(e.status, e.message, e.detalles);
  if (e instanceof ErrorRepo) return errorApi(STATUS_REPO[e.codigo], e.message, e.detalles);
  if (e instanceof ZodError) return errorApi(400, "Datos inválidos", detallesZod(e));
  console.error("[api] error interno:", e);
  return errorApi(500, "Error interno");
}

export const detallesZod = (e: ZodError) => e.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message));

/** Lee el cuerpo completo con tope de bytes (no confía en Content-Length). */
export async function leerBytes(request: Request, max: number): Promise<Uint8Array> {
  const declarado = Number(request.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > max) throw new ErrorHttp(413, "El cuerpo es demasiado grande");
  if (!request.body) return new Uint8Array(0);
  const lector = request.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await lector.cancel().catch(() => {});
      throw new ErrorHttp(413, "El cuerpo es demasiado grande");
    }
    partes.push(value);
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  return out;
}

export async function leerJson(request: Request, max: number): Promise<unknown> {
  const bytes = await leerBytes(request, max);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ErrorHttp(400, "El cuerpo no es JSON válido");
  }
}
