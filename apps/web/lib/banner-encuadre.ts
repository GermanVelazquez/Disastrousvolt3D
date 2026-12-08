/**
 * Matemática pura del editor de encuadre de banners (S17).
 *
 * El marco tiene la proporción del carrusel de la tienda en compu (1192 × 320). El encuadre se guarda como
 * zoom + centro en píxeles de la foto original; con zoom 1 el recorte es el mayor rectángulo de esa proporción
 * que entra en la foto ("cubrir"), y con zoom Z el recorte mide 1/Z de eso.
 */

/** Ancho / alto del carrusel de la tienda en compu (contenido de 1192 px × 320 px de alto). */
export const ASPECTO_BANNER = 1192 / 320;
/** Ancho / alto de la vista previa del celular (≈ 360 × 320). */
export const ASPECTO_MOVIL = 360 / 320;
/** El zoom mínimo es "foto entera" (contener) por este factor: se puede achicar más allá de que entre entera (S18). */
export const ZOOM_MIN_FACTOR = 0.5;
/** Zoom máximo, en veces "cubrir" (zoom 1 = la foto cubre el marco). */
export const ZOOM_MAX = 4;
/** Ancho máximo de la foto recortada que se sube (alto = 644 con la proporción del carrusel). */
export const EXPORT_ANCHO_MAX = 2400;

export type Rect = { x: number; y: number; w: number; h: number };
/** `cx`, `cy`: centro del recorte en píxeles de la foto original. */
export type Encuadre = { zoom: number; cx: number; cy: number };

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Ancho del recorte con zoom 1 ("cubrir"): el mayor rectángulo de la proporción del marco que entra en la foto. */
const anchoBase = (srcW: number, srcH: number): number => Math.min(srcW, srcH * ASPECTO_BANNER);

/** Zoom en que la foto entra ENTERA en el marco ("contener"), en veces "cubrir" (≤ 1). */
export const zoomContener = (srcW: number, srcH: number): number => anchoBase(srcW, srcH) / Math.max(srcW, srcH * ASPECTO_BANNER);

/** Zoom mínimo: "contener" × 0.5. */
export const zoomMinimo = (srcW: number, srcH: number): number => zoomContener(srcW, srcH) * ZOOM_MIN_FACTOR;

export const clampZoom = (z: number, srcW: number, srcH: number): number => (Number.isFinite(z) ? clamp(z, zoomMinimo(srcW, srcH), ZOOM_MAX) : 1);

/** Acota `v` para el eje donde la foto mide `src` y el marco `w` (en píxeles de la foto): sin borde vacío si la foto es más grande, entera dentro si es más chica. */
const acotarEje = (v: number, src: number, w: number): number => (w <= src ? clamp(v, 0, src - w) : clamp(v, src - w, 0));

/**
 * Rectángulo de la foto (en píxeles originales) que muestra el marco. Si la foto es más grande que el marco en un eje queda
 * dentro de la foto (sin borde vacío); si es más chica, el rectángulo la contiene (x ≤ 0 y x + w ≥ ancho) y sobra fondo.
 */
export function rectRecorte(srcW: number, srcH: number, e: Encuadre): Rect {
  const w = anchoBase(srcW, srcH) / clampZoom(e.zoom, srcW, srcH);
  const h = w / ASPECTO_BANNER;
  return { x: acotarEje(e.cx - w / 2, srcW, w), y: acotarEje(e.cy - h / 2, srcH, h), w, h };
}

