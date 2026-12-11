/** Lógica pura del zoom de fotos (lightbox del detalle de producto). */

export const ZOOM_ESCALA = 2.5;

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function indiceSiguiente(i: number, total: number): number {
  return total <= 0 ? 0 : (i + 1) % total;
}

export function indiceAnterior(i: number, total: number): number {
  return total <= 0 ? 0 : (i - 1 + total) % total;
}

export type RectLike = { left: number; top: number; width: number; height: number };

/** Posición del puntero como porcentaje (0–100) dentro del rect; sirve de transform-origin. */
export function origenZoom(clientX: number, clientY: number, rect: RectLike): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) return { x: 50, y: 50 };
  return {
    x: clamp(((clientX - rect.left) / rect.width) * 100, 0, 100),
    y: clamp(((clientY - rect.top) / rect.height) * 100, 0, 100),
  };
}

/** Limita el desplazamiento (px) para que la imagen ampliada no deje huecos en el cuadro. */
export function limitarPan(pan: { x: number; y: number }, ancho: number, alto: number, escala: number): { x: number; y: number } {
  const mx = Math.max(0, ((escala - 1) / 2) * ancho);
  const my = Math.max(0, ((escala - 1) / 2) * alto);
  return { x: clamp(pan.x, -mx, mx) + 0, y: clamp(pan.y, -my, my) + 0 };
}
