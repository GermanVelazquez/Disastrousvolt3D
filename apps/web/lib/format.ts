import type { Producto } from "@dv/schema";

export function formatPrecio(n: number): string {
  return "$ " + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Porcentaje de descuento a partir de `precioAnterior`, o null si no hay. */
export function descuento(p: Pick<Producto, "precio" | "precioAnterior">): number | null {
  if (!p.precioAnterior || p.precioAnterior <= p.precio) return null;
  return Math.round((1 - p.precio / p.precioAnterior) * 100);
}
