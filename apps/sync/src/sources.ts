import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CatalogSchema, type Catalog } from "@dv/schema";
import { parseCsv, type Row } from "./csv";

export const HOJAS = ["Productos", "Categorias", "Colores", "Banners", "Entregas", "Config"] as const;
export type Hoja = (typeof HOJAS)[number];
export type Sheets = Record<Hoja, Row[]>;

export class HojaFaltante extends Error {}

export interface CatalogoRemoto {
  catalog: Catalog | null;
  errores: string[];
  /**
   * Por qué no hay catálogo: `inalcanzable` = no se pudo hablar con la URL (red o HTTP de error);
   * `invalido` = respondió algo que no es un catálogo válido.
   */
  motivo?: "inalcanzable" | "invalido";
}

/**
 * Lee el catálogo ya armado desde una URL (la `/api/catalogo` del sitio publicado, que sale de la base D1)
 * y lo valida con `CatalogSchema`. Cualquier problema (red, HTTP, JSON, esquema) vuelve como lista de errores.
 */
export async function leerCatalogoRemoto(url: string, fetcher: typeof fetch = fetch): Promise<CatalogoRemoto> {
  if (!/^https?:\/\//i.test(url)) {
    return { catalog: null, motivo: "invalido", errores: [`CATALOGO_URL tiene que ser un link http(s) (es "${url}")`] };
  }
  let data: unknown;
  const aborto = new AbortController();
  const reloj = setTimeout(() => aborto.abort(), 30_000);
  try {
    const res = await fetcher(url, { signal: aborto.signal });
    if (!res.ok) return { catalog: null, motivo: "inalcanzable", errores: [`No se pudo leer el catálogo de ${url} (HTTP ${res.status})`] };
    try {
      data = await res.json();
    } catch {
      return { catalog: null, motivo: "invalido", errores: [`La respuesta de ${url} no es JSON válido`] };
    }
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    return { catalog: null, motivo: "inalcanzable", errores: [`No se pudo leer el catálogo de ${url} (${motivo})`] };
  } finally {
    clearTimeout(reloj);
  }
  const r = CatalogSchema.safeParse(data);
  if (!r.success) {
    return { catalog: null, motivo: "invalido", errores: r.error.issues.map((i) => `${i.path.join(".") || "catálogo"}: ${i.message}`) };
  }
  return { catalog: r.data, errores: [] };
}

/** Lee la planilla exportada como un CSV por hoja (por ejemplo la carpeta `sheet/`). */
export function loadLocalSheets(dir: string): Sheets {
  const out = {} as Sheets;
  for (const hoja of HOJAS) {
    const file = join(dir, `${hoja}.csv`);
    if (!existsSync(file)) throw new HojaFaltante(`Falta la hoja ${hoja} (${file})`);
    out[hoja] = parseCsv(readFileSync(file, "utf8"));
  }
  return out;
}

/**
 * Lee la planilla de Google Sheets. La planilla tiene que estar compartida como
 * "Cualquier persona con el enlace puede ver".
 */
export async function loadGoogleSheets(sheetId: string): Promise<Sheets> {
  const out = {} as Sheets;
  for (const hoja of HOJAS) {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(hoja)}`;
    const res = await fetch(url);
    if (!res.ok) throw new HojaFaltante(`No se pudo leer la hoja ${hoja} (HTTP ${res.status})`);
    out[hoja] = parseCsv(await res.text());
  }
  return out;
}