/** Pasa un encuadre cualquiera a uno con zoom y centro corregidos. */
function ajustar(srcW: number, srcH: number, e: Encuadre): Encuadre {
  const zoom = clampZoom(e.zoom, srcW, srcH);
  const r = rectRecorte(srcW, srcH, { ...e, zoom });
  return { zoom, cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
}

/** Foto centrada con zoom 1, "cubrir" (botón "Llenar el marco"). */
export const centrar = (srcW: number, srcH: number): Encuadre => ({ zoom: 1, cx: srcW / 2, cy: srcH / 2 });

/** Foto entera dentro del marco y centrada (botón "Foto entera"). */
export const fotoEntera = (srcW: number, srcH: number): Encuadre => ({ zoom: zoomContener(srcW, srcH), cx: srcW / 2, cy: srcH / 2 });

/** Centra la foto sin cambiar el zoom (botón "Centrar"). */
export const centrarEn = (e: Encuadre, srcW: number, srcH: number): Encuadre => ajustar(srcW, srcH, { ...e, cx: srcW / 2, cy: srcH / 2 });

/** Arrastrar la foto `dx`/`dy` píxeles de pantalla (marco de `anchoMarcoPx` de ancho): el centro se mueve al revés. */
export function moverPorPantalla(e: Encuadre, dx: number, dy: number, anchoMarcoPx: number, srcW: number, srcH: number): Encuadre {
  if (!(anchoMarcoPx > 0)) return ajustar(srcW, srcH, e);
  const k = rectRecorte(srcW, srcH, e).w / anchoMarcoPx; // píxeles de foto por píxel de pantalla
  return ajustar(srcW, srcH, { ...e, cx: e.cx - dx * k, cy: e.cy - dy * k });
}

/** Cambia el zoom (mínimo–4) manteniendo el centro; corrige el centro si el recorte se saldría de la foto. */
export const zoomar = (e: Encuadre, zoom: number, srcW: number, srcH: number): Encuadre => ajustar(srcW, srcH, { ...e, zoom });

/** Pellizco: el zoom sigue la relación entre la distancia actual y la inicial de los dos dedos. */
export function zoomPellizco(zoomInicial: number, distInicial: number, distActual: number, srcW: number, srcH: number): number {
  if (!(distInicial > 0) || !(distActual >= 0)) return clampZoom(zoomInicial, srcW, srcH);
  return clampZoom(zoomInicial * (distActual / distInicial), srcW, srcH);
}

/** Rueda del mouse: `deltaY` negativo (hacia arriba) acerca, positivo aleja. */
export const zoomRueda = (zoom: number, deltaY: number, srcW: number, srcH: number): number => clampZoom(zoom * Math.exp(-deltaY * 0.0015), srcW, srcH);

/** Tamaño de la foto exportada: hasta 2400 px de ancho con la proporción del carrusel; `anchoRecorte` (rect.w, en px de la foto) evita agrandar la foto. */
export function tamanoExportacion(anchoRecorte: number): { ancho: number; alto: number } {
  const ancho = Math.max(1, Math.min(EXPORT_ANCHO_MAX, Math.round(anchoRecorte)));
  return { ancho, alto: Math.max(1, Math.round(ancho / ASPECTO_BANNER)) };
}

/** `object-position` del celular: el foco (0–100) en horizontal y centrado en vertical. */
export function posicionObjeto(foco: number): string {
  const f = Number.isFinite(foco) ? Math.round(clamp(foco, 0, 100)) : 50;
  return `${f}% 50%`;
}

/**
 * Parte del recorte que se ve en una caja de proporción `aspectoCaja` (celular) cuando la foto recortada se muestra
 * con `object-cover` y `object-position: foco% 50%`.
 */
export function rectMovil(rect: Rect, foco: number, aspectoCaja = ASPECTO_MOVIL): Rect {
  const fraccion = Math.min(1, aspectoCaja / ASPECTO_BANNER);
  const w = rect.w * fraccion;
  const f = clamp(Number.isFinite(foco) ? foco : 50, 0, 100) / 100;
  return { x: rect.x + (rect.w - w) * f, y: rect.y, w, h: rect.h };
}

/** Posición (en % de la caja) de la foto entera para que `rect` llene la caja. */
export function estiloImagenEnCaja(rect: Rect, srcW: number, srcH: number): { left: number; top: number; width: number; height: number } {
  return {
    left: (-rect.x / rect.w) * 100 + 0, // + 0: evita -0
    top: (-rect.y / rect.h) * 100 + 0,
    width: (srcW / rect.w) * 100,
    height: (srcH / rect.h) * 100,
  };
}

/** Dónde se dibuja la foto entera en el lienzo exportado (`ancho` × `alto`) para que se vea igual que `rect` en el marco. */
export function rectDestino(rect: Rect, srcW: number, srcH: number, ancho: number, alto: number): Rect {
  const k = ancho / rect.w;
  return { x: -rect.x * k + 0, y: -rect.y * (alto / rect.h) + 0, w: srcW * k, h: srcH * (alto / rect.h) };
}

/** Color promedio (#RRGGBB) de píxeles RGBA; ignora los transparentes; sin píxeles, blanco. */
export function colorPromedio(rgba: ArrayLike<number>): string {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    r += rgba[i]; g += rgba[i + 1]; b += rgba[i + 2]; n++;
  }
  if (!n) return "#FFFFFF";
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, "0");
  return ("#" + hex(r) + hex(g) + hex(b)).toUpperCase();
}
