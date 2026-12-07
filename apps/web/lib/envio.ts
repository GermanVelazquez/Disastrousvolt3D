import { CotizarRespuestaSchema, type CotizarPedido, type CotizarRespuesta, type OpcionEnvio } from "@dv/schema";
import { formatPrecio } from "./format";

export const ENDPOINT_COTIZAR = "/api/cotizar";

/** CP de 4 dígitos a partir de `5000` o de un CPA (`X5000ABC`); null si no es válido. */
export function cpParaCotizar(cp: string): string | null {
  const m = /^[A-Za-z]?(\d{4})([A-Za-z]{3})?$/.exec(cp.trim());
  return m ? m[1] : null;
}

const NO_DISPONIBLE: CotizarRespuesta = { estado: "no-disponible", motivo: "error-transportista" };

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Pide la cotización al servidor. Nunca lanza: cualquier falla es "no-disponible". */
export async function cotizarEnvio(pedido: CotizarPedido, fetchFn: FetchLike = (u, i) => fetch(u, i), signal?: AbortSignal): Promise<CotizarRespuesta> {
  try {
    const res = await fetchFn(ENDPOINT_COTIZAR, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(pedido),
      signal,
    });
    if (!res.ok) return NO_DISPONIBLE;
    const parsed = CotizarRespuestaSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : NO_DISPONIBLE;
  } catch {
    return NO_DISPONIBLE;
  }
}

export const opcionPorTipo = (r: CotizarRespuesta, tipo: OpcionEnvio["tipo"]): OpcionEnvio | null =>
  r.estado === "ok" ? (r.opciones.find((o) => o.tipo === tipo) ?? null) : null;

export const totalConEnvio = (productos: number, opcion: OpcionEnvio | null): number | null => (opcion ? productos + opcion.precio : null);

/** Texto para el cliente. Sin `elegida` se muestra la primera opción. */
export function textoCotizacion(r: CotizarRespuesta, cp: string, elegida?: OpcionEnvio | null): string {
  if (r.estado === "sin-cobertura") return "Andreani no llega a tu código postal. Elegí otra forma de entrega o consultanos por WhatsApp";
  if (r.estado === "no-disponible") return "Costo de envío a confirmar por WhatsApp";
  const op = elegida ?? r.opciones[0];
  if (op.tipo === "sucursal" && !r.opciones.some((o) => o.tipo === "domicilio")) {
    const s = op.sucursal;
    const donde = s ? `: ${s.nombre}, ${s.direccion}` : "";
    return `Andreani no entrega a domicilio en tu zona. Podés retirar en la sucursal más cercana${donde} (${formatPrecio(op.precio)})`;
  }
  const lugar = r.localidad ? `${r.localidad} (CP ${cp})` : `tu código postal (CP ${cp})`;
  return `✓ Andreani llega a ${lugar}: ${formatPrecio(op.precio)}${op.plazo ? `, ${op.plazo}` : ""}`;
}

/** Fragmento del mensaje de WhatsApp: "Andreani a domicilio: $ 7.850 (3 a 5 días hábiles)". */
export function resumenEnvio(o: OpcionEnvio): string {
  const donde = o.tipo === "sucursal" ? `sucursal${o.sucursal ? ` (${o.sucursal.direccion})` : ""}` : "domicilio";
  return `Andreani a ${donde}: ${formatPrecio(o.precio)}${o.plazo ? ` (${o.plazo})` : ""}`;
}
