/**
 * Matemática pura del editor de encuadre de banners (S17, S19).
 *
 * El marco tiene la proporción del carrusel de la tienda en compu (1192 × 320). La foto se puede estirar o achicar en cada eje
 * por separado: `fx` y `fy` son cuántas veces mide la foto el marco en ese eje (1 = "encaja justo": la foto mide exactamente
 * el marco; máximo 4). Nunca baja de 1, así que nunca falta foto y no hace falta fondo. `cx`, `cy` son el centro de lo que se
 * ve, en píxeles de la foto original; el rectángulo visible mide srcW/fx × srcH/fy y siempre queda dentro de la foto.
 */

/** Ancho / alto del carrusel de la tienda en compu (contenido de 1192 px × 320 px de alto). */
export const ASPECTO_BANNER = 1192 / 320;
/** Ancho / alto de la vista previa del celular (≈ 360 × 320). */
export const ASPECTO_MOVIL = 360 / 320;
/** Mínimo de cada eje: la foto mide justo el marco en ese eje. */
export const ESCALA_MIN = 1;
/** Máximo de cada eje, en veces el mínimo de ese eje. */
export const ESCALA_MAX = 4;
/** Ancho máximo de la foto exportada (alto = 644 con la proporción del carrusel). */
export const EXPORT_ANCHO_MAX = 2400;
/** Desde qué deformación (en %) se avisa que la foto se ve estirada. */
export const AVISO_DEFORMACION = 5;

export type Rect = { x: number; y: number; w: number; h: number };
export type Encuadre = { fx: number; fy: number; cx: number; cy: number };

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Escalas (fx, fy) de "llenar sin deformar": la foto cubre el marco con su proporción original (una de las dos vale 1). */
export function escalaCubrir(srcW: number, srcH: number): { fx: number; fy: number } {
  const k = (srcH * ASPECTO_BANNER) / srcW; // alto de la foto respecto del marco, a igual ancho
  return k >= 1 ? { fx: 1, fy: k } : { fx: 1 / k, fy: 1 };
}

/** Máximo de cada eje: 4× el mínimo (más solo si hace falta para poder llenar sin deformar una foto muy alargada). */
export function escalaMaxima(srcW: number, srcH: number): { fx: number; fy: number } {
  const c = escalaCubrir(srcW, srcH);
  return { fx: Math.max(ESCALA_MAX, c.fx), fy: Math.max(ESCALA_MAX, c.fy) };
}

const escala = (v: number, max: number): number => (Number.isFinite(v) ? clamp(v, ESCALA_MIN, max) : ESCALA_MIN);

/** Acota el centro `v` para que el rectángulo visible, de ancho `w`, no salga de la foto de tamaño `src`. */
const acotarCentro = (v: number, src: number, w: number): number => clamp(v, w / 2, src - w / 2);

/** Corrige escalas y centro: escalas dentro de 1–máximo y rectángulo visible dentro de la foto (nunca un borde vacío). */
export function ajustar(srcW: number, srcH: number, e: Encuadre): Encuadre {
  const m = escalaMaxima(srcW, srcH);
  const fx = escala(e.fx, m.fx);
  const fy = escala(e.fy, m.fy);
  return {
    fx,
    fy,
    cx: acotarCentro(Number.isFinite(e.cx) ? e.cx : srcW / 2, srcW, srcW / fx),
    cy: acotarCentro(Number.isFinite(e.cy) ? e.cy : srcH / 2, srcH, srcH / fy),
  };
}

/** Rectángulo de la foto (en píxeles originales) que muestra el marco: siempre dentro de la foto. */
export function rectRecorte(srcW: number, srcH: number, e: Encuadre): Rect {
  const a = ajustar(srcW, srcH, e);
  const w = srcW / a.fx;
  const h = srcH / a.fy;
  return { x: a.cx - w / 2, y: a.cy - h / 2, w, h };
}

/** "Encajar justo" (por defecto): la foto entera estirada al marco, sin recorte ni vacío. */
export const encajarJusto = (srcW: number, srcH: number): Encuadre => ({ fx: 1, fy: 1, cx: srcW / 2, cy: srcH / 2 });

/** "Llenar sin deformar": cubre el marco con la proporción original, centrada. */
export const llenarSinDeformar = (srcW: number, srcH: number): Encuadre => ({ ...escalaCubrir(srcW, srcH), cx: srcW / 2, cy: srcH / 2 });

/** "Centrar": centra la foto sin cambiar las escalas. */
export const centrarEn = (e: Encuadre, srcW: number, srcH: number): Encuadre => ajustar(srcW, srcH, { ...e, cx: srcW / 2, cy: srcH / 2 });

