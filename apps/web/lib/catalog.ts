import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { conteoPorCategoria as contar } from "./categorias";
import { CatalogSchema, type Catalog, type Categoria, type Producto } from "@dv/schema";

/** Lectura en build (servidor): `data/catalog.json` en la raíz del monorepo, validado con el contrato. */
let cache: Catalog | null = null;
export function getCatalog(): Catalog {
  if (!cache) {
    const ruta = resolve(process.cwd(), "../../data/catalog.json");
    cache = CatalogSchema.parse(JSON.parse(readFileSync(ruta, "utf8")));
  }
  return cache;
}

export const categoriasOrdenadas = (c: Catalog): Categoria[] => [...c.categorias].sort((a, b) => a.orden - b.orden);
export const productosOrdenados = (c: Catalog): Producto[] => [...c.productos].sort((a, b) => a.orden - b.orden);

/** "Llega GRATIS" solo si alguna entrega es gratis para todo el país (gratis y con envío a domicilio). */
export const hayEnvioGratisPais = (c: Catalog): boolean => c.entregas.some((e) => e.gratis && e.pideDireccion);

/** Cantidad de productos por categoría (cada producto cuenta en todas las suyas). */
export const conteoPorCategoria = (c: Catalog): Record<string, number> => contar(c.productos);
