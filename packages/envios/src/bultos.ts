import type { Catalog, CotizarPedido } from "@dv/schema";
import type { Bulto } from "./andreani";

export type Preparacion =
  | { ok: true; bultos: Bulto[] }
  | { ok: false; motivo: "productos-sin-medidas" | "pedido-invalido" };

/**
 * Convierte el carrito en un único bulto: suma kilos, volumen (cm³) y valor declarado (precio × cantidad).
 * Los precios salen del catálogo publicado, nunca del pedido.
 */
export function prepararCotizacion(catalog: Catalog, pedido: CotizarPedido): Preparacion {
  let kilos = 0;
  let volumenCm3 = 0;
  let valorDeclarado = 0;
  let sinMedidas = false;
  for (const { productoId, cantidad } of pedido.items) {
    const p = catalog.productos.find((x) => x.id === productoId);
    if (!p) return { ok: false, motivo: "pedido-invalido" };
    valorDeclarado += p.precio * cantidad;
    if (p.pesoKg === null || p.paqueteCm === null) {
      sinMedidas = true;
      continue;
    }
    kilos += p.pesoKg * cantidad;
    volumenCm3 += p.paqueteCm.alto * p.paqueteCm.ancho * p.paqueteCm.largo * cantidad;
  }
  if (sinMedidas) return { ok: false, motivo: "productos-sin-medidas" };
  const redondeo = (n: number) => Math.round(n * 1000) / 1000;
  return { ok: true, bultos: [{ kilos: redondeo(kilos), volumenCm3: redondeo(volumenCm3), valorDeclarado }] };
}