/** Arrastrar la foto `dx`/`dy` píxeles de pantalla (marco de `anchoMarcoPx` de ancho): el centro se mueve al revés. */
export function moverPorPantalla(e: Encuadre, dx: number, dy: number, anchoMarcoPx: number, srcW: number, srcH: number): Encuadre {
  if (!(anchoMarcoPx > 0)) return ajustar(srcW, srcH, e);
  const r = rectRecorte(srcW, srcH, e);
  const kx = r.w / anchoMarcoPx; // píxeles de foto por píxel de pantalla
  const ky = r.h / (anchoMarcoPx / ASPECTO_BANNER);
  return ajustar(srcW, srcH, { ...e, cx: e.cx - dx * kx, cy: e.cy - dy * ky });
}

/** Rango de `t` (múltiplo de "llenar sin deformar") que mantiene ambos ejes dentro de 1–máximo. */
function rangoUniforme(srcW: number, srcH: number): { max: number; base: { fx: number; fy: number } } {
  const base = escalaCubrir(srcW, srcH);
  const m = escalaMaxima(srcW, srcH);
  return { max: Math.min(m.fx / base.fx, m.fy / base.fy), base };
}

const conT = (e: Encuadre, t: number, srcW: number, srcH: number, base: { fx: number; fy: number }): Encuadre =>
  ajustar(srcW, srcH, { ...e, fx: base.fx * t, fy: base.fy * t });

/** Escala uniforme (proporción original) más cercana a las actuales que sigue cubriendo el marco ("Mantener proporción"). */
export function ajustarUniforme(e: Encuadre, srcW: number, srcH: number): Encuadre {
  const r = rangoUniforme(srcW, srcH);
  const t0 = Math.sqrt((Math.max(e.fx, ESCALA_MIN) / r.base.fx) * (Math.max(e.fy, ESCALA_MIN) / r.base.fy));
  return conT(e, Number.isFinite(t0) ? clamp(t0, 1, r.max) : 1, srcW, srcH, r.base);
}

/** Cambia la escala de un eje. Con `mantener`, el otro eje la acompaña conservando la proporción original. */
export function escalarEje(e: Encuadre, eje: "x" | "y", valor: number, mantener: boolean, srcW: number, srcH: number): Encuadre {
  if (!mantener) return ajustar(srcW, srcH, eje === "x" ? { ...e, fx: valor } : { ...e, fy: valor });
  const r = rangoUniforme(srcW, srcH);
  const t = (eje === "x" ? valor / r.base.fx : valor / r.base.fy);
  return conT(e, Number.isFinite(t) ? clamp(t, 1, r.max) : 1, srcW, srcH, r.base);
}

/** Rueda, pellizco o +/-: multiplica las dos escalas por `mult` (con `mantener`, de forma uniforme desde "llenar sin deformar"). */
export function escalarJunto(e: Encuadre, mult: number, mantener: boolean, srcW: number, srcH: number): Encuadre {
  if (!Number.isFinite(mult) || mult <= 0) return ajustar(srcW, srcH, e);
  if (!mantener) return ajustar(srcW, srcH, { ...e, fx: e.fx * mult, fy: e.fy * mult });
  const u = ajustarUniforme(e, srcW, srcH);
  const r = rangoUniforme(srcW, srcH);
  return conT(u, clamp((u.fx / r.base.fx) * mult, 1, r.max), srcW, srcH, r.base);
}

/** Pellizco: el multiplicador sigue la relación entre la distancia actual y la inicial de los dos dedos. */
export function multiplicadorPellizco(distInicial: number, distActual: number): number {
  if (!(distInicial > 0) || !(distActual >= 0)) return 1;
  return Math.max(distActual / distInicial, 1e-6);
}

/** Rueda del mouse: `deltaY` negativo (hacia arriba) agranda, positivo achica. */
export const multiplicadorRueda = (deltaY: number): number => Math.exp(-deltaY * 0.0015);

/** Cuánto se ve estirada la foto, en % entero (0 = proporción original): relación entre la escala horizontal y la vertical. */
export function deformacionPct(e: Encuadre, srcW: number, srcH: number): number {
  const a = ajustar(srcW, srcH, e);
  const c = escalaCubrir(srcW, srcH);
  const q = (a.fx / a.fy) * (c.fy / c.fx);
  return Math.round(((q >= 1 ? q : 1 / q) - 1) * 100);
}

/** Aviso a mostrar si la deformación pasa del 5 %; si no, null. */
export function avisoDeformacion(e: Encuadre, srcW: number, srcH: number): string | null {
  const p = deformacionPct(e, srcW, srcH);
  return p > AVISO_DEFORMACION ? `La foto se ve estirada un ${p} %` : null;
}

/**
 * Tamaño de la foto exportada: hasta 2400 px de ancho con la proporción del carrusel, sin pasar de la resolución real de lo
 * que se muestra (el eje con más píxeles de foto por píxel del marco). `rect` es el rectángulo visible de la foto, que se
 * dibuja estirado sobre todo el lienzo.
 */
export function tamanoExportacion(rect: Pick<Rect, "w" | "h">): { ancho: number; alto: number } {
  const efectivo = Math.max(rect.w, rect.h * ASPECTO_BANNER);
  const ancho = Math.max(1, Math.min(EXPORT_ANCHO_MAX, Math.round(efectivo)));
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
