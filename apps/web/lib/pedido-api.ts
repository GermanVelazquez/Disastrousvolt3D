import type { CrearPedido, PedidoCreado } from "@dv/schema";
import type { LineaResuelta } from "./cart-core";
import { preguntasTildadas, type DatosPedido } from "./whatsapp";

/** Cuerpo de POST /api/pedidos: ids y cantidades (sin precios: los pone el servidor) más la trampa `sitio` vacía. */
export function armarCrearPedido(items: LineaResuelta[], d: DatosPedido): CrearPedido {
  const dir = d.entrega.pideDireccion;
  return {
    nombre: d.nombre.trim().slice(0, 80),
    entregaId: d.entrega.id,
    localidad: dir ? (d.localidad ?? "").trim().slice(0, 80) : "",
    cp: dir ? (d.cp ?? "").trim().slice(0, 10) : "",
    consultas: preguntasTildadas(d),
    consulta: (d.consulta ?? "").trim().slice(0, 1000),
    items: items.map((i) => ({ productoId: i.producto.id, colorId: i.color.id, texto: i.texto.trim().slice(0, 30), cantidad: i.cantidad })),
    envio: d.envio ?? null,
    sitio: "",
  };
}

type Opciones = {
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
  url?: string;
};

/**
 * Registra el pedido. Devuelve el número, o `null` si falla o tarda más de `timeoutMs` (4 s):
 * en ese caso el carrito abre WhatsApp igual, sin número.
 */
export async function registrarPedido(body: CrearPedido, { fetchFn = (u, i) => fetch(u, i), timeoutMs = 4000, url = "/api/pedidos" }: Opciones = {}): Promise<number | null> {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), timeoutMs);
  try {
    const r = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: control.signal,
    });
    if (!r.ok) return null;
    const json = (await r.json()) as Partial<PedidoCreado> | null;
    return typeof json?.numero === "number" && Number.isInteger(json.numero) && json.numero > 0 ? json.numero : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
