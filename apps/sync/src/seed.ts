/**
 * Genera `migrations-seed/seed.sql` desde la planilla local (`sheet/`), para cargar la base D1.
 *
 *   pnpm --filter @dv/sync run seed [-- --dir <carpeta>] [-- --out <archivo>]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generarSeed } from "@dv/db";
import { buildCatalog } from "./build";
import { loadLocalSheets } from "./sources";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const sheets = loadLocalSheets(resolve(arg("dir") ?? resolve(ROOT, "sheet")));
const { catalog, errores } = buildCatalog(sheets, new Date());
if (!catalog) {
  console.error(`La planilla tiene ${errores.length} error(es):\n${errores.map((e) => `  - ${e}`).join("\n")}`);
  process.exit(1);
}
const out = resolve(arg("out") ?? resolve(ROOT, "migrations-seed/seed.sql"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  generarSeed(
    catalog,
    sheets.Colores.map((r) => ({ id: r.id, nombre: r.nombre, hex: r.hex })),
  ),
);
console.log(`Seed generado: ${catalog.productos.length} productos, ${catalog.categorias.length} categorías → ${out}`);
