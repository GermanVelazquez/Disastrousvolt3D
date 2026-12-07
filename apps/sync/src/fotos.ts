import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Catalog } from "@dv/schema";

/** Lo mínimo de `fetch` que se usa (permite probar sin red). */
export type Fetcher = (url: string) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(nombre: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
  body?: { cancel(): Promise<void> } | null;
}>;

const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/** Registro de qué link originó cada archivo descargado (para no bajar dos veces lo mismo). */
const MANIFIESTO = ".fuentes.json";

/** Id del archivo en un link de compartir de Google Drive, o null si no es de Drive. */
export function idDeDrive(url: string): string | null {
  if (!/^https?:\/\/(drive|docs)\.google\.com\//.test(url)) return null;
  const m = url.match(/\/file\/d\/([\w-]{10,})/) ?? url.match(/[?&]id=([\w-]{10,})/);
  return m ? m[1] : null;
}

/** Link desde el que se descarga la imagen: Drive necesita su link de descarga; el resto se usa tal cual. */
export function urlDescarga(url: string): string {
  const id = idDeDrive(url);
  return id ? `https://drive.google.com/uc?export=download&id=${id}` : url;
}

export interface ResultadoFotos {
  catalog: Catalog | null;
  errores: string[];
  descargadas: number;
}

/**
 * Descarga las fotos de los productos a `dir` (la carpeta `public/fotos` del sitio) y reescribe
 * sus rutas a `/fotos/<producto>-<n>.<ext>`, así el sitio no depende de Drive ni de otro servicio.
 * Las fotos cuyo link no cambió no se vuelven a bajar. Si alguna falla, no devuelve catálogo.
 * `rutaManifiesto`: dónde se guarda el registro de fuentes; conviene que quede FUERA de la carpeta
 * publicada (si no, el sitio expone los links originales).
 * `fuentesBanners`: link de la imagen de cada banner de `catalog.banners` (mismo orden; null = sin link). Se baja a
 * `<dir>/banners/banner-<n>.<ext>` y el banner queda con `imagen: /fotos/banners/banner-<n>.<ext>`.
 */
export async function descargarFotos(
  catalog: Catalog,
  dir: string,
  fetcher: Fetcher = fetch,
  rutaManifiesto: string = join(dir, MANIFIESTO),
  fuentesBanners: (string | null)[] = [],
): Promise<ResultadoFotos> {
  mkdirSync(dir, { recursive: true });
  mkdirSync(dirname(rutaManifiesto), { recursive: true });
  const anterior: Record<string, string> = existsSync(rutaManifiesto) ? JSON.parse(readFileSync(rutaManifiesto, "utf8")) : {};
  const actual: Record<string, string> = {};
  const errores: string[] = [];
  let descargadas = 0;

  const productos = [];
  for (const p of catalog.productos) {
    const fotos: string[] = [];
    for (const [i, fuente] of p.fotos.entries()) {
      // Las fotos que ya viven en el sitio (R2, vía /fotos/...) no se descargan: se publican tal cual.
      if (fuente.startsWith("/fotos/")) {
        fotos.push(fuente);
        continue;
      }
      const base = `${p.id}-${i + 1}`;
      const yaEsta = Object.keys(anterior).find(
        (f) => f.startsWith(`${base}.`) && anterior[f] === fuente && existsSync(join(dir, f)),
      );
      if (yaEsta) {
        actual[yaEsta] = fuente;
        fotos.push(`/fotos/${yaEsta}`);
        continue;
      }
      try {
        const res = await fetcher(urlDescarga(fuente));
        const tipo = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
        if (!res.ok || !EXTENSION[tipo]) await res.body?.cancel().catch(() => {}); // libera la conexión
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (!EXTENSION[tipo]) throw new Error(`vino ${tipo || "un archivo sin tipo"}, no una imagen`);
        const archivo = `${base}.${EXTENSION[tipo]}`;
        writeFileSync(join(dir, archivo), Buffer.from(await res.arrayBuffer()));
        actual[archivo] = fuente;
        fotos.push(`/fotos/${archivo}`);
        descargadas++;
      } catch (e) {
        const motivo = e instanceof Error ? e.message : String(e);
        errores.push(
          `Productos "${p.id}", fotos: no se pudo descargar la foto ${i + 1} (${motivo}). Revisá el link y que la foto esté compartida como "Cualquier persona con el enlace".`,
        );
      }
    }
    productos.push({ ...p, fotos });
  }

  const banners = [];
  for (const [n, b] of catalog.banners.entries()) {
    const fuente = fuentesBanners[n] ?? null;
    if (!fuente) {
      banners.push(b);
      continue;
    }
    const base = `banners/banner-${n + 1}`;
    const yaEsta = Object.keys(anterior).find(
      (f) => f.startsWith(`${base}.`) && anterior[f] === fuente && existsSync(join(dir, f)),
    );
    if (yaEsta) {
      actual[yaEsta] = fuente;
      banners.push({ ...b, imagen: `/fotos/${yaEsta}` });
      continue;
    }
    try {
      const res = await fetcher(urlDescarga(fuente));
      const tipo = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      if (!res.ok || !EXTENSION[tipo]) await res.body?.cancel().catch(() => {});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!EXTENSION[tipo]) throw new Error(`vino ${tipo || "un archivo sin tipo"}, no una imagen`);
      const archivo = `${base}.${EXTENSION[tipo]}`;
      mkdirSync(join(dir, "banners"), { recursive: true });
      writeFileSync(join(dir, archivo), Buffer.from(await res.arrayBuffer()));
      actual[archivo] = fuente;
      banners.push({ ...b, imagen: `/fotos/${archivo}` });
      descargadas++;
    } catch (e) {
      const motivo = e instanceof Error ? e.message : String(e);
      errores.push(
        `Banners #${n + 1}, imagen: no se pudo descargar la foto (${motivo}). Revisá el link y que la foto esté compartida como "Cualquier persona con el enlace".`,
      );
      banners.push(b);
    }
  }

  if (errores.length) {
    // Se recuerda lo bajado para no repetirlo, pero no se borra nada: el sitio sigue con el catálogo anterior.
    writeFileSync(rutaManifiesto, JSON.stringify({ ...anterior, ...actual }, null, 2));
    return { catalog: null, errores, descargadas };
  }

  // Solo se borran archivos que bajó este proceso (están en el manifiesto) y que ya no se usan.
  for (const archivo of Object.keys(anterior)) {
    const plano = !archivo.includes("/") && !archivo.includes("\\");
    const deBanner = /^banners\/banner-\d+\.\w+$/.test(archivo);
    if (!(archivo in actual) && (plano || deBanner)) rmSync(join(dir, archivo), { force: true });
  }
  writeFileSync(rutaManifiesto, JSON.stringify(actual, null, 2));
  return { catalog: { ...catalog, productos, banners }, errores: [], descargadas };
}
