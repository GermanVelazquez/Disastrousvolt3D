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
 * En un build de Cloudflare Pages (CF_PAGES=1) nunca se usa sheet/: con CATALOGO_URL se publica ese catálogo;
 * sin CATALOGO_URL (primer despliegue) se publica la tienda vacía y se sale con 0.
 * Si CATALOGO_URL no responde o no es válido, es un error: no se publica nada y Cloudflare mantiene el
 * despliegue anterior (nunca se pisa una tienda andando con una vacía por una caída momentánea).
 *
 * Si hay errores no escribe nada: el sitio sigue con el catálogo anterior.
 */
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog } from "./build";
import { descargarFotos } from "./fotos";
import { catalogoVacio, type Catalog } from "@dv/schema";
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
  // CF_PAGES=1 lo pone Cloudflare Pages; WORKERS_CI=1, Cloudflare Workers Builds. En ambos casos es un build
  // de producción y nunca se publican los datos de ejemplo de sheet/.
  const enCloudflare = process.env.CF_PAGES === "1" || process.env.WORKERS_CI === "1";
  const vacio = (motivo: string) => {
    console.log(`${motivo} Se publica la tienda vacía: cargá los datos desde el panel /admin y usá "Publicar cambios".`);
    return catalogoVacio(new Date());
  };
  if (enCloudflare && !catalogoUrl && !dir) {
    armado = vacio("CF_PAGES=1 y no hay CATALOGO_URL (primer despliegue): no se usan los datos de ejemplo de sheet/.");
  } else if (catalogoUrl && !dir) {
    const remoto = await leerCatalogoRemoto(catalogoUrl);
    if (remoto.catalog) {
      armado = remoto.catalog;
    } else {
      informar(remoto.errores, "El catálogo de la base");
      return 1;
    }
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
