import { catalogoVacio, type Catalog } from "@dv/schema";

/** Catálogo de una base de producción recién migrada: sin nada cargado. */
export const CATALOGO_VACIO: Catalog = catalogoVacio(new Date("2025-01-01T00:00:00.000Z"));
