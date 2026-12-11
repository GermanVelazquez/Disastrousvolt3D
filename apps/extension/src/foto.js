// Descarga la foto y la prepara: WebP de hasta 1200 px; si no se puede convertir,
// se manda el original solo si es webp/jpeg/png.
import { ANCHO_MAXIMO, dimensionesMaximas, tipoFotoPermitido } from "./logica.js";

const MAX_BYTES = 5 * 1024 * 1024;

async function aWebp(blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const { ancho, alto } = dimensionesMaximas(bitmap.width, bitmap.height, ANCHO_MAXIMO);
    const lienzo = new OffscreenCanvas(ancho, alto);
    lienzo.getContext("2d").drawImage(bitmap, 0, 0, ancho, alto);
    const webp = await lienzo.convertToBlob({ type: "image/webp", quality: 0.85 });
    return webp.type === "image/webp" ? webp : null;
  } finally {
    bitmap.close?.();
  }
}

/** → { blob, nombre } | null (sin foto utilizable). */
export async function prepararFoto(src) {
  const resp = await fetch(src);
  if (!resp.ok) return null;
  const original = await resp.blob();
  const ext = tipoFotoPermitido(original.type || resp.headers.get("content-type"));
  try {
    const webp = await aWebp(original);
    if (webp && webp.size <= MAX_BYTES) return { blob: webp, nombre: "foto.webp" };
  } catch {
    // formato que el navegador no decodifica (svg, gif animado, etc.)
  }
  if (ext && original.size <= MAX_BYTES) {
    return { blob: new Blob([original], { type: `image/${ext === "jpg" ? "jpeg" : ext}` }), nombre: `foto.${ext}` };
  }
  return null;
}
