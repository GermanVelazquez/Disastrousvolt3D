import type { Categoria, Producto } from "@dv/schema";

/** Productos que incluyen la categoría entre sus `categorias` (principal o no), en el orden recibido. */
export const productosDeCategoria = (productos: Producto[], id: string): Producto[] => productos.filter((p) => p.categorias.includes(id));

/** Cantidad de productos por categoría, contando cada producto en todas sus categorías. */
export function conteoPorCategoria(productos: Producto[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const p of productos) for (const c of new Set(p.categorias)) m[c] = (m[c] ?? 0) + 1;
  return m;
}

/** Categoría principal (migas de pan, color de la foto, "Más de…"). */
export const categoriaPrincipal = (p: Producto, categorias: Categoria[]): Categoria | undefined => categorias.find((c) => c.id === p.categoria);
