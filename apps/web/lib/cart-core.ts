import type { Color, Producto } from "@dv/schema";

export type LineaCarrito = { productoId: string; colorId: string; texto: string; cantidad: number };

export type AccionCarrito =
  | { tipo: "agregar"; linea: LineaCarrito }
  | { tipo: "cantidad"; indice: number; cantidad: number }
  | { tipo: "quitar"; indice: number }
  | { tipo: "vaciar" }
  | { tipo: "cargar"; lineas: LineaCarrito[] };

export function carritoReducer(estado: LineaCarrito[], a: AccionCarrito): LineaCarrito[] {
  switch (a.tipo) {
    case "agregar": {
      const i = estado.findIndex((l) => l.productoId === a.linea.productoId && l.colorId === a.linea.colorId && l.texto === a.linea.texto);
      if (i < 0) return [...estado, a.linea];
      return estado.map((l, j) => (j === i ? { ...l, cantidad: l.cantidad + a.linea.cantidad } : l));
    }
    case "cantidad":
      return estado.map((l, j) => (j === a.indice ? { ...l, cantidad: Math.max(1, Math.floor(a.cantidad) || 1) } : l));
    case "quitar":
      return estado.filter((_, j) => j !== a.indice);
    case "vaciar":
      return [];
    case "cargar":
      return a.lineas;
  }
}

export const contar = (lineas: LineaCarrito[]): number => lineas.reduce((n, l) => n + l.cantidad, 0);

export type LineaResuelta = LineaCarrito & { indice: number; producto: Producto; color: Color; subtotal: number };

export function resolverLineas(lineas: LineaCarrito[], productos: Producto[]): LineaResuelta[] {
  const r: LineaResuelta[] = [];
  lineas.forEach((l, indice) => {
    const producto = productos.find((p) => p.id === l.productoId);
    if (!producto) return;
    const color = producto.colores.find((c) => c.id === l.colorId) ?? producto.colores[0];
    r.push({ ...l, indice, producto, color, subtotal: producto.precio * l.cantidad });
  });
  return r;
}
