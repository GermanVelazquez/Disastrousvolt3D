/**
 * Back del MVP: lee la planilla, la valida y publica `data/catalog.json` para el front.
 *
 *   pnpm sync                          lee la carpeta sheet/ (planilla de ejemplo)
 *   pnpm sync -- --dir <carpeta>       lee otra carpeta con un CSV por hoja
 *   SHEET_ID=<id> pnpm sync            lee la planilla de Google Sheets
 *   CATALOGO_URL=<url> pnpm sync       lee el catálogo de la base (la /api/catalogo del sitio publicado)
 *                                      y lo valida; tiene prioridad sobre SHEET_ID. `--dir` la ignora.
 *   --out <archivo>                    dónde escribir (por defecto data/catalog.json)
 *   --fotos <carpeta>                  dónde guardar las fotos (por defecto apps/web/public/fotos)
 *
 * Si hay errores no escribe nada: el sitio sigue con el catálogo anterior.
 */
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog } from "./build";
import { descargarFotos } from "./fotos";
import type { Catalog } from "@dv/schema";
import { HojaFaltante, leerCatalogoRemoto, loadGoogleSheets, loadLocalSheets, type Sheets } from "./sources";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<number> {
  const out = resolve(arg("out") ?? resolve(ROOT, "data/catalog.json"));
  const dir = arg("dir");
  const sheetId = process.env.SHEET_ID;

  const informar = (errores: string[], origen = "La planilla") =>
    console.error(
      `${origen} tiene ${errores.length} error(es):\n${errores.map((e) => `  - ${e}`).join("\n")}\nNo se publicó nada.`,
    );

  let armado: Catalog;
  let fuentesBanners: (string | null)[] = [];
  const catalogoUrl = process.env.CATALOGO_URL?.trim();
  if (catalogoUrl && !dir) {
    const remoto = await leerCatalogoRemoto(catalogoUrl);
    if (!remoto.catalog) {
      informar(remoto.errores, "El catálogo de la base");
      return 1;
    }
    armado = remoto.catalog;
  } else {
    let sheets: Sheets;
    try {
      sheets = sheetId && !dir ? await loadGoogleSheets(sheetId) : loadLocalSheets(resolve(dir ?? resolve(ROOT, "sheet")));
    } catch (e) {
      if (e instanceof HojaFaltante) {
        console.error(`${e.message}\nNo se publicó nada.`);
        return 1;
      }
      throw e;
    }
    const construido = buildCatalog(sheets, new Date());
    if (!construido.catalog) {
      informar(construido.errores);
      return 1;
    }
    armado = construido.catalog;
    fuentesBanners = construido.fuentesBanners ?? [];
  }

  // Con la carpeta del sitio, el registro de fuentes va a data/ para no publicarlo.
  const dirFotos = arg("fotos");
  const fotos = dirFotos
    ? await descargarFotos(armado, resolve(dirFotos), fetch, undefined, fuentesBanners)
    : await descargarFotos(armado, resolve(ROOT, "apps/web/public/fotos"), fetch, resolve(ROOT, "data/fotos-fuentes.json"), fuentesBanners);
  if (!fotos.catalog) {
    informar(fotos.errores);
    return 1;
  }
  const catalog = fotos.catalog;

  // Escritura atómica: o queda el catálogo nuevo completo o el anterior.
  mkdirSync(dirname(out), { recursive: true });
  const tmp = `${out}.tmp`;
  writeFileSync(tmp, JSON.stringify(catalog, null, 2) + "\n");
  renameSync(tmp, out);
  console.log(`Catálogo publicado: ${catalog.productos.length} productos, ${catalog.categorias.length} categorías → ${out}`);
  console.log(`Fotos: ${fotos.descargadas} descargada(s); las demás ya estaban.`);
  return 0;
}

/** Cierra el pool de conexiones de `fetch` (undici) para que el proceso termine limpio. */
async function cerrarConexiones(): Promise<void> {
  const d = (globalThis as Record<symbol, unknown>)[Symbol.for("undici.globalDispatcher.1")] as { close?: () => Promise<void> } | undefined;
  await d?.close?.().catch(() => {});
}

main().then(
  (code) => {
    // En Windows, salir con conexiones HTTP abiertas hace que Node aborte: se cierran antes y se sale solo.
    process.exitCode = code;
    return cerrarConexiones();
  },
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
